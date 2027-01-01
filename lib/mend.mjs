// What a check can put right by itself. Its `mend` runs in the copy a landing uses, never in the folder, and only the
// bytes of the files it was given come out of there: what else it wrote, and what a failed one wrote, goes with the copy.
import { chmodSync, lstatSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ownChecks } from './checks.mjs'

/** The bytes of an ordinary file, or null: what a link points to belongs to somebody else. */
const bytesOf = (file) => {
  try {
    return lstatSync(file).isFile() ? readFileSync(file) : null
  } catch {
    return null
  }
}

/**
 * Gives a file other bytes, unless it is no longer as `seen`: written beside it, then looked at again and put in its
 * place in one step. False when it was left alone.
 */
export function replaceSeen(file, seen, bytes, { beside }) {
  try {
    writeFileSync(beside, bytes)
    for (let n = 0; n < 50; n++) {
      if (!seen || !bytesOf(file)?.equals(seen)) return false
      try {
        chmodSync(beside, statSync(file).mode)
        renameSync(beside, file)
        return true
      } catch (error) {
        // Windows refuses for a moment while somebody reads it; one that was deleted is looked at again.
        if (!['EPERM', 'EBUSY', 'EACCES', 'ENOENT'].includes(error.code)) throw error
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
      }
    }
    return false
  } finally {
    rmSync(beside, { force: true })
  }
}

/** Into the folder itself, but for what somebody edited or deleted there meanwhile: gives those. */
function takeOver(place, tree, made) {
  // Read before git looks: an edit after that shows in the bytes, one before it in what git sees.
  const seen = made.map(([f]) => bytesOf(join(place.root, f)))
  const [was, now] = [tree, place.snapshot()].map((one) => place.store.files(one))
  const beside = join(place.root, '.gut', `mended-${process.pid}`)
  return made.filter(([f, bytes], n) => now[f] !== was[f] || !replaceSeen(join(place.root, f), seen[n], bytes, { beside })).map(([f]) => f)
}

/**
 * Asks every check that has a `mend`, and mends once where it is red. copyAt(tree): the copy, with exactly these files
 * in it, or null where none can be had. isOwn(file): what was only handed to this folder stays as it is. Gives the files as they are then, and the answers that are true for them.
 */
export async function mendChecks(place, project, { tree, names, env, copyAt, say, isOwn }) {
  const answers = new Map()
  for (const { id, name, go, given, mend } of ownChecks(project, names, env).filter((one) => one.mend)) {
    const answer = await go()
    answers.set(id, answer)
    let copy = answer.ok ? null : copyAt(tree)
    if (!copy) continue
    const read = () => given.map((f) => bytesOf(join(copy.root, f)))
    const before = read()
    const broke = await mend(copy.root, copy.gitEnv)
    const after = read()
    const made = given.map((f, n) => [f, after[n]]).filter(([f, bytes], n) => before[n] && bytes && !bytes.equals(before[n]) && isOwn(f))
    copy = copyAt(tree)
    if (broke !== undefined) say(`    ${name}: what should put it right failed, so nothing of it is taken. ${broke.trim().split('\n').at(-1)}`)
    if (broke !== undefined || made.length === 0) continue
    for (const [f, bytes] of made) writeFileSync(join(copy.root, f), bytes)
    const edited = takeOver(place, tree, made)
    say(`    ${name}: put right in ${made.map(([f]) => f).join(', ')}${edited.length > 0 ? `; edited here meanwhile, so left as they are: ${edited.join(', ')}` : ''}`)
    tree = copy.snapshot()
    answers.clear()
  }
  return { tree, answers }
}
