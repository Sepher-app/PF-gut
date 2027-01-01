import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { markFunctions, plantFaults } from './faults.mjs'
import { withAnswer } from './cases.mjs'
import { samePath } from './path.mjs'
import { killTree, lower, newSeed, openRunner, readUses, startLoad } from './run.mjs'
import { during, noteRan, nothingRan, slowedWords } from './says.mjs'
import { howFull, watchFull, withSlot } from './slots.mjs'

/**
 * Runs a node program and gives its exit code and everything it printed; isLate when it was ended after `late` ms. grace: for
 * so long its input is ended first, so that it can clear up what it made. Its PATH is the one the promises get.
 */
export function runNode(args, { cwd, env, hear = () => {}, late = 0, grace = 0 }) {
  return new Promise((done) => {
    const child = spawn(process.execPath, args, { cwd, env: { ...samePath({ platform: process.platform, env: process.env, exists: existsSync }), NO_COLOR: '1', ...env }, windowsHide: true, detached: late > 0 && process.platform !== 'win32' })
    if (child.pid) lower(child.pid)
    let isLate = false
    const kill = () => {
      if (child.pid) killTree(child.pid)
      done({ code: null, isLate, out: `${out}\nno answer within ${Math.round(late / 6000) / 10} minutes` })
    }
    let timer = late > 0 && setTimeout(() => {
      isLate = true
      if (grace === 0) return kill()
      child.stdin.on('error', () => {}).end()
      timer = setTimeout(kill, grace)
    }, late)
    let out = ''
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (data) => {
        out += data
        hear(data)
      })
    if (late > 0) {
      const stop = () => child.pid && killTree(child.pid)
      process.once('exit', stop)
      child.on('exit', (code) => {
        process.removeListener('exit', stop)
        clearTimeout(timer)
        // What it left behind may hold its output open for ever: its own end is the answer.
        setTimeout(() => done({ code, isLate, out }), 2000)
      })
    }
    child.on('error', (error) => done({ code: 1, out: String(error) }))
    child.on('close', (code) => done({ code: code ?? 1, isLate, out }))
  })
}

const LINES = 14
const trim = (text, lines = LINES, wide = 260) => {
  const all = text.split('\n').filter((l) => l.trim() !== '' && !/^\s+at /.test(l))
  const cut = all.slice(0, lines).map((l) => (l.length > wide ? l.slice(0, wide) + '…' : l))
  return cut.join('\n') + (all.length > lines ? `\n… ${all.length - lines} lines more` : '')
}
/** What is red, as short as an agent needs it: long answers are paid for again on every later turn. */
export function sayFailed(failed, most = 4) {
  const shown = failed.slice(0, most).map((f) => `✗ ${f.name}\n  ${f.file}\n${trim(f.error).replace(/^/gm, '    ')}`)
  const rest = failed.slice(most).map((f) => `✗ ${f.name.length > 110 ? f.name.slice(0, 110) + '…' : f.name}  (${f.file})`)
  return [...shown, ...rest.slice(0, 20), ...(rest.length > 20 ? [`… and ${rest.length - 20} more`] : [])].join('\n')
}

/** Whether every promise that the file held at first, and every one it holds now, ran at the second asking. */
function isWhole(first, again) {
  // Two promises may have one name: each needs an answer of its own.
  const ran = again.names.map(({ name }) => name)
  return again.asked.length === ran.length && first.asked.every((name) => ran.includes(name) && ran.splice(ran.indexOf(name), 1))
}

/**
 * A full computer can make a promise late, and that says nothing of the code: a file that loaded and has nothing but
 * Vitest's own limit against it is asked once more, alone. That answer takes the place of the first, all of it or nothing.
 */
