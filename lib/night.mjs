// The night: once a day every promise of what has landed is asked, and the lead hears of it once. What it is, and its states:
//   due      no night that began since the last 01:00 had a whole answer: a command starts a process beside itself
//   at work  night.lock says whose; night-open.json holds the version, and what the calls that ended whole have answered
//   stopped  the same with nobody at work: an hour after the last try a later command goes on, for the same version alone
//   whole    every file has answered: that is night.json now, and night-open.json holds no answer any more
//   told     night-news.json keeps the words until one command of the lead has taken them
// After a whole answer come the old tests that what landed touches, on the other system and with a line of their own.
// old-tests-left.json holds those that have no answer yet, with the landings that touch them.
// One that starts by itself asks the other system and nothing else: `nightOn: 'here'` is for who types gut night.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, parse } from 'node:path'
import { fileURLToPath } from 'node:url'
import { callAway, farOf } from './away.mjs'
import { runTests, waitKey } from './checks.mjs'
import { owed } from './far.mjs'
import { git, gitText } from './git.mjs'
import { recordAfter } from './greens.mjs'
import { atWork, heldByOther, heldWords, lives, slotsFolder } from './hold.mjs'
import { touchedOldTests } from './old-tests.mjs'
import { pick } from './pick.mjs'
import { openProject } from './project.mjs'
import { clean, during, namesOf, nothingRan, print } from './says.mjs'
import { makePlace, openStore, readJson, writeJson } from './store.mjs'
import { takeIf } from './take.mjs'

const MINUTE = 60e3
const HOUR = 60 * MINUTE
const [LAST, OPEN, NEWS, LOCK, OLD] = ['night.json', 'night-open.json', 'night-news.json', 'night.lock', 'old-tests-left.json']
const now = () => Number(process.env.GUT_NOW ?? Date.now())
const stamp = () => new Date(now()).toISOString()
/** A time that cannot be read, or lies more than a day ahead as after a wrong clock, is none. */
const isSince = (at, since) => Date.parse(at) >= since && Date.parse(at) <= now() + 24 * HOUR

// ---- what is written down

/** Half a record, as after a full disk, is none. */
function read(store, name) {
  try {
    return readJson(store.at(name), null)
  } catch {
    return null
  }
}

/** { head, at, reds }: the version asked wholly last, when that night began, what was red. Of an earlier gut's record only the version counts. */
function lastWhole(store) {
  const isVersion = (word) => /^[0-9a-f]{40,64}$/.test(word)
  const last = read(store, LAST)
  if (isVersion(last?.head)) return last
  const { head } = read(store, 'train.json') ?? {}
  return { head: isVersion(head) ? head : null, reds: [] }
}

/** The begin of a project's day asks everything, and stands for its first night. */
export const dayBegins = (store, head) => writeJson(store.at(LAST), { head, at: stamp(), reds: [] })

const isPartOf = (store, version, head) => git(['--git-dir', store.gitDir, 'merge-base', '--is-ancestor', version, head], { allow: [1, 128] }).code === 0

/** How many landings no night has asked, and since which version: where the day began, when no night of this branch is known. */
export function nightBehind(store, head) {
  const last = lastWhole(store).head
  const hasRun = last !== null && isPartOf(store, last, store.head())
  const since = hasRun ? last : store.home.start
  return { behind: Number(gitText(['--git-dir', store.gitDir, 'rev-list', '--first-parent', '--count', `${since}..${head}`])), since, hasRun }
}

// ---- beside every command

function isDue(store) {
  const one = new Date(now()).setHours(1, 0, 0, 0)
  if (store.config().night !== true || now() < one) return false
  return !isSince(lastWhole(store).at, one) && !isSince(read(store, OPEN)?.tried, now() - HOUR)
}

/**
 * Starts the night beside this command when it is due. Whatever goes wrong here is no matter to the command. Gives what
 * GUT_NIGHT_WAIT=1 waits for, or null.
 */
