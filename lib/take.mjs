// The one way in which gut takes away what somebody may still need: what lies there is written down and asked whether
// it may go; then all of it is renamed aside in one step, looked at once more, and exactly what was seen is taken.
// Whatever is held, in doubt or not as it was stands whole where it stood.
import { createHash } from 'node:crypto'
import { accessSync, constants, lstatSync, readdirSync, renameSync, rmdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { lives } from './hold.mjs'

const kindOf = (about) => (about.isSymbolicLink() ? 'link' : about.isDirectory() ? 'folder' : about.isFile() ? 'file' : 'other')
/** The time of the last change can be set back by hand. What the system notes of its own (ctime) cannot, but it moves too when another name of the same file goes. */
const wordsOf = (about) => (about.isDirectory() ? `${about.ino}` : `${about.ino} ${about.size} ${about.mtimeMs}`)

/**
 * All that lies at `path`, itself first under the name '': a Map of { kind, at, words, noted }, `at` the time of its last
 * change. Renaming a file moves its ctime, so that of `path` itself is left out. A link is told as a link and never followed. Throws when a part cannot be read: nobody knows then what is in it.
 */
export function look(path) {
  const all = new Map()
  const walk = (name) => {
    const about = lstatSync(join(path, name))
    const kind = kindOf(about)
    all.set(name, { kind, at: about.mtimeMs, words: wordsOf(about), noted: kind === 'folder' || name === '' ? '' : about.ctimeMs })
    if (kind === 'folder') for (const inner of readdirSync(join(path, name))) walk(join(name, inner))
  }
  walk('')
  return all
}

/** One word for what was seen; another one as soon as anything came, went or changed. isLeftOut: names that do not count. */
export function markOf(seen, isLeftOut = () => false) {
  const lines = [...seen].filter(([name]) => !isLeftOut(name)).map(([name, one]) => `${name}\0${one.kind} ${one.words} ${one.noted}`)
  return createHash('sha256').update(lines.sort().join('\n')).digest('hex')
}

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const HELD = ['EPERM', 'EBUSY', 'EACCES']
/** Windows refuses for a moment what a scanner looks at, or what has just been emptied. */
function patiently(work) {
  for (let n = 0; ; n++)
    try {
      return work()
    } catch (error) {
      if (process.platform !== 'win32' || n === 5 || ![...HELD, 'ENOTEMPTY'].includes(error.code)) throw error
      pause(100)
    }
}

/** What is cleared away once the answer is known never changes it; what stays is taken by a later sweep. */
export function clearUp(work) {
  try {
    work()
  } catch {
    // held for a moment, or gone already
  }
}

/** Takes away what was seen, the innermost first, and never through a link. What was not seen keeps its folder: that throws. */
function take(path, seen) {
  for (const [name, { kind, words }] of [...seen].reverse()) {
    const at = join(path, name)
    const about = lstatSync(at)
    if (kindOf(about) !== kind || wordsOf(about) !== words) throw new Error(`${at} was changed meanwhile`)
    patiently(() => {
      if (kind === 'folder') return rmdirSync(at)
      try {
        unlinkSync(at)
      } catch (error) {
        // A link to a folder is a folder to some versions of Windows.
        if (kind !== 'link' || process.platform !== 'win32') throw error
        rmdirSync(at)
      }
    })
  }
}

/** A name set aside says what it was, who did it and when. */
const AWAY = /^(.+)\.gone-(\d+)-([0-9a-z]+)$/s
/** Whether who set this aside is still at it. A process number is soon somebody else's, so nobody is for longer than a day. */
export function isAtWork(away) {
  const [, , pid, at] = AWAY.exec(away) ?? []
  return lives(Number(pid)) && Date.now() - parseInt(at, 36) < 24 * 3600e3
}

/** Back to where it stood, tried again for so long. Never over something that stands there now; done when somebody else has put it back. */
export function putBack(away, path, ms = 5000) {
  const until = Date.now() + ms
  for (;;) {
    const isFree = !lstatSync(path, { throwIfNoEntry: false })
    let why = 'something else stands there now'
    try {
      if (isFree) return renameSync(away, path)
    } catch (error) {
      why = error.message
    }
    if (!lstatSync(away, { throwIfNoEntry: false })) return
    if (!isFree || Date.now() >= until) throw Object.assign(new Error(`NOT BACK IN ITS PLACE: ${path} is now ${away}, and has to be moved back by hand (${why})`), { away })
    pause(100)
  }
}

/** What somebody who was stopped left aside in this folder comes back under its own name, where isOurs knows that name. */
export function putBackIn(folder, isOurs, say) {
  for (const name of readdirSync(folder)) {
    const short = AWAY.exec(name)?.[1]
    if (short === undefined || !isOurs(short) || isAtWork(name)) continue
    try {
      putBack(join(folder, name), join(folder, short), 0)
    } catch (error) {
      say(error.message)
    }
  }
}

/**
 * Takes it away whole or not at all: 'gone'; 'changed', when isStill does not know what lies there once it is aside; or
 * 'held', when the system does not let it be moved or emptied. isStill also gets the name it has then. note hears { root, away } before it is moved, isTaking too
 * before the first thing in it goes, and null when nothing is aside any more. last: names that go after all others.
 * Throws, with the name it has now as "away", when it could not be put back or only a part of it went (isHalf).
 */
export function takeWhole(path, isStill, { note = () => {}, last = [], isPatient = true } = {}) {
  const away = `${path}.gone-${process.pid}-${Date.now().toString(36)}`
  const move = () => renameSync(path, away)
  note({ root: path, away })
  try {
    if (isPatient) patiently(move)
    else move()
  } catch (error) {
    note(null)
    if (HELD.includes(error.code)) return 'held'
    throw error
  }
  let seen
  let stays = 'changed'
  try {
    seen = look(away)
    if (isStill(seen, away)) {
      stays = 'held'
      // A folder that lets nothing out is found before the first thing goes.
      for (const [name, { kind }] of seen) if (kind === 'folder') accessSync(join(away, name), constants.W_OK)
      stays = null
    }
  } catch {
    // nobody knows what is in it, or it cannot be emptied
  }
  if (stays) {
    putBack(away, path)
    note(null)
    return stays
  }
  note({ root: path, away, isTaking: true })
  try {
    take(away, new Map([...last.map((name) => [name, seen.get(name)]), ...seen]))
  } catch (error) {
    throw Object.assign(new Error(`${path} is gone, but a part of it is left in ${away} (${error.message})`), { away, isHalf: true })
  }
  note(null)
  return 'gone'
}

/** Takes it away when mayGo says so of what lies there. Whatever is in doubt stays: false. What is left of one that went by half comes back, for a later time. */
export function takeIf(path, mayGo, say = () => {}) {
  try {
    const seen = look(path)
    if (!mayGo(seen)) return false
    const mark = markOf(seen)
    return takeWhole(path, (now) => markOf(now) === mark) === 'gone'
  } catch (error) {
    try {
      if (error.isHalf) putBack(error.away, path)
      else if (error.away) say(error.message)
    } catch (worse) {
      say(worse.message)
    }
    return false
  }
}