async function askLateAgain(got, ask, isExpected) {
  const slow = []
  // An error outside every test may belong to any file. And where everything hangs, nobody waits for it twice.
  if (got.isHanging || got.failed.some((f) => !f.file)) return { ...got, slow }
  for (const [file, reds] of Map.groupBy(got.failed, (f) => f.file)) {
    const first = got.seen.find((one) => one.file === file)
    if (!first?.asked.length || !reds.every((f) => f.isLate && !isExpected(f))) continue
    const again = await ask([file])
    if (again.failed.length === 0 && again.seen.length === 1 && isWhole(first, again.seen[0])) slow.push(...reds.map((f) => `slow: ${f.name} (${file}) ran out of time at first and was green alone`))
    // Nothing red that counts, and yet not all of it was green: then the first answer stands.
    else if (again.failed.every(isExpected)) again.failed = reds.map((f) => ({ ...f, isLeftOut: true }))
    got = withAnswer(got, [file], { ...again, failed: again.failed.map((f) => ({ ...f, isTwice: true })) })
    if (got.hung) break
  }
  return { ...got, slow }
}

/** The usual milliseconds of each file that has any: how long it may take hangs on them. */
const usualOf = (files, known) => Object.fromEntries(files.flatMap((f) => (known[f]?.ms === undefined ? [] : [[f, known[f].ms]])))

export const TIMES = 3
/** The same files so many times beside a full computer: whatever was red once is red, and none is asked away. */
async function askBusy(files, ask) {
  const end = startLoad()
  const answers = []
  try {
    while (answers.length < TIMES && !answers.at(-1)?.hung) answers.push(await ask(files))
  } finally {
    end()
  }
  const reds = new Map()
  for (const [n, { failed }] of answers.entries())
    for (const f of failed) if (!reds.has(waitKey(f))) reds.set(waitKey(f), { ...f, error: `at asking ${n + 1} of ${TIMES}: ${f.error}` })
  return { ...answers.at(-1), failed: [...reds.values()], uses: answers.map((one) => one.uses).join(''), passed: Math.min(...answers.map((one) => one.passed)), slow: [] }
}

/** The words of a red that only ran out of time: Vitest's own advice, a longer limit, is left out. */
const sayLate = (f, full) => ({ ...f, error: `out of time${f.isLeftOut ? ', and not all of the file was green when it was asked alone' : f.isTwice ? ', also when it was asked alone' : ''}: ${f.error.split('\n')[0]}\n${full}` })

/** Runs expected to take no longer than this have places of their own. */
const SHORT = 60_000

/**
 * Runs test files once in the computer's queue. Promises run in a new order every time.
 * waiting: promises known to be red until their part is built; they are told and do not count as red.
 * busy: asked three times beside a full computer, in place of once.
 * canWait: every other run of the computer goes before it.
 * among: { before, all }, when these are some of more files that are asked one list after the other.
 * hear: gets the answer of each file as it ends, as a run of that file alone.
 */