export function startNight(store) {
  try {
    if (!isDue(store)) return null
    // It works for nobody: not under the lock of whoever started it, nor in their folder, which Windows would keep.
    const env = { ...process.env }
    for (const name of ['GUT_HELD', 'GUT_FIRST', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[name]
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), store.gitDir], { cwd: parse(process.execPath).root, env, stdio: 'ignore', windowsHide: true, detached: true })
    const ended = new Promise((done) => ['exit', 'error'].forEach((how) => child.once(how, done)))
    if (process.env.GUT_NIGHT_WAIT === '1') return ended
    child.unref()
  } catch {
    // the next command tries again
  }
  return null
}

/** What the nights since then have to say, to one command alone. */
export function tellNight(store) {
  let news = null
  if (takeIf(store.at(NEWS), () => (news = read(store, NEWS)) !== null)) print(news.text)
}

// ---- the other system

/** No run there takes as long: a mark older than this was left by one that was stopped. */
const MARK_MOST = 2 * HOUR
/** Who else uses the other system or wants it, in words, or null: they go first between two calls. Another project's night does not. */
function whoWants() {
  const held = heldByOther()
  if (held) return heldWords(held)
  const isFresh = (name) => Date.now() - (statSync(join(slotsFolder(), name), { throwIfNoEntry: false })?.mtimeMs ?? 0) < MARK_MOST
  const isOther = atWork().some(({ name, isNight }) => name.startsWith('away-') && !isNight && isFresh(name))
  return isOther ? 'another run is there' : null
}

/** keep: writes down what these files answered, and the reds that belong to none of them. */
async function askAway(store, project, files, keep, more = {}) {
  const { name, minutes } = farOf(project)
  const run = process.env.GUT_NIGHT_AIR ? [process.env.GUT_NIGHT_AIR] : project.config.far?.run
  const known = { ...more, ...readJson(store.at('times.json'), {}) }
  const left = [...files]
  const late = []
  let lateInARow = 0
  let size = Infinity
  while (left.length > 0) {
    if (!run) throw new Error('the settings name no other system (far)')
    for (const began = Date.now(); whoWants(); await new Promise((done) => setTimeout(done, 1000)))
      if (Date.now() - began > HOUR) throw new Error(`no place on ${name} within an hour: ${whoWants()}`)
    const { lot, isLate, why, answers, silent, outside } = await callAway(project, left, { known, size, run, isNight: true })
    if (isLate && lot.length > 1) {
      size = Math.ceil(lot.length / 2)
      continue
    }
    left.splice(0, lot.length)
    // Where one file alone gave no answer, the next is asked alone too: each lost one would cost a run of halves again.
    size = isLate ? 1 : size * 2
    lateInARow = isLate ? lateInARow + 1 : 0
    if (isLate) late.push(...lot)
    // So many one after the other are not slow files: nobody answers there any more, and the rest would take days.
    if (lateInARow === 3) break
    if (answers.size > 0) keep(answers, outside, silent)
    if (why && !isLate) throw Object.assign(new Error(why), { lot })
  }
  if (late.length > 0) throw Object.assign(new Error(`no answer within ${minutes} minutes, asked alone: ${namesOf(late)}`), { lot: late })
}

// ---- this computer

/** As many at a time as run side by side, so that whoever waits has the place as soon as those have ended. */
async function askHere(store, project, version, files, keep, say) {
  const { lanes } = project.config
  for (let at = 0; at < files.length; at += lanes) {
    const lot = files.slice(at, at + lanes)
    const waiting = store.waiting(version)
    const run = await runTests(project, 'promises', lot, { known: readJson(store.at('times.json'), {}), waiting, canWait: true, say })
    store.saveUses(version, recordAfter(store.uses(version), run))
    noLongerWaiting(store, version, waiting, run)
    const silent = lot.filter((file) => ![...run.failed, ...run.seen].some((one) => one.file === file))
    if (silent.length > 0) throw new Error(`no answer for ${namesOf(silent)}`)
    keep(new Map(lot.map((file) => [file, run.failed.filter((red) => red.file === file)])), run.failed.filter((red) => !lot.includes(red.file)), run.silent)
  }
}

