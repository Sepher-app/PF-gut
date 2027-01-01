// What runs leave behind goes by itself: a run that is stopped cannot clean up, and the disk fills up in days.
// Here stands what may go. How it goes, and what keeps it after all, is take.mjs alone.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, parse } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lives, slotsFolder } from './hold.mjs'
import { basesOf } from './places.mjs'
import { goodLeaves } from './project.mjs'
import { watchRuns } from './slots.mjs'
import { openStore, readJson } from './store.mjs'
import { putBackIn, takeIf } from './take.mjs'

const HOUR = 3600e3
const DAY = 24 * HOUR
/** What gut and its own tests make. What the tests of a project make stands in its settings (`leaves`). */
const OWN = ['gut-run-', 'gut-exam-', 'gut-give-', 'gut-toy-', 'gut-slots-', 'gut-hold-', 'gut-night-', 'sepher-air-'].map((name) => ({ name, hours: 6, isOwn: true }))
/** Git's lists, each a file of its own beside those folders, by the process that made it. */
const OWN_FILE = /^gut-(?:index|out)-\d+-[0-9a-z]{6,}$/

/** What mkdtemp puts behind a beginning, or a number of 32 digits as miniflare does. */
const isRandom = (end) => /^(?:[A-Za-z0-9]{6}|[0-9a-f]{32})$/.test(end)
/** An ending a person could have given: a word, also with a number behind it, or six digits with a month among them. Six capitals count as random. */
function looksGiven(end) {
  if (/^(?:[A-Z]?[a-z]+|[a-z]+\d+)$/.test(end)) return true
  return /^\d{6}$/.test(end) && end.match(/../g).some((two) => Number(two) >= 1 && Number(two) <= 12)
}
const fits = (rule, name) => name.startsWith(rule.name) && isRandom(name.slice(rule.name.length))

/** Whether the rules let this go, by what lies in it: each rule that names it has to agree. */
function mayGo(name, rules, seen, now) {
  const { kind } = seen.get('')
  let newest = 0
  for (const { at } of seen.values()) newest = Math.max(newest, at)
  const isOlder = (hours) => now - newest >= hours * HOUR
  if (kind === 'file') return OWN_FILE.test(name) && isOlder(6)
  const wanted = rules.filter((rule) => fits(rule, name))
  return kind === 'folder' && wanted.length > 0 && wanted.every((rule) => isOlder(rule.hours) && (rule.isOwn || !looksGiven(name.slice(rule.name.length))) && (!rule.empty || seen.size === 1))
}

/** Takes the old temporary folders that lie directly in `folder`, and says how many. */
export function sweep(folder, leaves = [], now = Date.now(), until = Infinity, say = () => {}) {
  const rules = [...OWN, ...goodLeaves(leaves)]
  const isOurs = (name) => OWN_FILE.test(name) || rules.some((rule) => fits(rule, name))
  putBackIn(folder, isOurs, say)
  let gone = 0
  for (const name of readdirSync(folder)) {
    if (Date.now() > until) break
    if (!isOurs(name)) continue
    const path = join(folder, name)
    // A fresh one need not be looked through.
    if (now - (lstatSync(path, { throwIfNoEntry: false })?.mtimeMs ?? now) < 6 * HOUR) continue
    if (takeIf(path, (seen) => mayGo(name, rules, seen, now), say)) gone++
  }
  return gone
}

const LIST = /^([0-9a-f]{40,64})\.json(?:\.gz)?$/
const NOTE = /^(\d+)\.json$/
/** What lies in a folder of the store, once what a stopped sweep had set aside is back. */
function namesIn(folder, kind, say) {
  if (!existsSync(folder)) return []
  putBackIn(folder, (name) => kind.test(name), say)
  return readdirSync(folder)
}

const KEPT = 50
/** One file or two for each version, what each test touches (uses) and the notes of landings (waiting, asked): the newest fifty, the newest of each day before those, and whatever somebody stands on. */
function sweepVersions(store, name, now, say) {
  const folder = store.at(name)
  const lists = new Map()
  for (const name of namesIn(folder, LIST, say)) {
    const commit = LIST.exec(name)?.[1]
    const at = commit && statSync(join(folder, name), { throwIfNoEntry: false })?.mtimeMs
    if (!at) continue
    const one = lists.get(commit) ?? { commit, files: [], at: 0 }
    one.files.push(join(folder, name))
    one.at = Math.max(one.at, at)
    lists.set(commit, one)
  }
  if (lists.size <= KEPT) return
  const sorted = [...lists.values()].sort((a, b) => b.at - a.at)
  // Throws when somebody cannot be asked where they stand: then none goes this time.
  const stands = [...standsOn(store)]
  const held = new Set(name === 'waiting' ? stands.map((version) => store.waitsFrom(version)) : stands)
  const days = new Set()
  for (const { commit, files, at } of sorted.slice(KEPT)) {
    const day = Math.floor(at / DAY)
    if (!days.has(day) || held.has(commit)) days.add(day)
    else for (const file of files) takeIf(file, (seen) => now - seen.get('').at >= HOUR, say)
  }
}