export async function runTests(project, kind, files, { seed, old, say, bail = 0, waiting = {}, inLine, known = {}, names, late, quick = false, train = false, canWait = false, busy = false, among = { before: 0, all: files.length }, hear } = {}) {
  const word = kind === 'promises' ? 'promises' : 'tests'
  if (files.length === 0) return { ok: true, text: `no ${word} reach the change`, uses: {}, failed: [], waited: [], passed: 0, seen: [], silent: [] }
  // The first few reds would be the waiting ones, and hide a real one behind them.
  if (files.some((f) => Object.values(waiting).some((one) => one.file === f))) bail = 0
  const shuffle = kind === 'promises' ? (seed ?? newSeed()) : 0
  const long = ((busy ? TIMES : 1) * files.reduce((sum, f) => sum + (known[f]?.ms ?? 4000) + 1500, 0)) / project.config.lanes
  const usual = usualOf(files, known)
  return withSlot(project.config.slots, async () => {
    let runner = null
    const computer = watchFull()
    /** When each file answered. */
    const answered = new Map()
    const heard = (file, answer) => {
      hear?.({ ...answer, uses: readUses(answer.uses) })
      answered.set(file, performance.now())
    }
    const howFar = () => `${among.before + answered.size} of ${among.all} ${kind === 'tests' ? 'test files' : 'files'} have answered`
    /** A file that stands still ends its runner: those that had not answered are asked in a new one, without it. */
    const ask = async (list) => {
      for (const file of list) answered.delete(file)
      if (!runner || runner.gone) runner = await openRunner(project, kind, { shuffle, old, cache: !old, onEnd: heard })
      const got = await runner.job({ files: list, bail, known: usual, ...(names && { names }) }, { late })
      for (const { file, isStopped } of got.failed) if (isStopped) answered.set(file, performance.now())
      if (got.left) await runner.close()
      return got.left?.length > 0 && !got.isCut ? withAnswer(got, got.left, await ask(got.left)) : got
    }
    try {
      const waits = (f) => waitKey(f) in waiting
      const got = await during(howFar, async () => (busy ? askBusy(files, ask) : askLateAgain(await ask(files), ask, waits)))
      const missing = files.filter((f) => !got.seen.some((s) => s.file === f && s.ran > 0))
      const slow = [...got.slow, ...got.seen.flatMap((s) => s.slow.map((one) => `slow: ${one.name} (${s.file}) took ${(one.ms / 1000).toFixed(1)} s`))]
      for (const line of slow) say?.(`    ${line}`)
      const full = howFull()
      const failed = got.failed.filter((f) => !waits(f)).map((f) => (f.isLate ? sayLate(f, full) : f))
      const waited = got.failed.filter(waits)
      // No answer and no red: the project leaves all in it out here. Not told of a run that was ended before its time.
      const silent = got.isCut || got.hung ? [] : missing.filter((f) => !got.failed.some((one) => !one.file || one.file === f))
      // But a run of nothing else that Vitest did not bring to its end, or that was asked for by name, did not happen.
      const isLeftOut = !names && missing.every((f) => got.seen.some((s) => s.file === f && s.isWhole))
      if (got.failed.length === 0 && got.passed === 0 && !isLeftOut) failed.push({ file: missing.join(', '), name: '(nothing ran)', error: '' })
      // gut quick names them with all else that it left out.
      if (!quick) for (const line of nothingRan(silent)) say?.(`    ${line}`)
      const ok = failed.length === 0
      const lost = got.again ? `, ${got.again.length} asked twice, as their process died before it ran anything` : ''
      const hanging = got.isHanging ? '\ntwenty promises ran out of time, so the run was ended there and none of them was asked again: does the change make everything hang?' : ''
      const told = ok ? '' : sayFailed(failed) + hanging
      const text = ok
        ? `${got.passed} ${word} in ${files.length - silent.length} files${busy ? `, each of ${TIMES} times beside a full computer` : ''}${lost}${sayWaited(waited)}`
        : `${failed.length} of ${got.passed + failed.length} red${got.isCut ? ', stopped there' : ''}${shuffle ? `, order ${shuffle}` : ''}\n${told}${failed.some((f) => f.isLate) && !told.includes(full) ? `\n${full}` : ''}`
      const uses = readUses(got.uses)
      const took = [...got.seen.filter((s) => s.ran > 0), ...got.failed.filter((f) => f.isStopped).map(({ file, used }) => ({ file, ms: used }))]
      noteRan(took, uses)
      // Beside a load of gut's own it is full, and that says nothing.
      const slowed = busy ? null : slowedWords(took, known, (file, ms) => answered.has(file) && computer.wasFull(answered.get(file) - ms, answered.get(file)))
      if (slowed) say?.(`    ${slowed}`)
      for (const { file, ms, isWhole } of got.seen) if (uses[file] && isWhole) uses[file].ms = ms
      return { ok, text, uses, failed, waited, passed: got.passed, seen: got.seen, silent, hung: got.hung === true, stopped: got.isCut && (got.isHanging ? 'twentieth promise out of time' : 'fifth red') }
    } finally {
      computer.end()
      await runner?.close()
    }
  }, { say, long, train, canWait, small: !canWait && (quick || long <= SHORT), ...(inLine && { since: inLine }) })
}

export const sayWaited = (waited) => (waited.length > 0 ? `, ${waited.length} red as expected: their part is not built yet (a builder's own never count here)` : '')