/** What waited until its part is built and is green now waits no longer; what began to wait after this version still does. */
function noLongerWaiting(store, version, waiting, { waited, failed, seen }) {
  if (Object.keys(waiting).length === 0) return
  const still = new Set([...waited, ...failed].map(waitKey))
  const ran = new Set(seen.filter((one) => one.ran > 0).map((one) => one.file))
  const left = (list) => Object.fromEntries(Object.entries(list).filter(([key, one]) => !(key in waiting) || !ran.has(one.file) || still.has(key)))
  store.saveWaiting(version, left(waiting))
  // The next landing goes on from what the newest version says, and one may land just now.
  for (let head = version; head !== store.head(); ) {
    head = store.head()
    store.saveWaiting(head, left(store.waiting(head)))
  }
  writeJson(store.at('waiting.json'), left(readJson(store.at('waiting.json'), {})))
}

// ---- the answer

/** The landings no night has asked before this version, oldest first: { name, changes }. */
function landings(store, version) {
  const ask = (...args) => gitText(['--git-dir', store.gitDir, ...args])
  const list = ask('rev-list', '--first-parent', '--reverse', `${nightBehind(store, version).since}..${version}`)
  return list.split('\n').filter(Boolean).map((commit) => {
    const before = `${commit}^`
    const files = Object.keys(store.changed(before, commit))
    const [was, is] = [before, commit].map((one) => store.texts(one, files))
    const part = /^Part: (.+)$/m.exec(ask('log', '-1', '--format=%B', commit))?.[1]
    return { name: `${store.short(commit)}${part ? ` (${part})` : ''}`, changes: files.map((file) => ({ file, before: was[file], after: is[file] })) }
  })
}

const brokenBy = (names) => (names.length === 0 ? 'nobody knows what broke it' : `broken by ${names.slice(0, 3).join(' or ')}${names.length > 3 ? ` or one of ${names.length - 3} more` : ''}`)
const redLines = (project, { files, name, error, where, by }) => [
  `  ${files.join(', ')}${where === 'away' ? ` on ${farOf(project).name}` : ''}, ${by}`,
  `    ✗ ${clean(name)}`,
  `      ${clean(error.trim().split('\n').slice(0, 3).join(' ')).slice(0, 300)}`,
]

/** The reds { files, name, error, where } that wait for no part, each with who broke it. */
function redsOf(store, project, { version, reds }) {
  const keyOf = ({ files, name }) => waitKey({ file: files.join(), name })
  const waiting = store.waiting(version)
  const told = reds.filter((red) => !(keyOf(red) in waiting))
  if (told.length === 0) return []
  const old = new Map(lastWhole(store).reds.map((red) => [keyOf(red), red.by]))
  const uses = store.uses(version)
  const came = landings(store, version).map(({ name, changes }) => ({ name, go: pick(project, changes, uses).go }))
  return told.map((red) => {
    const by = brokenBy(came.filter(({ go }) => red.files.some((file) => go.has(file))).map(({ name }) => name))
    // Red before and red still: whoever broke it then.
    return { ...red, by: old.get(keyOf(red)) ?? by }
  })
}

/** What landings that are in this version owe the other system: looked up before the version is, so that none is forgiven that came since. */
function owedIn(store) {
  const notes = owed(store).all()
  const version = store.head()
  // A landing that was stopped did not write down its version: once nobody is at it any more, it is in or never comes.
  const isIn = (one) => (/^[0-9a-f]+$/.test(one.version) ? isPartOf(store, one.version, version) : !lives(Number(/-(\d+)\.json$/.exec(one.note)?.[1])))
  return { version, pay: notes.filter(isIn) }
}

