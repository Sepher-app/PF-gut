// The night: once a day every promise of what has landed is asked, and the lead hears of it once. What it is, and its states:
//   due      no night that began since the last 01:00 had a whole answer: a command starts a process beside itself
//   at work  night.lock says whose; night-open.json holds the version, and what the calls that ended whole have answered
//   stopped  the same with nobody at work: an hour after the last try a later command goes on, for the same version alone
//   whole    every file has answered: that is night.json now, and night-open.json holds no answer any more
//   told     night-news.json keeps the words until one command of the lead has taken them
// One that starts by itself asks the other system and nothing else: `nightOn: 'here'` is for who types gut night.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, parse } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runNode, runTests, waitKey } from './checks.mjs'
import { owed } from './far.mjs'
import { git, gitText } from './git.mjs'
import { recordAfter } from './greens.mjs'
import { atWork, heldByOther, heldWords, lives, slotsFolder } from './hold.mjs'
import { pick } from './pick.mjs'
import { openProject } from './project.mjs'
import { clean, during, namesOf, print } from './says.mjs'
import { makePlace, openStore, readJson, writeJson } from './store.mjs'
import { takeIf } from './take.mjs'

const MINUTE = 60e3
const HOUR = 60 * MINUTE
const [LAST, OPEN, NEWS, LOCK] = ['night.json', 'night-open.json', 'night-news.json', 'night.lock']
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

/** A call is never broken off for somebody else, so it is short: as many files at most, and as long by the times that are known. */
const LOT = 20
const LOT_LONG = 3 * MINUTE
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

/** What the lines say of these files: a Map of reds by file. A line that cannot be read says nothing. */
function answersIn(text, files) {
  const answers = new Map()
  for (const line of text.split('\n'))
    try {
      const { file, passed, failed } = JSON.parse(line)
      if (files.includes(file) && Number.isInteger(passed)) answers.set(file, failed.map(({ name, error = '' }) => ({ name: `${name}`, error: `${error}` })))
    } catch {
      // words for people
    }
  return answers
}

/** An error outside every test belongs to no file. Vitest says how many it caught; a red end that names no red is one too. */
function errorOutside(lines, answers) {
  const caught = lines.findIndex((line) => /\bcaught \d+ unhandled error/.test(line))
  if (caught < 0 && [...answers.values()].some((failed) => failed.length > 0)) return []
  const after = lines.slice(Math.max(caught, 0))
  return [{ name: '(outside any test)', error: after.find((line) => /^\W*\w*Error\b/.test(line)) ?? after.at(-1) ?? '' }]
}

/** keep: writes down what these files answered, and the reds that belong to none of them. */
async function askAway(store, project, files, keep) {
  const { name = 'the other system', most = LOT, minutes = 10, run } = project.config.far ?? {}
  const program = process.env.GUT_NIGHT_AIR ? [process.env.GUT_NIGHT_AIR] : run
  const known = readJson(store.at('times.json'), {})
  const left = [...files]
  const late = []
  let lateInARow = 0
  let size = Math.min(most, LOT)
  while (left.length > 0) {
    if (!program) throw new Error('the settings name no other system (far)')
    for (const began = Date.now(); whoWants(); await new Promise((done) => setTimeout(done, 1000)))
      if (Date.now() - began > HOUR) throw new Error(`no place on ${name} within an hour: ${whoWants()}`)
    let long = 0
    const lot = left.slice(0, size).filter((file, at) => (long += known[file]?.ms ?? 0) <= LOT_LONG || at === 0)
    const { code, isLate, out } = await runNode([...program, ...lot], { cwd: project.root, env: { AIR_EACH: '1' }, late: minutes * MINUTE, grace: 5000 })
    if (isLate && lot.length > 1) {
      size = Math.ceil(lot.length / 2)
      continue
    }
    left.splice(0, lot.length)
    size = isLate ? 1 : Math.min(most, LOT, size * 2)
    lateInARow = isLate ? lateInARow + 1 : 0
    if (isLate) {
      late.push(...lot)
      // So many one after the other are not slow files: nobody answers there any more, and the rest would take days.
      if (lateInARow === 3) break
      continue
    }
    const answers = answersIn(out, lot)
    const lines = out.split('\n').map(clean).filter((line) => line.trim() && !line.startsWith('{"file"'))
    if (code !== 0 && code !== 1) throw new Error(lines.at(-1) ?? `it ended with ${code}`)
    const silent = lot.filter((file) => !answers.has(file))
    const outside = code === 1 ? errorOutside(lines, answers) : []
    // A red end may be about the file that said nothing, or about all of them: then the whole call is asked again.
    if (code === 0 || silent.length === 0) keep(answers, outside)
    if (silent.length > 0) throw new Error(`no answer for ${namesOf(silent)}${outside.length > 0 ? `: ${outside[0].error}` : ''}`)
  }
  if (late.length > 0) throw new Error(`no answer within ${minutes} minutes, asked alone: ${namesOf(late)}`)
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
    keep(new Map(lot.map((file) => [file, run.failed.filter((red) => red.file === file)])), run.failed.filter((red) => !lot.includes(red.file)))
  }
}