/** What is told of the promises that `wrongs` and `faults` leave out. */
export const sayLeftOut = (waited) => `${waited.length} red on purpose until ${waited.length === 1 ? 'its' : 'their'} part is built, so nobody asked ${waited.length === 1 ? 'it' : 'them'}: ${waited.map(({ name }) => name).slice(0, 5).join(', ')}${waited.length > 5 ? ' …' : ''}`

/** A test by its file and name: how a promise that waits for its part is known. */
export const waitKey = ({ file, name }) => `${file}|${name}`

export async function checkTypes(project) {
  if (!project.config.types) return { ok: true, text: 'none asked for' }
  const info = join(project.root, '.gut', 'types.tsbuildinfo')
  const tsc = join(project.at, 'node_modules', 'typescript', 'bin', 'tsc')
  const args = [tsc, '--noEmit', '--incremental', '--tsBuildInfoFile', info, '-p', project.config.types]
  const { code, out } = await runNode(args, { cwd: project.at })
  return { ok: code === 0, text: code === 0 ? 'fit' : trim(out, 25) }
}

// Windows takes no command line over 32,767 letters.
const AT_ONCE = 200

/** One program over files, some at a time. Gives what the bad ones printed. most: milliseconds for all; it ends at the first bad one. */
async function inLots(program, paths, { each, cwd, env, most }) {
  const until = Date.now() + most
  const size = each ? 1 : AT_ONCE
  // Without files it is asked once, and given none.
  const lots = paths.length > 0 ? Array.from({ length: Math.ceil(paths.length / size) }, (_, n) => paths.slice(n * size, (n + 1) * size)) : [[]]
  const bad = []
  while (lots.length > 0 && !(most && bad.length > 0)) {
    const late = most && Math.max(1, until - Date.now())
    const four = lots.splice(0, 4).map((lot) => runNode([...program, ...lot], { cwd, env, late }))
    for (const { code, out } of await Promise.all(four)) if (code !== 0) bad.push(out)
  }
  return bad
}

/** A mend that has not ended by then is stopped, and has failed. */
const MEND_MOST = Number(process.env.GUT_MEND_MOST ?? 120_000)

/**
 * The project's own checks: { name, run: [node arguments], in, files: which changed files it is given, each: one at a time }.
 * forLanding: those with `when: 'land'` and no others; without it all the others.
 * Gives { id, name, go }; two of them may have one name, never one id. Where the settings give a mend also { given, mend }:
 * mend(root, env) puts right what the check finds in those files, in that folder, and gives the words of a failure.
 */
export function ownChecks(project, changed, env = {}, forLanding = false) {
  const homeless = project.homeless(changed).filter((f) => existsSync(join(project.root, f)))
  const parts = {
    name: 'parts',
    go: async () =>
      homeless.length === 0
        ? { ok: true, text: 'every changed file has one' }
        : { ok: false, text: `in no part, so no promise is asked when they change: ${homeless.join(', ')}\nthe lead gives each its part: gut part ${homeless[0]} <part>` },
  }
  const there = changed.filter((f) => existsSync(join(project.root, f)))
  return (project.config.partless === null || forLanding ? [] : [parts]).concat(project.config.checks.flatMap(({ name, run, in: folder = '.', files, each, mend, when }, id) => {
    if ((when === 'land') !== forLanding) return []
    const wanted = files ? there.filter((f) => new RegExp(files).test(f)) : []
    if (files && wanted.length === 0) return []
    const go = async () => {
      const bad = await inLots(run, wanted.map((f) => join(project.root, f)), { each, cwd: join(project.root, folder), env })
      return { ok: bad.length === 0, text: bad.length === 0 ? (files ? `${wanted.length} files` : 'fine') : trim(bad.join('\n'), 25) }
    }
    // No links: a mend would write through them.
    const given = (files ? wanted : there).filter((f) => project.files[f])
    if (!mend || given.length === 0) return [{ id, name, go }]
    return [{ id, name, go, given, mend: async (root, env) => (await inLots(mend, given.map((f) => join(root, f)), { each, cwd: join(root, folder), env, most: MEND_MOST }))[0] }]
  }))
}

