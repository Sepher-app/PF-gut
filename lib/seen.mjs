// What a landing says about how its promises came to be, and never refuses: which of them nobody ever saw red,
// and since when nobody has attacked or read the parts it changes.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { waitKey } from './checks.mjs'
import { openNotes, stateOf } from './notes.mjs'

const fileOf = (store) => store.at('seen-red.txt')
const redSoFar = (store) => new Set(existsSync(fileOf(store)) ? readFileSync(fileOf(store), 'utf8').split('\n') : [])

/** From any folder and any role: whoever writes a promise sees it red long before it lands. */
export function noteReds(store, runs) {
  // A file that does not even load promises nothing yet, an error outside any test is nobody's, and late is not red.
  const reds = runs.flatMap((run) => [...(run.failed ?? []), ...(run.waited ?? [])]).filter((f) => f.file && !f.name.startsWith('(') && !f.isLate)
  if (reds.length === 0) return
  const known = redSoFar(store)
  const fresh = [...new Set(reds.map((f) => waitKey(f).replaceAll('\n', ' ')))].filter((key) => !known.has(key))
  if (fresh.length === 0) return
  mkdirSync(dirname(fileOf(store)), { recursive: true })
  appendFileSync(fileOf(store), fresh.map((key) => `${key}\n`).join(''))
}

/** Of the promises new in this landing, how many there are and which were never red anywhere: { fresh, never: [names] }. */
export function neverRed(store, project, { base, tree, changed }, seen) {
  const red = redSoFar(store)
  const fresh = seen
    .filter(({ file }) => changed[file] && project.isPromise(file))
    .flatMap(({ file, names = [] }) => {
      if (changed[file] === 'A') return names.map((one) => ({ ...one, file }))
      const [before, after] = [store.text(base, file) ?? '', store.text(tree, file) ?? '']
      // A name made while it runs stands in neither text: it is no news that can be told for sure.
      return names.filter(({ own }) => !before.includes(own) && after.includes(own)).map((one) => ({ ...one, file }))
    })
  return { fresh: fresh.length, never: fresh.filter(({ name, file }) => !red.has(waitKey({ name, file }).replaceAll('\n', ' '))).map(({ name }) => name) }
}

/** One line for each of these parts whose code changed since somebody last attacked or read it. */
export function unlooked(store, project, parts, commit) {
  return parts.map((part) => {
    const { code } = project.part(part)
    const notes = openNotes(store, part).all()
    const now = stateOf(store, project, commit, part).code
    const since = (note, done, never) => {
      if (!note) return never
      if (note.code === now) return null
      if (!note.version || !store.isIn(note.version, commit)) return `${done} on ${note.at.slice(0, 10)}`
      const count = store.landingsOn(note.version, commit, code)
      return count === 0 ? null : `${done} at ${store.short(note.version)}, and ${count} landings have changed it since`
    }
    const words = [since(notes.attacked, 'last attacked', 'never attacked'), since(notes.read, 'last read by somebody else', 'never read by somebody else')].filter(Boolean)
    return words.length > 0 ? `${part}: ${words.join('; ')}` : null
  }).filter(Boolean)
}
