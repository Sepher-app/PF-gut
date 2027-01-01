// One lock over every test run of this computer, and with `mac` of the MacBook too. Who measures or checks with the
// whole computer takes it; every other run waits by itself until it is given back.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const slotsFolder = () => process.env.GUT_SLOTS ?? join(tmpdir(), 'gut-slots')
export const holdFile = () => join(slotsFolder(), 'held')
const SILENT = Number(process.env.GUT_SILENT ?? 60_000)
const LOOKS = 10
const rest = (ms) => new Promise((done) => setTimeout(done, ms))

export function lives(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

let seen = null
/** A process number is soon somebody else's. So a holder must also touch its file; counted in looks, as the computer may have slept. */
function silent(file) {
  const beat = statSync(file).mtimeMs
  if (seen?.beat !== beat) seen = { beat, at: Date.now(), looks: 0 }
  seen.looks += 1
  return seen.looks > LOOKS && Date.now() - seen.at > SILENT
}

/** Who holds the computer: { token, why, since, here }, or null. One who died holds nothing. `here`: the MacBook goes on. */
export function heldBy() {
  const file = holdFile()
  let held
  try {
    held = JSON.parse(readFileSync(file, 'utf8'))
    if (lives(held.pid) && !silent(file)) return held
  } catch (error) {
    if (error.code === 'ENOENT') return null
    // Just made and not yet written, or held by another program for a moment.
    try {
      if (!silent(file)) return { token: '', why: 'somebody', since: Date.now() }
    } catch {
      return null
    }
  }
  const away = `${file}.${process.pid}.gone`
  try {
    renameSync(file, away)
    rmSync(away, { force: true })
  } catch {
    // another one cleared it
  }
  return null
}

/** The holder when it is somebody else: whoever works for the holder has its token in GUT_HELD. */
export function heldByOther() {
  const held = heldBy()
  return held && held.token !== process.env.GUT_HELD ? held : null
}

export const clock = (since) => {
  const at = new Date(since)
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
}
export const heldWords = ({ why, since, here }) => `the whole computer ${here ? 'is' : 'and the MacBook are'} held since ${clock(since)} for ${why}`

// A pause is for a person who needs this computer for a while: no run begins here until somebody says gut go. It belongs to
// no process and ends by nothing else. Who holds the computer goes on under it, and the MacBook is asked meanwhile.
const pauseFile = () => join(slotsFolder(), 'paused')
/** Why nobody begins here now, in words, or null. What stands there and cannot be read is a pause too. */
export function pauseWords() {
  try {
    const { why, since } = JSON.parse(readFileSync(pauseFile(), 'utf8'))
    return `this computer is paused since ${clock(since)} for ${why}; only who paused it ends that, with gut go`
  } catch (error) {
    return error.code === 'ENOENT' ? null : 'this computer is paused, and nobody can read for what; gut go ends that'
  }
}
/** False when it is paused already. */
export function pause(why) {
  mkdirSync(slotsFolder(), { recursive: true })
  try {
    writeFileSync(pauseFile(), JSON.stringify({ why, since: Date.now() }), { flag: 'wx' })
    return true
  } catch (error) {
    if (error.code === 'EEXIST') return false
    throw error
  }
}
export const endPause = () => rmSync(pauseFile(), { force: true })

/** What somebody who wants to begin a run on this computer waits for, in words, or null. hasBegun: a pause stops no command that is at work. */
export function whyNotHere({ hasBegun = false } = {}) {
  const held = heldBy()
  if (held && held.token === process.env.GUT_HELD) return null
  return held ? heldWords(held) : hasBegun ? null : pauseWords()
}

/** The runs at work now, by the files of their places: { name, pid, isNight }; `away` is one on the MacBook, isNight a call of gut night, which goes after all others. */
export function atWork() {
  try {
    return readdirSync(slotsFolder()).flatMap((name) => {
      if (!/^(?:slot|small|train|away)-\d+$/.test(name)) return []
      try {
        const text = readFileSync(join(slotsFolder(), name), 'utf8')
        const pid = Number.parseInt(text, 10)
        return lives(pid) ? [{ name, pid, isNight: text.includes('night') }] : []
      } catch (error) {
        return error.code === 'ENOENT' ? [] : [{ name, pid: null }]
      }
    })
  } catch {
    return []
  }
}

/**
 * Takes the lock, waits until the runs that had begun have ended (at most `drain` ms), and gives back
 * { token, free }. Work done for the holder gets GUT_HELD=<token>, or it waits for ever. Runs on the MacBook go on, unless `mac`.
 */
export async function hold(why, { say = () => {}, drain = 20 * 60_000, mac = false } = {}) {
  // Part of something that holds it already.
  const held = heldBy()
  if (held?.token && held.token === process.env.GUT_HELD) {
    if (mac && held.here) throw new Error(`${held.why} holds this computer only, so nothing inside it can keep the MacBook quiet`)
    return { token: held.token, free: async () => {} }
  }
  const words = [fileURLToPath(new URL('./hold-keeper.mjs', import.meta.url)), why, ...(mac ? ['mac'] : [])]
  const keeper = spawn(process.execPath, words, { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true })
  keeper.stdin.on('error', () => {})
  const token = await new Promise((done, fail) => {
    let text = ''
    keeper.stdout.on('data', (piece) => {
      text += piece
      const lines = text.split('\n')
      text = lines.pop()
      for (const line of lines) {
        const { token: mine, waits } = JSON.parse(line)
        if (mine) done(mine)
        else say(`waiting: ${waits}`)
      }
    })
    keeper.once('error', fail)
    keeper.once('exit', () => fail(new Error('the lock of the computer could not be taken')))
  })
  const free = () =>
    new Promise((done) => {
      if (keeper.exitCode !== null) return done()
      keeper.once('exit', () => done())
      keeper.stdin.end()
    })
  const began = Date.now()
  let told = false
  // Twice with nobody there: one that was just let in has its place a moment later.
  for (let quiet = 0; quiet < 2; ) {
    const names = atWork().filter(({ name }) => mac || !name.startsWith('away'))
    quiet = names.length === 0 ? quiet + 1 : 0
    if (names.length > 0 && Date.now() - began > drain) {
      say(`${names.length} runs that began before are still at work; it goes on beside them`)
      break
    }
    if (names.length > 0 && !told) say(`the computer is held; waiting for ${names.length} runs that had begun`)
    told ||= names.length > 0
    if (quiet < 2) await rest(500)
  }
  return { token, free }
}
