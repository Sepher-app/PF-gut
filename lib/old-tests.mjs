// The project's old tests lie in its `hidden` folders and no place runs them: which of them does a change touch?
// By the record of what each of them runs (gut old --record), and where there is none, by the names in its text.
import { pick } from './pick.mjs'
import { posix } from 'node:path'

const QUOTED = /(['"`])([^'"`\r\n]{3,200})\1/g
const bare = (path) => path.replace(/\.[cm]?[jt]sx?$/, '')

/**
 * [{ test, how }]: those that changed themselves, then those that name a changed file in quotes, then those that import
 * one, the file fewest tests touch first. A helper in between, or a test that reads a whole folder, is not seen.
 */
export function oldTestsOf(project, old, texts, changed) {
  if (old.length === 0 || changed.length === 0) return []
  const count = Map.groupBy(project.list.filter(project.isCode), (f) => posix.basename(f))
  const known = changed.map((file) => {
    const base = posix.basename(file)
    // import './folder' means its index file.
    const word = bare(base) === 'index' ? posix.basename(posix.dirname(file)) : bare(base)
    return { file, word, targets: [bare(file), bare(file).replace(/\/index$/, '')], isCommon: count.get(base)?.length > 1 }
  })
  const read = texts(old)
  const touched = old.flatMap((test) => {
    if (changed.includes(test)) return [{ test, rank: 0, files: [test] }]
    const text = read[test]
    // Nearly every test is done here: not one word of the change stands in it.
    const near = text === null ? [] : known.filter(({ word }) => text.includes(word))
    if (near.length === 0) return []
    const named = new Set()
    const imported = new Set()
    for (const [, , said] of text.matchAll(QUOTED)) {
      const isNear = /^\.\.?\//.test(said)
      const meant = isNear ? posix.join(posix.dirname(test), said) : said
      for (const { file, targets, isCommon } of near)
        if (isNear && targets.includes(bare(meant))) imported.add(file)
        else if (file === meant || (file.endsWith(`/${said}`) && (said.includes('/') || !isCommon))) named.add(file)
    }
    if (named.size > 0) return [{ test, rank: 1, files: [...named] }]
    return imported.size > 0 ? [{ test, rank: 2, files: [...imported] }] : []
  })
  const by = new Map()
  for (const { files } of touched) for (const file of files) by.set(file, (by.get(file) ?? 0) + 1)
  const words = [() => 'changed itself', (file) => `names ${file}`, (file) => `imports ${file}`]
  return touched
    .map(({ test, rank, files }) => {
      const file = files.sort((a, b) => by.get(a) - by.get(b))[0]
      return { test, rank, many: by.get(file), how: words[rank](file) }
    })
    .sort((a, b) => a.rank - b.rank || a.many - b.many || (a.test < b.test ? -1 : 1))
}

/**
 * The same, by what each test was seen to run, load and read. changed: [{ file, before, after }].
 * starts: tests that start a program, whose inside nobody sees: any change of code may reach those.
 */
export function oldTestsByRecord(project, old, uses, changed) {
  const known = Object.fromEntries(old.filter((test) => uses[test]?.loaded).map((test) => [test, uses[test]]))
  const isOld = new Set(old)
  const view = { ...project, list: old, isTest: (file) => isOld.has(file) }
  // A promise that changed is loaded by no old test.
  const { go } = pick(view, changed.filter(({ file }) => !project.isPromise(file)), known)
  const all = [...go].filter(([test, how]) => known[test] && !how.startsWith('nobody knows'))
  const found = all.filter(([, how]) => !how.startsWith('starts ')).map(([test, how]) => ({ test, how }))
  return { known: new Set(Object.keys(known)), found, starts: all.filter(([, how]) => how.startsWith('starts ')).map(([test]) => test) }
}

/** Both ways together: what stands in the text of a test nobody recorded, and what a recorded one was seen to do. */
export function touchedOldTests(project, old, texts, uses, changed) {
  const byName = oldTestsOf(project, old, texts, changed.map(({ file }) => file))
  const { known, found, starts } = oldTestsByRecord(project, old, uses, changed)
  // That a recorded test names or imports a file says less than what it ran.
  const first = byName.filter(({ test, rank }) => !known.has(test) || rank === 0)
  const told = new Set(first.map(({ test }) => test))
  const list = [...first.filter(({ rank }) => rank < 2), ...found.filter(({ test }) => !told.has(test)), ...first.filter(({ rank }) => rank === 2)]
  return { list, starts, unknown: old.length - known.size }
}

export function sayOldTests(found, most = 10) {
  if (found.length === 0) return ''
  const rest = found.length - most
  return [
    `${found.length} old tests touch this change and are not run here (no red; whoever sees the old tests runs them, with gut old):`,
    ...found.slice(0, most).map(({ test, how }) => `  ${test} ${how}`),
    ...(rest > 0 ? [`  and ${rest} more`] : []),
  ].join('\n')
}
