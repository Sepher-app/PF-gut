// What gut says while it works and when it ends. Whoever reads it pays for every line, so each is short, comes when
// there is news or a minute has passed, and tells only what was measured or written down.
import { existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { pick } from './pick.mjs'

/** What counts as a minute in all that is said of time here. */
export const MINUTE = Number(process.env.GUT_MINUTE ?? 60_000)
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`
const sum = (numbers) => numbers.reduce((all, one) => all + one, 0)

/** Letters that are none (a line end in a name, a tab, colours) never reach whoever reads. */
// eslint-disable-next-line no-control-regex
export const clean = (text) => text.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
/** One name alone may stand twice in a project: with the folder it is in. */
const brief = (file) => clean(file.split('/').slice(-2).join('/'))
export const namesOf = (files, most = 6) => `${files.slice(0, most).map(brief).join(', ')}${files.length > most ? ` and ${files.length - most} more` : ''}`

/** A file in which no test ran has not answered: each of its tests is left out there, or it has none. Empty when there is none. */
export const nothingRan = (files, where) =>
  files.length === 0 ? [] : [`nothing ran${where ? ` on ${where}` : ''} in ${files.slice(0, 20).map(clean).join(', ')}${files.length > 20 ? ` and ${files.length - 20} more` : ''}`]
/** What is noted of a part when that is all there is to say of its files: it is not green. */
export const NOTHING = 'nothing ran in it here'
export const isSilent = (files, silent = []) => files.length > 0 && files.every((file) => silent.includes(file))

// Who read it may be gone (`| head`): no word is worth a run. What could not be written for another reason, as on a full
// disk, ends no work either, but the command does not end well.
const CLOSED = ['EPIPE', 'EOF', 'ECONNRESET', 'ERR_STREAM_DESTROYED']
let isLost = false
const note = (error) => (isLost ||= Boolean(error) && !CLOSED.includes(error.code))
for (const stream of [process.stdout, process.stderr]) stream.on('error', note)
process.on('exit', () => {
  // The last one may not have been told of yet.
  for (const { errored } of [process.stdout, process.stderr]) note(errored)
  if (isLost) process.exitCode ||= 1
})
/** Exactly this, with no line end of gut's own. */
export function write(data) {
  try {
    process.stdout.write(data)
  } catch (error) {
    note(error)
  }
}

let spoke = performance.now()
export function print(text) {
  spoke = performance.now()
  write(`${text}\n`)
}

// ---- no minute without a line

/** What goes on now: names of what is waited for, or functions that tell how far something is. */
const goesOn = new Set()
/** what: a name, or a function that gives the words. work: a promise, or a function that gives one. */
export async function during(what, work) {
  const one = { what }
  goesOn.add(one)
  try {
    return await (typeof work === 'function' ? work() : work)
  } finally {
    goesOn.delete(one)
  }
}

function stillWords() {
  const all = [...goesOn].map(({ what }) => what)
  const names = [...new Set(all.filter((one) => typeof one === 'string'))]
  return [...all.filter((one) => typeof one === 'function').map((one) => one()), ...(names.length > 0 ? [`waiting for ${names.join(', ')}`] : [])].join('; ') || 'still at work'
}

/** From now on no minute passes without a line. */
export function keepTalking() {
  const look = Math.min(1000, MINUTE / 4)
  setInterval(() => {
    if (performance.now() - spoke >= MINUTE - look) print(stillWords())
  }, look).unref()
}

/** For who waits: tell(key, words) says it when the key is a new one, and again after five minutes. */
export function teller(say) {
  let told = null
  let at = 0
  return (key, words) => {
    if (!say || (key === told && performance.now() - at < 5 * MINUTE)) return
    told = key
    at = performance.now()
    say(words)
  }
}

/** Who this program is to somebody who waits for it: { folder, command }. */
export function whoIsThis() {
  const [, program = '', command = ''] = process.argv
  let root = process.cwd()
  while (!existsSync(join(root, '.gut', 'place.json')) && dirname(root) !== root) root = dirname(root)
  const isPlace = existsSync(join(root, '.gut', 'place.json'))
  return { folder: basename(isPlace ? root : process.cwd()), command: basename(program) === 'gut.mjs' ? `gut ${command}` : basename(program) }
}

// ---- what will take long

/** What is kept of each file that ran to its end: how long it took, and how many promises it holds where it told them. */
export const timesOf = (seen) => Object.fromEntries(seen.filter(({ isWhole }) => isWhole).map(({ file, ms, asked = [] }) => [file, { ms, ...(asked.length > 0 && { promises: asked.length }) }]))

let isLongTold = false
/**
 * Said once, before anything is asked, when the known times add up to over two minutes. lots: lists of files that are
 * asked one list after the other. known: { file: { ms, promises } }. times: how often each is asked. isPart: only some
 * promises of each file are asked. tests: those of the files that hold no promises. reach: gives the changed file that reaches the most, or null.
 */
export function sayLong(lots, known, { lanes, times = 1, isPart = false, tests = [], reach = () => null }) {
  const files = lots.flat()
  const msOf = (file) => times * (known[file]?.ms ?? 0)
  if (isLongTold || sum(files.map(msOf)) <= 2 * MINUTE) return
  isLongTold = true
  // Side by side as many as there are lanes, and never quicker than the longest.
  const long = sum(lots.map((lot) => Math.max(0, ...lot.map(msOf), sum(lot.map(msOf)) / lanes)))
  const timed = files.filter((file) => known[file]?.ms !== undefined)
  const holds = timed.filter((file) => !tests.includes(file))
  const beside = timed.length - holds.length
  const told = holds.map((file) => known[file].promises)
  const sure = told.filter((count) => count !== undefined)
  const promises = isPart || sure.length === 0 ? '' : `${sure.length < told.length ? 'at least ' : ''}${sum(sure)} promises in `
  const never = files.length - timed.length
  const most = reach()
  print(`send this to the background: ${isPart ? 'at most ' : ''}about ${Math.max(1, Math.round(long / MINUTE))} min, ${promises}${holds.length} files${beside > 0 ? ` and ${beside} test files` : ''}${never > 0 ? `, and ${never} more that were never timed` : ''}${most ? `; of what changed, ${clean(most)} reaches the most` : ''}`)
}

/** When over half of all promises are asked: the changed file that reaches the most of them. */
export function reachesMost(project, { changes, uses, known, asked, all }) {
  const isKnown = all.every((file) => known[file]?.promises !== undefined)
  const weigh = (files) => (isKnown ? sum(files.map((file) => known[file].promises)) : files.length)
  if (weigh(asked) * 2 <= weigh(all)) return null
  const reach = changes.map((change) => {
    const { go } = pick(project, [change], uses)
    return [change.file, weigh(asked.filter((file) => go.has(file) && go.get(file) !== 'not recorded yet'))]
  })
  return reach.reduce((most, one) => (one[1] > most[1] ? one : most), [null, 0])[0]
}

// ---- what took long

/** The files over three times their known time while the computer was full, or null. A second more is the least that is told. */
export function slowedWords(ran, known, wasFull) {
  const slowed = ran.filter(({ file, ms }) => known[file]?.ms !== undefined && ms > 3 * known[file].ms && ms - known[file].ms > 1000 && wasFull(file, ms))
  if (slowed.length === 0) return null
  const words = slowed.slice(0, 3).map(({ file, ms }) => `${brief(file)} took ${seconds(ms)}, usually ${seconds(known[file].ms)}`)
  return `the computer was full: ${words.join('; ')}${slowed.length > 3 ? `; and ${slowed.length - 3} more` : ''}`
}

/** Where no file took so many milliseconds, nobody has to hear which were the slowest. */
const SLOWEST = Number(process.env.GUT_SLOWEST ?? 1000)
const ran = new Map()
/** Every run of this command: [{ file, ms }], and what its files touched. */
export function noteRan(files, uses) {
  for (const { file, ms } of files) ran.set(file, { file, ms, isStarter: uses[file]?.starts?.length > 0 })
}
export function saySlowest() {
  const five = [...ran.values()].sort((a, b) => b.ms - a.ms).slice(0, 5)
  ran.clear()
  if (five.length === 0 || five[0].ms < SLOWEST) return
  print(`slowest: ${five.map(({ file, ms }) => `${brief(file)} ${seconds(ms)}`).join(', ')}`)
  const heavy = five.filter(({ ms, isStarter }) => isStarter && ms > MINUTE).map(({ file }) => file)
  if (heavy.length > 0) print(`over 60 s and starting programs, so split it into files that run side by side: ${namesOf(heavy)}`)
}

// ---- where something else may be done, and what waits

/** The end of a refusal that another folder would not give. */
export const inFolder = (role, part) => `\n  where it may be done: gut place <folder> ${role}${part ? ` ${part}` : ''}`

const dayOf = (since) => new Date(since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
/** Every promise that is red on purpose, the oldest first; those of one part with one reason and one day stand together. parts: of these only, and how many wait in others. */
export function sayWaiting(waiting, parts = []) {
  const wanted = parts.length === 0 ? waiting : waiting.filter(({ part }) => parts.includes(part))
  const others = waiting.length - wanted.length
  if (wanted.length === 0) print(`no promise${parts.length > 0 ? ` of ${parts.join(', ')}` : ''} waits until something is built${others > 0 ? `; ${others} of other parts do` : ''}`)
  const sorted = [...wanted].sort((a, b) => ((a.since ?? '') < (b.since ?? '') ? -1 : 1))
  const groups = Map.groupBy(sorted, ({ part, why, since }) => `${part ?? 'no part'}, ${since ? `since ${dayOf(since)}` : 'nobody wrote down since when'}: ${clean(why ?? 'no reason given')}`)
  for (const [head, all] of groups) print([head, ...all.map(({ name }) => `   ${clean(name)}`)].join('\n'))
  if (wanted.length > 0 && others > 0) print(`and ${others} of other parts`)
}
