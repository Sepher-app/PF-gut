// Which test files run now, and when one has stood still for too long. Vitest's reporter tells when a file begins, goes
// on and ends. A test that spins sends nothing, so record.mjs writes beside that which case began last: { began, limit }.
import { createHash } from 'node:crypto'
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const LOOK = 500
/** Files that stand still mostly do so together: this many looks later the others are found too, and go at once. */
const TOGETHER = 6
/** A case gets its limit from Vitest first, and some time to say so. */
const MARGIN = 30_000
const LONG = 600_000
const set = (name) => (process.env[name] ? Number(process.env[name]) : null)
const LEAST = set('GUT_STOP_LEAST')
const QUIET = set('GUT_STOP_QUIET')

// The same name as in record.mjs, which can load nothing of gut's.
const noteOf = (folder, file) => join(folder, `${createHash('sha1').update(file).digest('hex')}.case`)

function readCase(folder, file) {
  try {
    return JSON.parse(readFileSync(noteOf(folder, file), 'utf8'))
  } catch {
    return null // not that far yet, or it is being written at this moment
  }
}

export function dropCase(folder, file) {
  try {
    rmSync(noteOf(folder, file), { force: true })
  } catch {
    // held for a moment: it only names a case
  }
}

const caseWords = (note) => (note?.began ? `the last case that began: ${note.began}` : 'no case had begun: it was still loading, or in a hook before the first')

/** The case each of these files is in, of those that have begun and not ended. */
export const sayCases = (folder, files) =>
  files.flatMap((file) => {
    const note = readCase(folder, file)
    return note ? [`${file}: ${caseWords(note)}`] : []
  }).join('\n')

function isOver({ used, quiet, isHook }, usual, limit) {
  // Nobody tells the limit of a hook: it gets the longest time there is.
  const patience = Math.max(limit + MARGIN, isHook ? LONG : 0)
  if (usual === undefined) return quiet >= (QUIET ?? Math.max(LONG, patience))
  // No case is cut off inside its own limit: then it is out of time, and is asked again.
  return used >= Math.max(LEAST ?? 60_000, 5 * usual) && (LEAST !== null || quiet >= patience)
}

/**
 * Calls onStuck([{ file, name, error }]) once, when files have had their time. `known`: the usual milliseconds by file;
 * `longest`: what the settings let one test take. Counted in looks: while the computer sleeps no file uses time.
 */
export function watchFiles(folder, { known, longest, onStuck }) {
  const open = new Map()
  let last = Date.now()
  let looks = 0
  const timer = setInterval(() => {
    const spent = Math.min(Date.now() - last, 4 * LOOK)
    last = Date.now()
    const stuck = []
    for (const [file, one] of open) {
      one.used += spent
      one.quiet += spent
      const note = readCase(folder, file)
      if (!isOver(one, known[file], Math.max(longest, note?.limit ?? 0))) continue
      const why = known[file] === undefined ? 'without a case that ended' : `and it usually takes ${(known[file] / 1000).toFixed(1)} s`
      stuck.push({ file, name: '(stopped)', isStopped: true, used: Math.round(one.used), error: `stopped after ${Math.round(one.used / 1000)} s, ${why}; ${caseWords(note)}` })
    }
    looks = stuck.length > 0 ? looks + 1 : 0
    if (looks < TOGETHER) return
    clearInterval(timer)
    onStuck(stuck)
  }, LOOK)
  return {
    begin: (file) => open.set(file, { used: 0, quiet: 0, isHook: false }),
    hear(file, isHook = false) {
      if (open.has(file)) Object.assign(open.get(file), { quiet: 0, isHook })
    },
    end(file) {
      open.delete(file)
      dropCase(folder, file)
    },
    close: () => clearInterval(timer),
  }
}

/** An answer in which these files have their share from another one: whole files, never a part of one. */
export function withAnswer(first, files, again) {
  // That a process died is over only when every file it may have run has answered to its end.
  const isOver = files.every((file) => again.seen.some((one) => one.file === file && one.isEnded))
  const stays = (one) => !files.includes(one.file) && !(isOver && one.isLost)
  const seen = [...first.seen.filter(stays), ...again.seen]
  return {
    ...first,
    ...again,
    passed: seen.reduce((sum, one) => sum + one.passed, 0),
    failed: [...first.failed.filter(stays), ...again.failed],
    seen,
    uses: first.uses + again.uses,
    isCut: first.isCut || again.isCut,
  }
}
