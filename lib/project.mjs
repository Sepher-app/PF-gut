// What a project is made of: the settings of gut.json over one version's files.
import { createRequire } from 'node:module'
import { posix, join } from 'node:path'

const DEFAULTS = {
  package: '.', // where Vitest and TypeScript run
  code: ['src'],
  promises: 'promises',
  tests: ['test'], // the ordinary tests a quick check may run
  hidden: [], // what builders, attackers and promise writers never get: the exam
  shown: [], // files inside the hidden folders that everybody may have after all
  whole: [], // tests that run the built product: gut cannot see inside, so every change of code reaches them
  types: 'tsconfig.json',
  vitest: null, // the project's settings file; or { promises, tests, exam }, each a file or the settings themselves
  checks: [], // { name, run: [node arguments], in, files, each, mend: [node arguments], when }; when: 'land' leaves it to gut land alone, for lists over all files: asked on what would land, and nothing of it is mended; mend puts right what the check finds: try and land start it like run, on the files this folder changed (all of them where the check has no `files`), take what it wrote and ask the check again. What a mend that fails wrote is thrown away
  after: [], // { name, run: [node arguments], in }: the project's rules over all its files, asked when a landing is through; a red one is said last and lands all the same
  fromDisk: [], // programs the promises start as they lie on the disk: a wrong version of them is put into the folder itself
  harmless: [], // files no promise needs: a change of them alone runs nothing
  seldom: [], // { promises: [...], code: [...] }: slow promises, run only when that code changes, or with --all
  parts: {}, // { keys: { code: [...], promises: 'keys', exam: [...] } }; short: true leaves out the steps SHORT names
  partless: null, // code that may lie in no part; [] for none. Unset: nobody asks. Set: a changed file of code in no part is red
  trains: false, // true: a landing asks its own part's promises and leaves all others to the night (gut night)
  night: false, // true: the first command after 01:00 has every promise asked beside it, on the other system (far) alone, once a day
  nightOn: 'away', // where gut night asks when somebody types it: 'away' is the other system alone, 'here' is this computer. The one that starts by itself never asks here
  beside: null, // the file whose history(seed) old and new both live through
  far: null, // another system: { name: 'Linux', run: [node program, arguments], parts: [...], most: files in one call, 20 at most, minutes: how long one call may take, red: words a real red always says }; it ends 0 green, 1 red, anything else: no answer. It finds AIR_EACH=1, says one line for each file as that ends, {"file", "passed", "failed": [{"name", "error"}]}, and ends when its input does. Without any such line a 0 counts for the whole call, but not for the night
  remote: null, // the name git has for GitHub in the clone ("origin"): gut land looks there first, refuses while the day branch there has landings this PC lacks, and pushes that branch when it has landed: forward only, never main. null: nothing is looked at or pushed
  main: 'main', // the branch gut never pushes, should the project call it something else. What GitHub itself calls its first branch, and master, is never pushed either
  leaves: [], // { name: <beginning>, hours, empty }: temporary folders the tests leave behind, taken once nothing in them has changed for so many hours (six at least). The name goes on with a random ending and nothing else. empty: true takes only an empty one, and is a must for a beginning the product gives too
  lanes: 4,
  slots: 2,
  knownPrograms: '',
  trailer: '',
}

/**
 * The rules for temporary folders, or an error that says what is wrong with them: whatever could mean more than it says is
 * refused. Asked again before every sweep, as a file of settings can be written by hand.
 */
export function goodLeaves(leaves) {
  const no = (why) => {
    throw new Error(`gut.json: "leaves": ${why}`)
  }
  if (!Array.isArray(leaves)) no('has to be a list of { name, hours, empty }')
  for (const rule of leaves) {
    const said = JSON.stringify(rule)
    if (rule === null || typeof rule !== 'object' || Array.isArray(rule)) no(`${said} is no { name, hours, empty }`)
    const odd = Object.keys(rule).find((key) => !['name', 'hours', 'empty'].includes(key))
    if (odd !== undefined) no(`nobody knows "${odd}" in ${said}`)
    if (typeof rule.name !== 'string' || !/^[\p{L}\d][\p{L}\d _+-]{5,}$/u.test(rule.name)) no(`the name in ${said} has to be a beginning of six letters or more, of letters, digits, spaces, - _ and +`)
    if (!Number.isFinite(rule.hours) || rule.hours < 6) no(`the hours in ${said} have to be a number, six or more`)
    if (rule.empty !== undefined && typeof rule.empty !== 'boolean') no(`empty in ${said} is true or false`)
  }
  return leaves
}

