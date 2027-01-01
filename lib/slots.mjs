// One queue for the whole computer: only so many test runs at once, whoever starts them.
import { appendFileSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statfsSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { availableParallelism, cpus, freemem, tmpdir } from 'node:os'
import { join } from 'node:path'
import { atWork, clock, heldBy, heldByOther, lives, pauseWords, whyNotHere } from './hold.mjs'
import { during, teller, whoIsThis } from './says.mjs'
import { clearUp } from './take.mjs'

const folder = process.env.GUT_SLOTS ?? join(tmpdir(), 'gut-slots')
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
const mine = new Set()
const BEAT = Number(process.env.GUT_BEAT ?? 5000)
const LOOKS = Number(process.env.GUT_LOOKS ?? 400)
const beats = new Map()
let beating = null
process.on('exit', () => mine.forEach((file) => clearUp(() => rmSync(file, { force: true }))))

// A process number is given to somebody else soon after its owner died, so a number alone says nothing: every owner
// touches its files as long as it lives. Counted in looks, not in time: after the computer slept, nobody is taken for dead.
function silent(file) {
  const beat = statSync(file).mtimeMs
  const last = beats.get(file)
  const looks = last?.beat === beat ? last.looks + 1 : 0
  beats.set(file, { beat, looks })
  return looks > LOOKS
}

function touch() {
  const now = new Date()
  for (const file of mine)
    try {
      utimesSync(file, now, now)
    } catch {
      // gone, or held by another program for a moment
    }
}

function alive(file) {
  let pid
  try {
    const text = readFileSync(file, 'utf8')
    pid = Number(text)
    // The line end says that this owner touches its files; one of an older gut does not.
    if (text.endsWith('\n') && silent(file)) return false
  } catch {
    return false
  }
  // Just made and not yet written: somebody is there.
  return !pid || lives(pid)
}

function holder(file) {
  try {
    return Number(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function clear(file) {
  const away = `${file}.${process.pid}.gone`
  try {
    renameSync(file, away)
    rmSync(away, { force: true })
  } catch {
    // another one cleared it
  }
}

function own(file) {
  try {
    writeFileSync(file, `${process.pid}\n`, { flag: 'wx' })
    mine.add(file)
    beating ??= setInterval(touch, BEAT).unref()
    return true
  } catch (error) {
    if (error.code === 'EEXIST') return false
    if (error.code === 'EPERM' || error.code === 'EBUSY') return false
    throw error
  }
}

/** With a name: does somebody wait who comes before it? Tickets sort by who was let in first, then by when they came. */
const somebodyWaits = (before = null, only = '') =>
  readdirSync(folder).some((name) => {
    if (!/^wait-[0-2]-\d+-/.test(name) || (before && name >= before) || !name.endsWith(only)) return false
    const file = join(folder, name)
    if (mine.has(file)) return false
    if (alive(file)) return true
    clear(file)
    return false
  })

// Beside the file of a place and never in it: an older gut takes what is in there for a number.
const whoFile = (slot) => `${slot}.who`
/** Who has these places now, the longest first: [{ pid, folder, command, since }]. An older gut writes down its number only. */
function holders(names) {
  return readdirSync(folder)
    .filter((name) => names.test(name))
    .flatMap((name) => {
      const pid = holder(join(folder, name))
      if (!pid) return []
      try {
        const who = JSON.parse(readFileSync(whoFile(join(folder, name)), 'utf8'))
        return [who.pid === pid ? who : { pid }]
      } catch {
        return [{ pid }]
      }
    })
    .sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity) || 0)
}

let noted = 0
/** What the computer's places are used for: when, seconds waited, seconds held, whose. Read it before changing the queue. */
function note(came, began) {
  const seconds = (ms) => Math.round(ms / 1000)
  const words = process.argv.slice(2).filter((word) => !word.startsWith('-')).slice(0, 2).map((word) => word.slice(0, 40))
  try {
    appendFileSync(join(folder, 'used.tsv'), [new Date().toISOString(), seconds(began - came), seconds(Date.now() - began), ...words, process.cwd()].join('\t') + '\n')
    noted++
  } catch {
    // a list nobody has to have
  }
}

/** From now on, asked between runs of its own: was nobody else at work on this computer since? Whoever came and went left a line. */
export function watchRuns() {
  const others = () => {
    try {
      return readFileSync(join(folder, 'used.tsv'), 'latin1').split('\n').length - noted
    } catch (error) {
      return error.code === 'ENOENT' ? 1 - noted : NaN
    }
  }
  const before = others()
  const isAlone = () => atWork().length === 0 && !heldByOther()
  const wasAlone = isAlone()
  // In this order: a run writes its line before it gives its place back.
  return () => wasAlone && isAlone() && others() === before
}

// Runs differ by a hundred times in what they need: five of them can fill the computer or leave most of it idle. So
// `count` places are always there, and more are given while the computer has room.
const MOST = Number(process.env.GUT_MOST ?? 9)
const SETTLES = Number(process.env.GUT_SETTLES ?? 6000)
const letIn = join(folder, 'let-in')
/** With less of its processors idle the computer is full. */
const ROOM = 0.3
let sample = null
const lookAtProcessors = () => cpus().reduce((all, { times: t }) => ({ idle: all.idle + t.idle, all: all.all + t.user + t.nice + t.sys + t.irq + t.idle }), { idle: 0, all: 0 })
function hasRoom() {
  const now = Date.now()
  try {
    // Who was just let in has not begun to work yet.
    if (now - statSync(letIn).mtimeMs < SETTLES) return ((sample = null), false)
  } catch {
    // nobody was let in yet
  }
  const times = lookAtProcessors()
  if (!sample) sample = { now, ...times }
  if (now - sample.now < SETTLES / 2) return false
  const idle = (times.idle - sample.idle) / Math.max(1, times.all - sample.all)
  sample = null
  if (process.env.GUT_IDLE) return Number(process.env.GUT_IDLE) > ROOM
  return idle > ROOM && freemem() > 2.5 * 2 ** 30
}

/**
 * Looks at the processors from now on. wasFull(from, to): were under a third of them idle between these two times (of
 * performance.now)? What was not measured was not full.
 */
export function watchFull() {
  const looks = []
  const look = () => looks.push({ at: performance.now(), ...lookAtProcessors() })
  look()
  const timer = setInterval(look, 2000).unref()
  return {
    end: () => clearInterval(timer),
    wasFull(from, to) {
      if (process.env.GUT_IDLE) return Number(process.env.GUT_IDLE) < ROOM
      if (looks.at(-1).at < to) look()
      const first = looks.findLast(({ at }) => at <= from) ?? looks[0]
      const last = looks.find(({ at }) => at >= to) ?? looks.at(-1)
      return last.all > first.all && (last.idle - first.idle) / (last.all - first.all) < ROOM
    },
  }
}

/** Said beside a red that ran out of time. What runs on the MacBook does not fill this computer. */
export function howFull() {
  const others = new Set(atWork().filter(({ name, pid }) => pid !== process.pid && !name.startsWith('away')).map(({ name, pid }) => pid ?? name)).size
  return `the computer then: ${availableParallelism()} processors, ${(freemem() / 2 ** 30).toFixed(1)} GB of memory free, ${others || 'no'} other ${others === 1 ? 'run' : 'runs'} of gut`
}

// Windows lets its memory file grow with what runs side by side: on a full disk everything breaks at once.
const TIGHT = 10 * 2 ** 30
function diskIsTight() {
  if (process.env.GUT_DISK) return Number(process.env.GUT_DISK) < TIGHT
  try {
    const { bavail, bsize } = statfsSync(folder)
    return bavail * bsize < TIGHT
  } catch {
    return false
  }
}

/** Whether this command was at work here already: then a pause lets it come to its end. */
let hasBegun = false
const isHolder = () => process.env.GUT_HELD && heldBy()?.token === process.env.GUT_HELD
/** Before a command starts the project's own checks here, which take no place of the queue: it waits while the computer is paused. */
export async function beginHere(say) {
  const tell = teller(say)
  for (let why; !hasBegun && !isHolder() && (why = pauseWords()); await rest(1000)) tell(why, `waiting: ${why}`)
  hasBegun = true
}

const SMALL = 2
/** The first free one of these places, or null. */
function seat(names) {
  for (const name of names) {
    const file = join(folder, name)
    if (own(file)) return file
    if (!alive(file)) clear(file)
  }
  return null
}
const numbered = (word, from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => `${word}-${from + i}`)

/** `small`: a short run, which has two places of its own beside the others and waits there only for other short ones. `train`: one place of its own, for the old tests. Who came first goes first; a landing or a try before a loose script. Work that can wait (planted faults) lets every other run go before it; `first` goes before all. `since`: in line since then, for who has to come again. `long`: about how many milliseconds the work takes; it stands that much further back three times over, so a short run passes a long one, and nobody waits for ever. `isEndless`: one of very many short runs of a command, each of which asks anew whether the computer is paused. */
export async function withSlot(count, work, { canWait = false, loose = false, first = process.env.GUT_FIRST === '1', since = Date.now(), long = 0, say, small = false, train = false, isEndless = canWait } = {}) {
  mkdirSync(folder, { recursive: true })
  const name = `wait-${first ? 0 : loose ? 2 : 1}-${String(Math.round(since + 3 * long)).padStart(15, '0')}-${process.pid}-${Math.random().toString(36).slice(2)}${small ? '.small' : ''}`
  const ticket = join(folder, name)
  const came = Date.now()
  if (!canWait && !train) own(ticket)
  const tell = teller(say)
  const places = train ? /^train-\d+$/ : small ? /^(?:small|slot)-\d+$/ : /^slot-\d+$/
  let isNamed = false
  const look = async () => {
    // The whole computer is held for one thing, as a Check, or paused: nobody else begins.
    const why = whyNotHere({ hasBegun: hasBegun && !isEndless })
    if (why) {
      tell(why, `waiting: ${why}`)
      await rest(1000)
      return null
    }
    let slot = null
    const tight = diskIsTight()
    if (tight) slot = train || !somebodyWaits(canWait ? null : name) ? seat(['slot-0']) : null
    else if (train) slot = seat(['train-0'])
    else {
      if (small && !somebodyWaits(name, '.small')) slot = seat(numbered('small', 0, SMALL))
      if (slot === null && !somebodyWaits(canWait ? null : name))
        slot = seat(numbered('slot', 0, count)) ?? (MOST > count && hasRoom() ? seat(numbered('slot', count, MOST)) : null)
    }
    if (slot !== null) return slot
    const [first, ...others] = holders(places)
    if (tight) tell('disk', 'waiting: less than 10 GB of disk is free, so only one run at a time')
    else if (first?.since) {
      isNamed = true
      tell(`${first.pid} ${first.since}`, `waiting: ${first.folder} has the place with ${first.command} since ${clock(first.since)}${others.length > 0 ? `, and ${others.length} more` : ''}`)
    }
    // Who was just let in has not written down yet who it is, and between two of them nobody is there.
    else if (!isNamed && Date.now() - came > 1000) tell('somebody', 'waiting: other test runs have the computer')
    await rest(150)
    return null
  }
  let slot = null
  await during('a free place', async () => {
    while (slot === null) slot = await look()
  })
  hasBegun = true
  // Its place is taken from now on, however long it waited.
  const who = whoFile(slot)
  mine.add(who)
  clearUp(() => writeFileSync(who, JSON.stringify({ pid: process.pid, ...whoIsThis(), since: Date.now() })))
  writeFileSync(letIn, '')
  rmSync(ticket, { force: true })
  mine.delete(ticket)
  const began = Date.now()
  try {
    return await work()
  } finally {
    note(came, began)
    // Before the place itself: after that the next one writes its own.
    if (holder(slot) === process.pid) clearUp(() => rmSync(who, { force: true }))
    mine.delete(who)
    // Taken away and given to somebody else meanwhile: then it is theirs.
    if (holder(slot) === process.pid) clearUp(() => rmSync(slot, { force: true }))
    mine.delete(slot)
  }
}