/** The versions somebody stands on now: each folder, also one that is away, a running landing, the last night and one that has not ended, the end of the branch. */
function standsOn(store) {
  const landing = store.at('landing')
  const roots = (existsSync(landing) ? readdirSync(landing) : []).filter((name) => NOTE.test(name)).map((name) => readJson(join(landing, name), {}).root)
  const last = (readJson(store.at('night.json')) ?? readJson(store.at('train.json'), {})).head
  const open = readJson(store.at('night-open.json'), {}).version
  const from = [store.head(), ...[last, open].filter((one) => one !== undefined), ...basesOf(store, roots.filter(Boolean))]
  if (from.some((version) => !/^[0-9a-f]{40,64}$/.test(version))) throw new Error('a note names no version')
  return new Set(from)
}

/** Notes of landings: who lives also touches its note, and the name of the file says who that is. */
function sweepNotes(store, now, say) {
  const folder = store.at('landing')
  for (const name of namesIn(folder, NOTE, say)) {
    const pid = Number(NOTE.exec(name)?.[1])
    if (pid > 0) takeIf(join(folder, name), (seen) => now - seen.get('').at > DAY && !lives(pid), say)
  }
}

/** The rules of a project, or none when its settings cannot be read or say something nobody may act on. */
function leavesOf(store) {
  try {
    return goodLeaves(store.config().leaves ?? [])
  } catch {
    return []
  }
}

/** True once an hour: whoever asks then does it. */
function isDue(mark, isNow) {
  if (!isNow && Date.now() - (statSync(mark, { throwIfNoEntry: false })?.mtimeMs ?? 0) < HOUR) return false
  mkdirSync(dirname(mark), { recursive: true })
  writeFileSync(mark, '')
  return true
}

/** Nobody hears a sweep: what it could not put back is told by the next command. */
const notBack = () => join(slotsFolder(), 'not-back.txt')
function tellNotBack(say) {
  if (!existsSync(notBack())) return
  say(readFileSync(notBack(), 'utf8').trim())
  rmSync(notBack(), { force: true })
}

/**
 * Temporary folders at most once an hour for each set of rules, lists and notes for each day branch, beside the command that
 * asked, which does not wait. GUT_SWEEP=now: at once, and it waits. GUT_NO_SWEEP: nothing. store: null outside every project.
 */
export function sweepNow(store, say) {
  if (process.env.GUT_NO_SWEEP) return
  const isNow = process.env.GUT_SWEEP === 'now'
  try {
    tellNotBack(say)
    const leaves = store ? leavesOf(store) : []
    const rules = createHash('sha256').update(JSON.stringify(leaves)).digest('hex').slice(0, 16)
    const folders = isDue(join(slotsFolder(), `swept-${rules}`), isNow) ? [tmpdir(), process.env.GUT_RUNNER_TEMP ?? 'C:/sepher-ci/home/tmp'] : []
    const gitDir = store && isDue(store.at('swept'), isNow) ? store.gitDir : null
    if (folders.length === 0 && !gitDir) return
    const args = [fileURLToPath(import.meta.url), JSON.stringify({ folders, leaves, gitDir })]
    // Windows keeps the folder a program stands in, and nobody drops the top of a disk.
    const options = { cwd: parse(process.execPath).root, stdio: 'ignore', windowsHide: true }
    if (isNow) spawnSync(process.execPath, args, options)
    else spawn(process.execPath, args, { ...options, detached: true }).unref()
  } catch {
    // a test run never fails because of old folders
  }
}

/** The beginning of a name that ends at random, or nothing. */
const kindOf = (name) => [32, 6].map((long) => [name.slice(0, -long), name.slice(-long)]).find(([kind, end]) => kind && isRandom(end) && !looksGiven(end))?.[0]

/**
 * From now on: the temporary folders that came and are still there, or none when another run was at work too. known: the names
 * some rule gives; unknown: [beginning, how many] of every kind no rule names, from three on.
 */
export function watchTemp(store) {
  // The folder of a night that began beside this run is none of this run's.
  const rules = [...OWN.filter((rule) => rule.name !== 'gut-night-'), ...(store ? leavesOf(store) : [])]
  const all = () => {
    try {
      return readdirSync(tmpdir(), { withFileTypes: true })
    } catch {
      return []
    }
  }
  const there = () => all().filter((one) => one.isDirectory()).map((one) => one.name)
  const before = new Set(there())
  const wasAlone = watchRuns()
  return () => {
    const came = wasAlone() ? there().filter((name) => !before.has(name)) : []
    const named = (name) => [...OWN, ...rules].some((rule) => fits(rule, name))
    const kinds = Map.groupBy(came.filter((name) => !named(name) && kindOf(name)), kindOf)
    return {
      known: came.filter((name) => rules.some((rule) => fits(rule, name))),
      unknown: [...kinds].filter(([, names]) => names.length >= 3).map(([kind, names]) => [kind, names.length]),
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { folders, leaves, gitDir } = JSON.parse(process.argv[2])
  const each = (work) => {
    try {
      work()
    } catch {
      // the next one all the same
    }
  }
  const now = Date.now()
  const say = (text) => appendFileSync(notBack(), `${text}\n`)
  if (gitDir) {
    each(() => sweepNotes(openStore(gitDir), now, say))
    for (const name of ['uses', 'waiting', 'asked']) each(() => sweepVersions(openStore(gitDir), name, now, say))
  }
  for (const folder of folders.filter((one) => existsSync(one))) each(() => sweep(folder, leaves, now, now + 10 * 60e3, say))
}
