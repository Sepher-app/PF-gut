// The other system: some promises are asked there too, by a program of the project's own. That it is busy or switched
// off never holds a landing up; what was not asked is written down as owed, so that nobody takes it for green.
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { callAway, farOf } from './away.mjs'
import { isIn } from './project.mjs'
import { clean, nothingRan } from './says.mjs'
import { readJson, writeJson } from './store.mjs'

/** Of the promises a landing asks, those of the parts that behave by the system. */
export function farFiles(project, files) {
  const { far } = project.config
  if (!far) return []
  const folders = (far.parts ?? []).flatMap((name) => project.part(name).promises)
  return files.filter((f) => folders.some((folder) => isIn(f, folder)))
}

/**
 * how: 'none' (nothing to ask), 'green', 'red' or 'not asked', then with why and the files that have no answer.
 * before: files that are green there already, and are not asked. keep: gets what each call asked, which of it is green
 * there and in which nothing ran there, as soon as the call has ended. What is left out there is owed no longer. After a red, or a call that gave no answer, no further one is made.
 */
export async function askFar(project, files, { known, say, before = [], keep = () => {} }) {
  const { name } = farOf(project)
  if (!project.config.far || files.length === 0) return { how: 'none', name, files: [] }
  const since = performance.now()
  const took = () => `(${((performance.now() - since) / 1000).toFixed(1)} s)`
  let left = files.filter((file) => !before.includes(file))
  const spared = files.length - left.length
  let empty = 0
  while (left.length > 0) {
    const { lot, why, isRed, answers, silent, outside, lines } = await callAway(project, left, { known })
    const none = outside.length > 0 ? [] : silent
    const greens = outside.length > 0 ? [] : lot.filter((file) => answers.get(file)?.length === 0 && !none.includes(file))
    keep(lot, greens, none)
    empty += none.length
    for (const line of nothingRan(none, name)) say(`    ${line}`)
    if (isRed) {
      const reds = [...answers].flatMap(([file, failed]) => failed.map((one) => `${file}: ${clean(one.name)}`))
      say(`NO  ${name} ${took()}: red\n${[...reds, ...lines.slice(-40)].map((line) => `    ${line.slice(0, 260)}`).join('\n')}`)
      return { how: 'red', name, files: lot }
    }
    left = left.filter((file) => !greens.includes(file) && !none.includes(file))
    if (why) {
      say(`--  ${name} ${took()}: not asked, ${left.length} files: ${why}`)
      return { how: 'not asked', name, files: left, why }
    }
  }
  say(`ok  ${name} ${took()}: ${files.length - empty} files${spared > 0 ? `, ${spared} of them green there before` : ''}`)
  return { how: 'green', name, files }
}

/**
 * What `gut far` last found green there, for exactly this tree and this key (the name of the system is in it). It is a
 * file of its own: nothing that asks on this computer reads it.
 */
export function greenAway(place, key, tree) {
  const file = join(place.root, '.gut', 'green-away.json')
  const all = () => {
    const last = readJson(file, null)
    return last?.key === key && last.tree === tree ? last.files : []
  }
  /** After each call: what was asked and is not green in it is green no more. */
  return { all, keep: (lot, greens) => writeJson(file, { key, tree, files: [...all().filter((one) => !lot.includes(one)), ...greens] }) }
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