/** Asks in `folder` what this round has not asked yet. Gives { reds, paid, words } of its whole answer. */
async function askRest(store, round, { folder, save, isHere, say }) {
  const place = makePlace(store, join(folder, 'place'), 'lead', { tree: round.version, isCopy: true })
  place.save({ base: round.version })
  const project = openProject(place.root, store.config(), store.files(round.version))
  const all = project.promiseTests()
  round.count = all.length
  const left = (where, files) => files.filter((file) => !round.asked[where].includes(file))
  round.silent ??= { here: [], away: [] } // begun by an older gut
  const keep = (where) => (answers, outside, silent) => {
    const note = (files) => ({ name, error = '' }) => round.reds.push({ files, name, error: error.slice(0, 1500), where })
    answers.forEach((failed, file) => failed.forEach(note([file])))
    outside.forEach(note([...answers.keys()]))
    round.asked[where].push(...answers.keys())
    round.silent[where].push(...silent)
    save()
  }
  const owes = project.config.far ? all.filter((file) => round.pay.some((one) => one.file === file)) : []
  await during(() => `${round.asked[isHere ? 'here' : 'away'].length} of ${all.length} files of the night have answered`, async () => {
    if (isHere) await askHere(store, project, round.version, left('here', all), keep('here'), say)
    await askAway(store, project, left('away', isHere ? owes : all), keep('away'))
  })
  const reds = redsOf(store, project, round)
  const isGreenAway = (file) => round.asked.away.includes(file) && !reds.some((red) => red.where === 'away' && red.files.includes(file))
  const { here, away } = round.silent
  const none = [...nothingRan(here), ...nothingRan(away, farOf(project).name)].map((line) => `  ${line}`)
  const answered = all.length - new Set([...here, ...away]).size
  const words = [reds.length === 0 ? `green, ${answered} files` : `RED, ${reds.length} promises in ${answered} files`, ...reds.flatMap((red) => redLines(project, red)), ...none].join('\n')
  return { reds, paid: round.pay.filter(({ file }) => !project.files[file] || isGreenAway(file)), words, project }
}

// ---- the old tests

const OLD_MOST = 100
/** Those that have no answer since the last night, then those the landings since then touch, the nearest first: { file: [names of landings] }. */
function oldToAsk(store, project, version) {
  const old = project.config.far ? project.oldTests() : []
  if (old.length === 0) return {}
  const wait = Object.fromEntries(Object.entries(read(store, OLD) ?? {}).filter(([file]) => project.files[file]))
  const texts = store.texts(version, old)
  const uses = store.oldUses()
  const touched = landings(store, version).flatMap(({ name, changes }) => touchedOldTests(project, old, () => texts, uses, changes).list.map(({ test }, at) => ({ test, at, name })))
  for (const { test, name } of touched.sort((a, b) => a.at - b.at)) wait[test] = [...new Set([...(wait[test] ?? []), name])]
  return wait
}

/** Gives { isGreen, isRed, words, left }, or null when there is none to ask. left: what has no answer, as it came in. */
async function askOld(store, project, wait) {
  const files = Object.keys(wait).slice(0, OLD_MOST)
  if (files.length === 0) return null
  const more = Object.keys(wait).length - files.length
  const reds = []
  const answered = []
  const none = []
  const keep = (answers, outside, silent) => {
    const note = (files) => ({ name, error = '' }) => reds.push({ files, name, error, where: 'away', by: brokenBy([...new Set(files.flatMap((file) => wait[file]))]) })
    answers.forEach((failed, file) => failed.forEach(note([file])))
    outside.forEach(note([...answers.keys()]))
    answered.push(...answers.keys())
    none.push(...silent)
  }
  const failed = await during('the old tests', askAway(store, project, files, keep, store.oldUses())).then(() => null, (error) => error)
  const why = failed && clean(failed.message).slice(0, 300)
  // Where the night broke off goes last the next time: one file that never answers holds up no other.
  const isLast = (file) => (failed?.lot?.includes(file) ? 1 : 0)
  const left = files.filter((file) => !answered.includes(file)).sort((a, b) => isLast(a) - isLast(b))
  const red = new Set(reds.flatMap((one) => one.files)).size
  const lines = [
    ...(red > 0 ? [`RED, ${red} of ${files.length} files`, ...reds.flatMap((one) => redLines(project, one))] : []),
    ...(why ? [`not finished, ${left.length} of ${files.length} files not asked: ${why}`] : []),
    ...(red === 0 && !why ? [`green, ${files.length - none.length} files`] : []),
    ...nothingRan(none, farOf(project).name),
    ...(more > 0 ? [`${more} more touch what landed and were left out`] : []),
  ]
  return { isGreen: red === 0 && !why, isRed: red > 0, left: Object.fromEntries(left.map((file) => [file, wait[file]])), words: lines.map((line) => (line.startsWith(' ') ? line : `old tests: ${line}`)).join('\n') }
}

