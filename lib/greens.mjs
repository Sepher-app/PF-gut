// What was green in this folder a moment ago, file by file: it stays green until a change reaches it. Which files a
// change reaches is asked of the record of that same run, as a landing asks it of the record of what landed.
import { appendFileSync, existsSync, lstatSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { lives } from './hold.mjs'
import { pick } from './pick.mjs'

const fileOf = (place) => join(place.root, '.gut', 'greens.json.gz')
/** What this run has green so far, each run in a file of its own. It stays behind only when the run was stopped. by: 'try' (a landing too) or 'quick'. */
const answersOf = (place, by) => join(place.root, '.gut', `answered-${by}-${process.pid}.txt`)
/** The notes of every run of this folder; isOver: nobody writes in it any more but to cross out. */
const allAnswers = (place) =>
  readdirSync(join(place.root, '.gut')).flatMap((name) => {
    const [, by, pid] = /^answered-(try|quick)-(\d+)\.txt$/.exec(name) ?? []
    return by ? [{ by, file: join(place.root, '.gut', name), isOver: Number(pid) === process.pid || !lives(Number(pid)) }] : []
  })

function readGreens(place) {
  try {
    return JSON.parse(gunzipSync(readFileSync(fileOf(place))))
  } catch {
    return null // none yet, or a run was stopped while it wrote: then everything is asked
  }
}

/** First the run itself, then a line for each answer: [file, what it touched], or [file, null] for a red. Gives the reds apart: no green stands against one. */
function readAnswers(file) {
  let text = ''
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    // another run has just taken it over: then its files are asked
  }
  const lines = text.split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line)]
    } catch {
      return [] // half a line, as the run was stopped while it wrote
    }
  })
  const answers = lines.filter(Array.isArray)
  const run = lines.find((one) => !Array.isArray(one))
  return { ...run, files: { ...run?.files, ...Object.fromEntries(answers.filter(([, use]) => use)) }, reds: answers.filter(([, use]) => !use).map(([f]) => f) }
}

/**
 * Notes each green file of a run as it answers, for the next run should this one be stopped. since: a moment before the
 * files of `tree` were looked at. files: what is still green of the runs stopped before, whose notes go. Gives what hears each answer.
 */
export function noteAnswers(place, by, { key, tree, since, files = {} }) {
  const file = answersOf(place, by)
  writeFileSync(file, JSON.stringify({ key, tree, since, files }))
  for (const one of allAnswers(place)) if (one.by === by && one.isOver && one.file !== file) rmSync(one.file, { force: true })
  let isOn = true
  return (run) => {
    try {
      dropGreens(place, { failed: run.failed.filter((f) => f.file) })
      // An error outside every test may belong to any file of this run.
      if (run.failed.some((f) => !f.file)) rmSync(file, { force: true }), (isOn = false)
      else if (isOn && run.seen[0].isWhole) for (const green of Object.entries(greenIn(run))) appendFileSync(file, `\n${JSON.stringify(green)}`)
    } catch {
      isOn = false // somebody holds it: no run ends for that
    }
  }
}
/** What was seen red in this folder since this run began, by whatever command: it ends green for none of these files. */
export const redSince = (place, by) => new Set(readAnswers(answersOf(place, by)).reds)
export const endAnswers = (place, by) => rmSync(answersOf(place, by), { force: true })

/**
 * Of these files, those that need no answer: { file: uses }. `key` stands for what reaches a run and is no file of it.
 * by: 'try' goes by the last whole run and by those that were stopped, 'quick' by its own that were stopped.
 */
export function stillGreenFiles(place, project, by, asked) {
  const stopped = allAnswers(place).filter((one) => one.by === by && one.isOver).map((one) => readAnswers(one.file))
  const reds = new Set(stopped.flatMap((one) => one.reds))
  const greens = [by === 'try' ? stillGreenIn(readGreens(place), place, project, asked) : {}, ...stopped.map((one) => stillAnswered(one, place, project, asked))]
  return Object.fromEntries(greens.flatMap(Object.entries).filter(([f]) => !reds.has(f)))
}

function stillAnswered(last, place, project, asked) {
  const known = Object.entries(stillGreenIn(last, place, project, asked))
  if (known.length === 0) return {}
  // Nobody looked at the files when that run ended: one that was changed while it went on, and put back since, may have been read as it was between.
  const touched = new Set(project.list.filter((f) => (lstatSync(join(place.root, f), { throwIfNoEntry: false })?.ctimeMs ?? 0) > last.since))
  if (touched.size === 0) return Object.fromEntries(known)
  return Object.fromEntries(known.filter(([f, use]) => use.starts.length === 0 && ![f, ...use.loaded, ...use.read].some((one) => touched.has(one.replace(/\?.*$/, '')))))
}

function stillGreenIn(last, place, project, { key, tree, files }) {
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
  if (red.size === 0) return
  const answers = allAnswers(place).map((one) => one.file)
  // An error outside every test may belong to any of them.
  if (red.has('')) return [fileOf(place), ...answers].forEach((file) => rmSync(file, { force: true }))
  for (const file of answers) appendFileSync(file, [...red].map((f) => `\n${JSON.stringify([f, null])}`).join(''))
  const last = readGreens(place)
  if (last) keepGreens(place, { ...last, files: Object.fromEntries(Object.entries(last.files).filter(([f]) => !red.has(f))) })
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
    silent: runs.flatMap((run) => run.silent ?? []),
  }
}