const RULE_LATE = 300_000

/** The project's rules over all its files, side by side, in the folder that landed. */
export const rulesAfter = (project, root, env) =>
  project.config.after.map(({ name, run, in: folder = '.' }) => ({
    name,
    go: async () => {
      const { code, out } = await runNode(run, { cwd: join(root, folder), env, late: RULE_LATE })
      return { ok: code === 0, text: code === 0 ? 'fine' : trim(out, 25) }
    },
  }))

/**
 * The first promise that notices the change, or null. A full computer can turn a promise red by itself, so one red
 * is not enough: the right code must be green in the same file straight after, and the change red a second time.
 * `waited`: promises that are red on the right code too, on purpose. They are not asked.
 */
async function notice(open, project, wanted, swap, usual, waited) {
  for (const { file, names } of wanted) {
    const asleep = waited.filter((one) => one.file === file).map(({ name }) => name)
    if (asleep.includes('(the file itself)')) continue
    const late = Math.max(15_000, 8 * (usual[file] ?? 0) + 10_000)
    // Left out by their names, as the first red ends the run. Older versions of Vitest join the groups with a space.
    const pattern = names ?? (asleep.length > 0 ? `^(?!(?:${asleep.map(exact).join('|').replaceAll(' > ', '(?: > | )')})$)` : null)
    const ask = async (given, times = 1) => (await open()).job({ files: [file], names: pattern, swap: given }, { late: late * times })
    const got = await ask(swap)
    // Vitest counts a file whose every test was left out as no answer at all; it noticed nothing.
    if (got.failed.length === 0) {
      if (names && !got.seen.some((x) => x.ran > 0)) throw new Error(`no test of ${file} answers to its own name: ${names.slice(0, 200)}`)
      continue
    }
    // The right code gets two chances: a red by a full computer there would say "got through" of what was noticed.
    if ((await ask({}, 3)).failed.length > 0 && (await ask({}, 6)).failed.length > 0) continue
    if ((await ask(swap, 2)).failed.length > 0) return { file, name: got.failed[0].name }
  }
  return null
}

/** Works through jobs, each a set of changed files somebody has to notice. */
export async function askAll(project, kind, jobs, { usual, waited, alone = false, inTurn = false, say, onDone }) {
  const { lanes, slots } = project.config
  const left = [...jobs]
  const lane = async () => {
    let runner = null
    const open = async () =>
      !runner || runner.gone ? (runner = await openRunner(project, kind, { lanes: 1, bail: 1, freeze: true })) : runner
    try {
      while (left.length > 0) {
        const step = async () => {
          // A few at a time, then the queue is asked again, so that nobody waits long behind this.
          // `inTurn` (wrong versions): behind every landing and try, in line with loose runs, on two places at most.
          const until = Date.now() + (inTurn ? 60_000 : 15_000)
          while (left.length > 0 && (alone || Date.now() < until)) {
            const job = left.shift()
            let by = null
            if (job.wanted.length > 0) by = await notice(open, project, job.wanted, job.swap, usual, waited)
            onDone(job, by)
          }
        }
        if (alone) await step()
        else await withSlot(slots, step, { say, isEndless: true, ...(inTurn ? { first: false, loose: process.env.GUT_FIRST !== '1' } : { canWait: true }) })
      }
    } finally {
      await runner?.close()
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs.length, alone ? lanes : inTurn ? Math.min(slots, 2) : slots) }, lane))
}

const exact = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Plants faults in the code files, one at a time, in memory: the files never change. Each fault is shown
 * only to the promises that run its function, the quickest first. waiting: promises that may be red on the right code.
 * known: how long each file usually takes.
 */