/** In how many places two words differ, letter by letter. */
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, n) => n)
  for (const [i, letter] of [...a].entries()) {
    const next = [i + 1]
    for (let n = 1; n <= b.length; n++) next.push(Math.min(row[n] + 1, next[n - 1] + 1, row[n - 1] + (letter === b[n - 1] ? 0 : 1)))
    row = next
  }
  return row.at(-1)
}

/** One line for each word of the settings that this gut does not know. They take nothing else down with them. */
export const sayUnknown = (config) =>
  Object.keys(config)
    .filter((word) => !Object.hasOwn(DEFAULTS, word))
    .map((word) => `this gut does not know "${word}" in the settings, so it does nothing; the nearest it knows is "${Object.keys(DEFAULTS).sort((a, b) => apart(word, a) - apart(word, b))[0]}"`)

export const isIn = (path, folder) => folder === '.' || path === folder || path.startsWith(folder + '/')

export function openProject(root, config, files) {
  const c = { ...DEFAULTS, ...config }
  goodLeaves(c.leaves)
  if (typeof c.night !== 'boolean') throw new Error('gut.json: "night" is true or false')
  if (!['away', 'here'].includes(c.nightOn)) throw new Error('gut.json: "nightOn" is "away" (the other system alone) or "here" (this computer)')
  const list = Object.keys(files)
  const isPromise = (path) => isIn(path, c.promises)
  const isTestFile = (path) => /\.test\.\w+$/.test(path)
  const partOf = (name) => {
    const part = c.parts[name]
    if (!part) throw new Error(`no part "${name}" in gut.json; there are: ${Object.keys(c.parts).join(', ') || 'none'}`)
    const promises = [part.promises ?? name].flat().map((p) => posix.join(c.promises, p))
    return { name, code: part.code ?? c.code, promises, exam: part.exam ?? [], short: part.short === true }
  }
  return {
    root,
    config: c,
    files,
    list,
    at: join(root, c.package),
    isPromise,
    isWhole: (path) => c.whole.some((x) => isIn(path, x)),
    isCode: (path) => c.code.some((x) => isIn(path, x)),
    /** Started from the disk: what gut changes in memory never reaches it. */
    isFromDisk: (path) => c.fromDisk.some((x) => isIn(path, x)),
    isHarmless: (path) => !isPromise(path) && c.harmless.some((x) => isIn(path, x)),
    /** Slow promises that a change of these files can do without. */
    canSkip: (test, changed) =>
      c.seldom.some((s) => s.promises.some((p) => isIn(test, p)) && !changed.some((f) => [...s.code, ...s.promises].some((x) => isIn(f, x)))),
    isSeldom: (test) => c.seldom.some((s) => s.promises.some((p) => isIn(test, p))),
    isTest: (path) => isTestFile(path) && (isPromise(path) || c.tests.some((t) => isIn(path, t))),
    part: partOf,
    partsWith: (names) =>
      Object.keys(c.parts).filter((name) => names.some((f) => [...(c.parts[name].code ?? []), ...partOf(name).promises].some((x) => isIn(f, x)))),
    promiseTests: (part) =>
      list.filter((p) => isTestFile(p) && isPromise(p) && (!part || partOf(part).promises.some((f) => isIn(p, f)))),
    ordinaryTests: () => list.filter((p) => isTestFile(p) && !isPromise(p) && c.tests.some((t) => isIn(p, t))),
    /** Every test file in the folders that places leave out, but for the promises. */
    oldTests: () => list.filter((p) => isTestFile(p) && !isPromise(p) && c.hidden.some((h) => isIn(p, h))),
    exam: (part) => {
      const wanted = part ? partOf(part).exam : Object.keys(c.parts).flatMap((n) => partOf(n).exam)
      const all = list.filter((p) => isTestFile(p) && !isPromise(p) && c.hidden.some((h) => isIn(p, h)))
      return wanted.length > 0 ? all.filter((p) => wanted.some((x) => isIn(p, x))) : part ? [] : all
    },
    /** Of these files, the code that lies in no part and may not. */
    homeless: (names) =>
      c.partless === null
        ? []
        : names.filter((f) => c.code.some((x) => isIn(f, x)) && ![...c.partless, ...Object.values(c.parts).flatMap((p) => p.code ?? c.code)].some((x) => isIn(f, x))),
    codeOf: (part) => list.filter((p) => (part ? partOf(part).code : c.code).some((x) => isIn(p, x))),
    settings: (kind) => (typeof c.vitest === 'string'
        ? c.vitest
        : (c.vitest?.[kind] ?? (kind === 'exam' ? c.vitest?.tests : null))) ?? null,
    typescript: () => createRequire(join(root, c.package, 'package.json'))('typescript'),
  }
}