/** What waited until its part is built and is green now waits no longer; what began to wait after this version still does. */
function noLongerWaiting(store, version, waiting, { waited, failed, seen }) {
  if (Object.keys(waiting).length === 0) return
  const still = new Set([...waited, ...failed].map(waitKey))
  const ran = new Set(seen.filter((one) => one.ran > 0).map((one) => one.file))
  const left = (list) => Object.fromEntries(Object.entries(list).filter(([key, one]) => !(key in waiting) || !ran.has(one.file) || still.has(key)))
  store.saveWaiting(version, left(waiting))
  writeJson(store.at('waiting.json'), left(readJson(store.at('waiting.json'), {})))
}

// ---- the answer

/** The landings no night has asked before this version, oldest first: { name, go }, go holding the tests it reaches. */
function landings(store, project, version) {
  const ask = (...args) => gitText(['--git-dir', store.gitDir, ...args])
  const list = ask('rev-list', '--first-parent', '--reverse', `${nightBehind(store, version).since}..${version}`)
  const uses = store.uses(version)
  return list.split('\n').filter(Boolean).map((commit) => {
    const before = `${commit}^`
    const files = Object.keys(store.changed(before, commit))
    const { go } = pick(project, files.map((file) => ({ file, before: store.text(before, file), after: store.text(commit, file) })), uses)
    const part = /^Part: (.+)$/m.exec(ask('log', '-1', '--format=%B', commit))?.[1]
    return { name: `${store.short(commit)}${part ? ` (${part})` : ''}`, go }
  })
}

/** The reds { files, name, error, where } that wait for no part, each with who broke it. */
function redsOf(store, project, { version, reds }) {
  const keyOf = ({ files, name }) => waitKey({ file: files.join(), name })
  const waiting = store.waiting(version)
  const told = reds.filter((red) => !(keyOf(red) in waiting))
  if (told.length === 0) return []
  const old = new Map(lastWhole(store).reds.map((red) => [keyOf(red), red.by]))
  const came = landings(store, project, version)
  return told.map((red) => {
    const names = came.filter(({ go }) => red.files.some((file) => go.has(file))).map(({ name }) => name)
    const more = names.length > 3 ? ` or one of ${names.length - 3} more` : ''
    const by = names.length > 0 ? `broken by ${names.slice(0, 3).join(' or ')}${more}` : 'nobody knows what broke it'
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
  const keep = (where) => (answers, outside) => {
    const note = (files) => ({ name, error = '' }) => round.reds.push({ files, name, error: error.slice(0, 1500), where })
    answers.forEach((failed, file) => failed.forEach(note([file])))
    outside.forEach(note([...answers.keys()]))
    round.asked[where].push(...answers.keys())
    save()
  }
  const owes = project.config.far ? all.filter((file) => round.pay.some((one) => one.file === file)) : []
  await during(() => `${round.asked[isHere ? 'here' : 'away'].length} of ${all.length} files of the night have answered`, async () => {
    if (isHere) await askHere(store, project, round.version, left('here', all), keep('here'), say)
    await askAway(store, project, left('away', isHere ? owes : all), keep('away'))
  })
  const reds = redsOf(store, project, round)
  const isGreenAway = (file) => round.asked.away.includes(file) && !reds.some((red) => red.where === 'away' && red.files.includes(file))
  const lines = reds.flatMap(({ files, name, error, where, by }) => [
    `  ${files.join(', ')}${where === 'away' ? ` on ${project.config.far?.name ?? 'the other system'}` : ''}, ${by}`,
    `    ✗ ${clean(name)}`,
    `      ${clean(error.trim().split('\n').slice(0, 3).join(' ')).slice(0, 300)}`,
  ])
  const words = reds.length === 0 ? `green, ${all.length} files` : [`RED, ${reds.length} promises in ${all.length} files`, ...lines].join('\n')
  return { reds, paid: round.pay.filter(({ file }) => !project.files[file] || isGreenAway(file)), words }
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
  /** A red that nobody has read stays, whatever the next nights say. */
  const tell = (words, isRed = false) => {
    const text = `night ${store.short(version)}: ${words}`
    const unread = read(store, NEWS)?.reds ?? []
    if (!isByHand && isMine(store)) write(NEWS, { text: [...unread, text].join('\n'), reds: isRed ? [...unread, text] : unread })
    return text
  }
  write(OPEN, round)
  const folder = mkdtempSync(join(tmpdir(), 'gut-night-'))
  touched.push(folder)
  try {
    const isHere = isByHand && store.config().nightOn === 'here'
    const { reds, paid, words } = await askRest(store, round, { folder, save: () => write(OPEN, round), isHere, say })
    // In this order: whoever is stopped in between asks again, and tells nothing old as new.
    write(OPEN, { tried: round.tried })
    owed(store).clear(paid)
    const text = tell(words, reds.length > 0)
    write(LAST, { head: version, at: round.tried, reds })
    return { isGreen: reds.length === 0, text }
  } catch (error) {
    const answered = new Set([...round.asked.here, ...round.asked.away]).size
    return { isGreen: false, text: tell(`not finished, ${answered} of ${round.count ?? 'all'} files have answered: ${clean(error.message.split('\n')[0]).slice(0, 300)}`) }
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