// ---- one at a time

const isMine = (store) => read(store, LOCK) === process.pid
/** Who is at work touches the lock: a process number is soon somebody else's. One with no number in it was just made. */
function isAtWork(store) {
  const touched = statSync(store.at(LOCK), { throwIfNoEntry: false })?.mtimeMs ?? 0
  const pid = read(store, LOCK)
  return Date.now() - touched < 5 * MINUTE && (pid === null || lives(pid))
}

function takeLock(store) {
  takeIf(store.at(LOCK), () => !isAtWork(store))
  try {
    writeFileSync(store.at(LOCK), `${process.pid}\n`, { flag: 'wx' })
    return true
  } catch (error) {
    if (existsSync(store.at(LOCK))) return false
    throw error
  }
}

/** One night: { isGreen, text }, or null when another is at work, or none is due and nobody asked for it by hand. */
export async function askNight(store, { isByHand = false, say } = {}) {
  if (!takeLock(store)) return null
  const touched = [store.at(LOCK)]
  const beat = setInterval(() => {
    try {
      if (isMine(store)) touched.forEach((path) => utimesSync(path, new Date(), new Date()))
    } catch {
      // held by another program for a moment
    }
  }, 10_000)
  try {
    return isByHand || isDue(store) ? await goOn(store, { isByHand, say, touched }) : null
  } finally {
    clearInterval(beat)
    takeIf(store.at(LOCK), () => isMine(store))
  }
}

/** Goes on with the round of this version, or begins one. touched: gets the folder of its own, which is in use as long. */
async function goOn(store, { isByHand, say, touched }) {
  const { version, pay } = owedIn(store)
  const open = read(store, OPEN)
  const round = open?.version === version ? open : { version, pay, asked: { here: [], away: [] }, reds: [] }
  round.tried = stamp()
  /** After the computer slept another night may have taken the lock: then that one writes, and this one nothing. */
  const write = (name, what) => {
    if (!isMine(store)) throw new Error('another night has taken its place')
    writeJson(store.at(name), what)
  }
  /** A red that nobody has read stays, whatever the next nights say. isMore: it goes on from what was said last. */
  const tell = (text, { isRed = false, isMore = false } = {}) => {
    const { text: last, reds = [] } = read(store, NEWS) ?? {}
    const before = isMore && last ? [last] : reds
    if (!isByHand && isMine(store)) write(NEWS, { text: [...before, text].join('\n'), reds: isRed ? [...reds, text] : reds })
    return text
  }
  const name = `night ${store.short(version)}`
  write(OPEN, round)
  const folder = mkdtempSync(join(tmpdir(), 'gut-night-'))
  touched.push(folder)
  try {
    const isHere = isByHand && store.config().nightOn === 'here'
    const { reds, paid, words, project } = await askRest(store, round, { folder, save: () => write(OPEN, round), isHere, say })
    const wait = oldToAsk(store, project, version)
    write(OLD, wait)
    // In this order: whoever is stopped in between asks again, and tells nothing old as new.
    write(OPEN, { tried: round.tried })
    owed(store).clear(paid)
    const text = tell(`${name}: ${words}`, { isRed: reds.length > 0 })
    write(LAST, { head: version, at: round.tried, reds })
    const old = await askOld(store, project, wait)
    if (!old) return { isGreen: reds.length === 0, text }
    tell(old.words, { isRed: old.isRed, isMore: true })
    // Told first: what is red there is asked again rather than never heard of.
    write(OLD, old.left)
    return { isGreen: reds.length === 0 && old.isGreen, text: `${text}\n${old.words}` }
  } catch (error) {
    const answered = new Set([...round.asked.here, ...round.asked.away]).size
    return { isGreen: false, text: tell(`${name}: not finished, ${answered} of ${round.count ?? 'all'} files have answered: ${clean(error.message.split('\n')[0]).slice(0, 300)}`) }
  } finally {
    // What is held goes with the sweep.
    takeIf(folder, () => true)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await askNight(openStore(process.argv[2]))
  } catch {
    // nobody hears it: a later command tries again
  }
  process.exit()
}
