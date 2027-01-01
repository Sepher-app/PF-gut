// The other system: some promises are asked there too, by a program of the project's own. That it is busy or switched
// off never holds a landing up; what was not asked is written down as owed, so that nobody takes it for green.
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { runNode } from './checks.mjs'
import { isIn } from './project.mjs'
import { readJson, writeJson } from './store.mjs'

/** Of the promises a landing asks, those of the parts that behave by the system. */
export function farFiles(project, files) {
  const { far } = project.config
  if (!far) return []
  const folders = (far.parts ?? []).flatMap((name) => project.part(name).promises)
  return files.filter((f) => folders.some((folder) => isIn(f, folder)))
}

/** how: 'none' (nothing to ask), 'green', 'red' or 'not asked', then with why. */
export async function askFar(project, files, { root, say }) {
  const { far } = project.config
  if (!far || files.length === 0) return { how: 'none', name: far?.name ?? '', files: [] }
  const { name, run, most = 60, minutes = 10, red = '' } = far
  const since = performance.now()
  const took = () => `(${((performance.now() - since) / 1000).toFixed(1)} s)`
  const left = [...files]
  while (left.length > 0) {
    const lot = left.slice(0, most)
    const { code, out } = await runNode([...run, ...lot], { cwd: root, late: minutes * 60_000 })
    const lines = out.split('\n').filter((line) => line.trim() !== '')
    // A program that is missing or breaks ends with 1 too.
    if (code === 1 && out.includes(red)) {
      say(`NO  ${name} ${took()}: red\n${lines.slice(-40).map((line) => `    ${line.slice(0, 260)}`).join('\n')}`)
      return { how: 'red', name, files: lot }
    }
    if (code !== 0) {
      const why = (lines.at(-1) ?? `it ended with ${code}`).trim().slice(0, 160)
      say(`--  ${name} ${took()}: not asked, ${left.length} files: ${why}`)
      return { how: 'not asked', name, files: left, why }
    }
    left.splice(0, lot.length)
  }
  say(`ok  ${name} ${took()}: ${files.length} files`)
  return { how: 'green', name, files }
}

/**
 * Promise files that landed without an answer from the other system. Each landing writes a note of its own, so two at
 * once lose nothing, and who pays back clears only the notes that were there when it began.
 */
export function owed(store) {
  const folder = store.at('owed')
  return {
    /** [{ note, file, version, at }], the oldest first. */
    all() {
      if (!existsSync(folder)) return []
      return readdirSync(folder)
        .filter((name) => name.endsWith('.json'))
        .flatMap((note) => {
          const { files = [], ...about } = readJson(join(folder, note), {})
          return files.map((file) => ({ note, file, ...about }))
        })
        .sort((a, b) => a.at - b.at)
    },
    add(files) {
      const note = join(folder, `${Date.now()}-${process.pid}.json`)
      const about = { files, at: Date.now() }
      writeJson(note, { ...about, version: 'a landing that was stopped' })
      return { landed: (version) => writeJson(note, { ...about, version }), undo: () => rmSync(note, { force: true }) }
    },
    clear(entries) {
      for (const [note, gone] of Map.groupBy(entries, (one) => one.note)) {
        const about = readJson(join(folder, note), { files: [] })
        const files = about.files.filter((file) => !gone.some((one) => one.file === file))
        if (files.length === 0) rmSync(join(folder, note), { force: true })
        else writeJson(join(folder, note), { ...about, files })
      }
    },
  }
}

export function sayOwed(store, project, say) {
  const open = owed(store).all()
  if (open.length > 0 && project.config.far)
    say(`${new Set(open.map((one) => one.file)).size} promise files were never asked on ${project.config.far.name}, the oldest since ${open[0].version}: gut far asks them`)
}
