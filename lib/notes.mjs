// What is known about each part, and whether it still holds: every note names the code and promises it was made on.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, writeJson } from './store.mjs'

export const STEPS = {
  promises: 'its promises are green',
  wrong: 'wrong versions are all noticed',
  exam: 'the hidden old tests are green',
  beside: 'old and new do the same',
  read: 'somebody who wrote none of it has read it',
  faults: 'planted faults are all noticed',
}

/** A harmless part's short way: promises, attack and a reader; what old code did is not asked, nor every typo-sized fault. */
export const SHORT = ['promises', 'wrong', 'read']

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16)
/** The promises and the code of a part in one version, as two short words. */
export function stateOf(store, project, tree, part) {
  const of = (paths) => hash(paths.map((p) => store.treeOf(tree, p) ?? 'none').join())
  const { code, promises } = project.part(part)
  return { code: of(code), promises: of(promises) }
}

/** Each step has a file of its own, so that two who note something at once both keep it. An older gut has one for all steps: of both the newer one counts. */
export function openNotes(store, part) {
  const folder = store.at('notes', part)
  const all = () => {
    const names = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.json')) : []
    const old = readJson(`${folder}.json`, {})
    const own = names.map((name) => [name.slice(0, -5), readJson(join(folder, name))])
    return { ...old, ...Object.fromEntries(own.filter(([step, note]) => !(old[step]?.at > note.at))) }
  }
  return {
    all,
    /** version: the landing that was looked at, for who counts what came after it. */
    write(step, state, ok, text, version) {
      writeJson(join(folder, `${step}.json`), { ...state, ok, text, ...(version && { version }), at: new Date().toISOString() })
    },
    /** One line a step: done, red, old (the code or the promises changed since) or never. */
    lines(state, short = false) {
      const notes = all()
      return Object.entries(STEPS).filter(([step]) => !short || SHORT.includes(step)).map(([step, words]) => {
        const note = notes[step]
        const same = note && note.code === state.code && note.promises === state.promises
        const how = !note ? 'never' : !note.ok ? 'red' : same ? 'done' : 'old'
        return { step, words, how, text: note?.text ?? '' }
      })
    },
  }
}