export async function runFaults(project, kind, codeFiles, testFiles, { only, some, alone, say, onEach, waiting, known = {} }) {
  const ts = project.typescript()
  const read = (file) => readFileSync(join(project.root, file), 'utf8').replaceAll('\r\n', '\n')
  const all = codeFiles
    .filter((f) => !f.endsWith('.d.ts'))
    .flatMap((file) => plantFaults(ts, read(file)).map((fault) => ({ file, ...fault })))
    .map((fault, i) => ({ n: i + 1, ...fault }))
  const wanted = all.filter(only ?? (() => true))
  // A sample is drawn by the words of each fault: the same one every time, and a bigger one holds the smaller.
  const lot = (x) => createHash('sha1').update(`${x.file}|${x.line}|${x.was}|${x.now}|${x.n}`).digest('hex')
  const chosen = some ? wanted.map((x) => [lot(x), x]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, some).map(([, x]) => x) : wanted
  if (chosen.length < all.length) say?.(`${chosen.length} of the ${all.length} faults that can be planted`)
  if (chosen.length === 0) return []
  if (testFiles.length === 0) throw new Error(`no ${kind} to notice anything`)

  const marked = Object.fromEntries([...new Set(chosen.map((f) => f.file))].map((f) => [f, markFunctions(ts, read(f), f)]))
  const { clean, uses } = await withSlot(project.config.slots, async () => {
    const runner = await openRunner(project, kind, { freeze: true })
    try {
      const clean = await runner.job({ files: testFiles, swap: marked, known: usualOf(testFiles, known) })
      return { clean, uses: readUses(clean.uses) }
    } finally {
      await runner.close()
    }
  }, { say })
  const [waited, red] = [true, false].map((isExpected) => clean.failed.filter((f) => waitKey(f) in waiting === isExpected))
  if (red.length > 0)
    throw new Error(`the ${kind} are red with no fault planted:\n${sayFailed(red)}`)
  if (waited.length > 0) say?.(sayLeftOut(waited))

  const spaced = (name) => name.replaceAll(' > ', ' ')
  const isAsleep = (file, name) => waited.some((one) => one.file === file && spaced(one.name) === spaced(name))
  const usual = Object.fromEntries(clean.seen.map((s) => [s.file, s.ms]))
  const wantedFor = (fault) => {
    const mark = `${fault.file}#${fault.inside}`
    return testFiles
      .flatMap((file) => {
        const use = uses[file]
        if (!use || project.isWhole(file)) return [{ file, names: null, cost: usual[file] ?? 0 }]
        if (!use.loaded.includes(fault.file) && use.starts.length === 0) return []
        if (fault.inside < 0 || use.starts.length > 0 || use.always?.includes(mark))
          return [{ file, names: null, cost: usual[file] ?? 0 }]
        const names = Object.keys(use.hits ?? {}).filter((name) => use.hits[name].includes(mark) && !isAsleep(file, name))
        if (names.length === 0) return []
        const share = names.length / Object.keys(use.hits).length
        return [{ file, names: `^(${names.map(exact).join('|')})$`, cost: (usual[file] ?? 0) * share }]
      })
      .sort((a, b) => a.cost - b.cost)
  }
  const results = []
  const began = Date.now()
  let spoke = began
  const jobs = chosen.map((fault) => ({ fault, swap: { [fault.file]: fault.text }, wanted: wantedFor(fault) }))
  await askAll(project, kind, jobs, {
    say,
    usual,
    waited,
    alone,
    onDone({ fault, wanted }, by) {
      const { text: _text, ...rest } = fault
      results.push({ ...rest, noticed: by !== null, by: by?.name ?? null, reached: wanted.length > 0 })
      onEach?.(results)
      if (say && results.length >= 20 && Date.now() - spoke > 30_000) {
        spoke = Date.now()
        const minutes = ((spoke - began) / 60_000 / results.length) * (jobs.length - results.length)
        say(`${results.length} of ${jobs.length} faults, ${results.filter((r) => !r.noticed).length} not noticed so far, about ${minutes.toFixed(1)} minutes left`)
      }
    },
  })
  return results.sort((a, b) => a.n - b.n)
}
