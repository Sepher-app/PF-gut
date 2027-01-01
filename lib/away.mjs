// Asking the other system (`far` in the settings): one way of cutting what is asked into calls, of calling it and of reading
// what it says, for gut night, gut far and a landing. An answer counts only when the call it came in has ended whole.
import { runNode } from './checks.mjs'
import { clean, namesOf } from './says.mjs'

const MINUTE = 60e3
/** A call is never broken off for somebody else, so it is short: as many files at most, and as long by the times that are known. */
const LOT = 20
const LOT_LONG = 3 * MINUTE

export const farOf = (project) => ({ name: 'the other system', most: LOT, minutes: 10, red: '', ...project.config.far })

/** What the lines say of these files: a Map of reds by file, and in which of them nothing ran. A line that cannot be read says nothing. */
function answersIn(text, files) {
  const answers = new Map()
  const none = new Set()
  for (const line of text.split('\n'))
    try {
      const { file, passed, failed } = JSON.parse(line)
      if (!files.includes(file) || !Number.isInteger(passed)) continue
      answers.set(file, failed.map(({ name, error = '' }) => ({ name: `${name}`, error: `${error}` })))
      if (passed === 0 && failed.length === 0) none.add(file)
      else none.delete(file)
    } catch {
      // words for people
    }
  return { answers, silent: [...none] }
}

/** An error outside every test belongs to no file. Vitest says how many it caught; a red end that names no red is one too. */
function errorOutside(lines, answers) {
  const caught = lines.findIndex((line) => /\bcaught \d+ unhandled error/.test(line))
  if (caught < 0 && [...answers.values()].some((failed) => failed.length > 0)) return []
  const after = lines.slice(Math.max(caught, 0))
  return [{ name: '(outside any test)', error: after.find((line) => /^\W*\w*Error\b/.test(line)) ?? after.at(-1) ?? '' }]
}

/**
 * One call: the first of these files, `size` at most. Gives { lot, why, isLate, isRed, answers, silent, outside, lines }.
 * lot: what was asked. why: null, or why not all of it has an answer. isRed: it ended whole, and something is red.
 * answers: a Map of reds by file, of the files whose answer counts. silent: those of them in which nothing ran. outside: the reds that belong to none of them.
 */
export async function callAway(project, files, { known, size = LOT, run, isNight = false }) {
  const far = farOf(project)
  let long = 0
  const lot = files.slice(0, Math.min(size, far.most, LOT)).filter((file, at) => (long += known[file]?.ms ?? 0) <= LOT_LONG || at === 0)
  const env = { AIR_EACH: '1', ...(!isNight && { AIR_NIGHT: '0' }) }
  const { code, isLate, out } = await runNode([...(run ?? far.run), ...lot], { cwd: project.root, env, late: far.minutes * MINUTE, grace: 5000 })
  const all = out.split('\n').map(clean).filter((line) => line.trim())
  const lines = all.filter((line) => !line.startsWith('{"file"'))
  const { answers, silent } = answersIn(out, lot)
  const broke = (why) => ({ lot, why, isLate, isRed: false, answers: new Map(), silent: [], outside: [], lines })
  if (isLate) return broke(`no answer within ${far.minutes} minutes`)
  // A program that is missing or breaks ends with 1 too.
  if (code !== 0 && !(code === 1 && out.includes(far.red))) return broke(lines.at(-1)?.trim().slice(0, 160) ?? `it ended with ${code}`)
  // Ended well without one line for a file: a program that does not know how. The night has always asked for them.
  if (code === 0 && !isNight && answers.size === 0 && lines.length === all.length) lot.forEach((file) => answers.set(file, []))
  const missing = lot.filter((file) => !answers.has(file))
  const outside = code === 1 ? errorOutside(lines, answers) : []
  const why = missing.length > 0 ? `no answer for ${namesOf(missing)}${outside.length > 0 ? `: ${outside[0].error}` : ''}` : null
  // A red end may be about the file that said nothing, or about all of them: then none of it counts.
  if (code === 1 && why) return { ...broke(why), isRed: true }
  return { lot, why, isLate, isRed: code === 1 || [...answers.values()].some((failed) => failed.length > 0), answers, silent, outside, lines }
}
