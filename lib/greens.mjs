// What was green in this folder a moment ago, file by file: it stays green until a change reaches it. Which files a
// change reaches is asked of the record of that same run, as a landing asks it of the record of what landed.
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { pick } from './pick.mjs'

const fileOf = (place) => join(place.root, '.gut', 'greens.json.gz')

function readGreens(place) {
  try {
    return JSON.parse(gunzipSync(readFileSync(fileOf(place))))
  } catch {
    return null // none yet, or a run was stopped while it wrote: then everything is asked
  }
}

/** Of these files, those that need no answer: { file: uses }. `key` stands for what reaches a run and is no file of it. */
export function stillGreenFiles(place, project, { key, tree, files }) {
  const last = existsSync(fileOf(place)) ? readGreens(place) : null
  if (!last || last.key !== key) return {}
  const known = Object.fromEntries(files.filter((f) => last.files[f] && project.files[f]).map((f) => [f, last.files[f]]))
  const { store } = place
  const changed = Object.keys(store.changed(last.tree, tree))
  if (changed.length === 0) return known
  const { go } = pick(project, changed.map((file) => ({ file, before: store.text(last.tree, file), after: store.text(tree, file) })), known)
  // Code can be loaded by the folder too (import.meta.glob), and the record names only the files that were there.
  const [was, is] = [store.files(last.tree), store.files(tree)]
  const folders = new Set(changed.filter((f) => !was[f] || !is[f]).map((f) => dirname(f)))
  const mayList = (use) => folders.size > 0 && use.loaded.some((f) => folders.has(dirname(f.replace(/\?.*$/, ''))))
  return Object.fromEntries(Object.entries(known).filter(([f, use]) => !go.has(f) && !mayList(use)))
}

/** Which files of a run answered wholly and well. */
export function greenIn(run) {
  // An error outside every test may belong to any of them, and a run that had to be stopped did not tell all of those.
  if (run.hung || (run.failed ?? []).some((f) => !f.file || f.name === '(stopped)')) return {}
  const bad = new Set([...(run.failed ?? []), ...(run.waited ?? [])].map((f) => f.file))
  const whole = (run.seen ?? []).filter((s) => s.ran > 0 && !bad.has(s.file) && run.uses[s.file]?.loaded && (!run.stopped || s.left === 0))
  return Object.fromEntries(whole.map((s) => [s.file, { ...run.uses[s.file], ms: s.ms, passed: s.ran, names: s.names }]))
}

export function keepGreens(place, { key, tree, files }) {
  const making = `${fileOf(place)}.${process.pid}`
  writeFileSync(making, gzipSync(JSON.stringify({ key, tree, files }), { level: 1 }))
  renameSync(making, fileOf(place))
}

/** Red in any run of this folder, however small: no longer green here. */
export function dropGreens(place, run) {
  const red = new Set([...(run.failed ?? []), ...(run.waited ?? [])].map((f) => f.file))
  const last = red.size > 0 && existsSync(fileOf(place)) ? readGreens(place) : null
  if (!last) return
  // An error outside every test may belong to any of them.
  if (red.has('')) return rmSync(fileOf(place), { force: true })
  keepGreens(place, { ...last, files: Object.fromEntries(Object.entries(last.files).filter(([f]) => !red.has(f))) })
}

const joined = (one = [], two = []) => [...new Set([...one, ...two])]
/**
 * What tests touch, as known after a run. A file that was not wholly green may have ended before it came to the rest: its
 * new record only adds to the one before. Without one before, a file with a red nobody expected stays off the record, so
 * that it is asked until it is green; one that waits for its part is red whatever it does not reach.
 */
export function recordAfter(before, { uses, failed = [], waited = [] }) {
  const isIn = (list, file) => list.some((f) => !f.file || f.file === file)
  const now = { ...before }
  for (const [file, one] of Object.entries(uses)) {
    const was = before[file]
    const isRed = isIn(failed, file)
    if (!isRed && !isIn(waited, file)) now[file] = one
    else if (was) {
      const fns = Object.fromEntries(joined(Object.keys(was.fns ?? {}), Object.keys(one.fns ?? {})).map((name) => [name, joined(was.fns?.[name], one.fns?.[name])]))
      now[file] = { ...one, fns, ...Object.fromEntries(['ran', 'loaded', 'read', 'starts'].map((name) => [name, joined(was[name], one[name])])) }
    } else if (!isRed) now[file] = one
  }
  return now
}

/** The files most likely to be red, the quickest first, as many as fit in `within` milliseconds of one lane. */
export function likelyFirst(files, likely, known, within) {
  let left = within
  return files
    .filter((f) => likely.has(f))
    .sort((a, b) => (known[a]?.ms ?? 4000) - (known[b]?.ms ?? 4000))
    .filter((f) => (left -= known[f]?.ms ?? 4000) >= 0)
}

/** Several runs told as one. */
export function together(runs, kept) {
  const old = Object.entries(kept)
  const last = runs.at(-1)
  const passed = runs.reduce((sum, run) => sum + run.passed, 0) + old.reduce((sum, [, one]) => sum + (one.passed ?? 0), 0)
  return {
    ...last,
    passed,
    uses: Object.assign({}, kept, ...runs.map((run) => run.uses)),
    seen: [...old.map(([file, one]) => ({ file, ms: one.ms, names: one.names })), ...runs.flatMap((run) => run.seen ?? [])],
    waited: runs.flatMap((run) => run.waited ?? []),
    failed: runs.flatMap((run) => run.failed ?? []),
  }
}
