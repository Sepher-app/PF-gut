// A child process that keeps one Vitest open and runs jobs one after another. Talks over IPC.
import { closeSync, existsSync, openSync, readFileSync, readSync, rmSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dropCase, watchFiles, withAnswer } from './cases.mjs'

const { root, at, freeze, isHeard } = JSON.parse(process.env.GUT_RUN)
const usesFile = process.env.GUT_USES
const notes = dirname(usesFile)
const SLOW = Number(process.env.GUT_SLOW ?? 30_000)
const slashes = (path) => path.replaceAll('\\', '/')
const { createVitest } = await import(
  pathToFileURL(createRequire(join(at, 'package.json')).resolve('vitest/node')).href
)
globalThis.__gutSwap = new Map()
/** So many promises or hooks out of time end a run that has a limit for reds: then the change makes everything hang. */
const LATE_MOST = 20
/** What the job that runs now does with what Vitest tells: { files, onRed, ended, isCut }. */
let now = null
let isStuck = false
/** The file of a module, or of a test or a group in it. */
const fileOf = (one) => slashes(relative(root, (one.module ?? one).moduleId))
const reporter = {
  onTestModuleQueued: (module) => now?.files?.begin(fileOf(module)),
  onTestCaseReady: (test) => now?.files?.hear(fileOf(test)),
  onTestCaseResult(test) {
    now?.files?.hear(fileOf(test))
    if (test.result().state === 'failed') now?.onRed(test.result().errors)
  },
  onTestSuiteResult: (suite) => hearHooks(suite),
  onHookStart: ({ entity }) => now?.files?.hear(fileOf(entity), true),
  onHookEnd: ({ entity }) => now?.files?.hear(fileOf(entity)),
  onTestModuleEnd(module) {
    hearHooks(module)
    now?.files?.end(fileOf(module))
    now?.ended.push(module)
    if (!now || !isHeard) return
    const { one, failed } = answerOf(module, true, now.isCut)
    process.send({ ended: one.file, answer: { seen: [one], failed: [...failed, ...outside()], uses: newUses(one.file) } })
  },
}
/** What a group or a file has against it besides its promises: only out of time counts towards the end of a run. */
function hearHooks(one) {
  if (isAllLate(one.errors())) now?.onRed(one.errors())
}
process.chdir(at)
const vitest = await createVitest('test', {
  root: at,
  config: fileURLToPath(new URL('./vitest.config.mjs', import.meta.url)),
  watch: false,
  reporters: [reporter],
  passWithNoTests: true,
  ...(freeze && { update: false }),
})
if (freeze) for (const p of vitest.projects) p.config.snapshotOptions.updateSnapshot = 'none'

const told = (error) =>
  [error?.stack && !error.message ? error.stack : (error?.message ?? error), ...(error?.cause ? [told(error.cause)] : [])]
    .map(String)
    .join('\n')
    // eslint-disable-next-line no-control-regex
    .replace(/\u001b\[[0-9;]*m/g, '')

/** A process Vitest could not start, or that died on its own: it says nothing of the files it was to run. */
const isLost = (error) => /^\[vitest-pool\]: (?:Worker|Failed to start|Timeout starting) /.test(error?.message ?? '')

/** Vitest's own limit for a test or a hook. A product that says it gave up waiting is wrong, not late. */
const isLate = (error) =>
  /^(?:Test|Hook) timed out in [\d.]+ms[^\n]*\.\nIf this is a long-running (?:test|hook), pass a timeout value /.test(error?.message ?? '') ||
  /^The \w+ phase of "\w+" hook timed out after [\d.]+ms\.$/.test(error?.message ?? '')

const isAllLate = (errors) => errors.length > 0 && errors.every(isLate)

const outside = (errors = vitest.state.getUnhandledErrors()) => errors.map((error) => ({ file: '', name: '(outside any test)', error: told(error), isLost: isLost(error) }))

/** The line of this file in the list of what each touched. The list gets long, so only what came since the last time is read. */
let heard = { size: 0, text: '' }
function newUses(file) {
  const size = statSync(usesFile, { throwIfNoEntry: false })?.size ?? 0
  const more = Buffer.alloc(size - heard.size)
  if (size > heard.size) {
    const from = openSync(usesFile, 'r')
    readSync(from, more, 0, more.length, heard.size)
    closeSync(from)
  }
  const lines = (heard.text + more.toString('utf8')).split('\n')
  const isIts = (line) => line.startsWith(`{"test":${JSON.stringify(file)},`)
  // Of files that end side by side one may be written before it is asked for.
  heard = { size, text: lines.filter((line) => !isIts(line)).join('\n') }
  return lines.find(isIts) ?? ''
}

/** What one file answered: `one` tells of all its tests, `failed` of each red. */
function answerOf(module, isEnded, isCut) {
  const file = fileOf(module)
  const failed = []
  const one = { file, isEnded, ran: 0, left: 0, passed: 0, asked: [], names: [], slow: [], ms: Math.round(module.diagnostic().duration) }
  for (const error of module.errors()) failed.push({ file, name: '(the file itself)', error: told(error), isLate: isLate(error) })
  for (const suite of module.children.allSuites())
    for (const error of suite.errors()) failed.push({ file, name: suite.fullName, error: told(error), isLate: isLate(error) })
  for (const test of module.children.allTests()) {
    const { state, errors } = test.result()
    const name = test.fullName
    const ms = Math.round(test.diagnostic()?.duration ?? 0)
    // What the project leaves out itself is not asked.
    if (!['skip', 'todo'].includes(test.options.mode)) one.asked.push(name)
    if (state === 'passed') one.passed++
    if (state === 'passed' && ms > SLOW) one.slow.push({ name, ms })
    if (state === 'passed' || state === 'failed') one.names.push({ name, own: test.name })
    if (state === 'passed' || state === 'failed') one.ran++
    else one.left++
    if (state !== 'failed') continue
    // What is wrong is told before what was only late.
    const error = errors.find((e) => !isLate(e)) ?? errors[0]
    failed.push({ file, name, error: told(error), diff: told(error?.diff ?? ''), isLate: isAllLate(errors) })
  }
  // Skipped while it ran is an answer too, unless the run was ended or something broke before its turn came.
  one.isWhole = isEnded && ((one.ran > 0 && one.names.length === one.asked.length) || (!isCut && [module, ...module.children.allSuites()].every((part) => part.errors().length === 0)))
  return { one, failed }
}

async function run(job) {
  const first = await ask(job)
  // Not with wrong code in it: there a process that dies has noticed it. And not in a run that was ended before its time.
  const isDead = first.isLost && !first.isCut && !first.left && Object.keys(job.swap ?? {}).length === 0
  const unheard = isDead ? job.files.filter((f) => !first.seen.some((x) => x.file === f && x.isEnded)) : []
  return unheard.length === 0 ? first : { ...withAnswer(first, unheard, await ask({ ...job, files: unheard })), again: unheard }
}

/**
 * bail: ends the run at so many reds. Out of time is none of them yet: it is asked again, and the others come first;
 * only LATE_MOST of those end it too (`isHanging`).
 * known: the usual milliseconds of each file; without it no file is stopped. After a stop this runner can only be
 * closed, and `left` names the files that have not answered.
 */
async function ask({ files, names, swap = {}, known, bail = 0 }) {
  for (const path of globalThis.__gutSwap.keys()) vitest.invalidateFile(path)
  globalThis.__gutSwap = new Map(Object.entries(swap).map(([f, text]) => [slashes(join(root, f)), text]))
  for (const path of globalThis.__gutSwap.keys()) vitest.invalidateFile(path)
  if (names) vitest.setGlobalTestNamePattern(new RegExp(names))
  else vitest.resetGlobalTestNamePattern()
  rmSync(usesFile, { force: true })
  heard = { size: 0, text: '' }
  for (const file of files) dropCase(notes, file)
  const project = vitest.projects[0]
  const specs = files.map((f) => project.createSpecification(slashes(join(root, f))))
  const limits = [project.config.testTimeout, project.config.hookTimeout].filter(Number.isFinite)
  const stop = Promise.withResolvers()
  const ended = []
  let reds = 0
  let lates = 0
  let isCut = false
  let isHanging = false
  now = {
    ended,
    get isCut() {
      return isCut
    },
    files: known && watchFiles(notes, { known, longest: Math.max(0, ...limits), onStuck: stop.resolve }),
    onRed(errors) {
      if (isAllLate(errors)) lates++
      else reds++
      // Only once: a second call ends also what still runs.
      if (isCut || bail === 0 || (reds < bail && lates < LATE_MOST)) return
      isCut = true
      isHanging = reds < bail
      vitest.cancelCurrentRun('test-failure').catch(() => {})
    },
  }
  const { testModules, unhandledErrors, stuck } = await Promise.race([
    vitest.runTestSpecifications(specs, false),
    stop.promise.then((stuck) => ({ testModules: ended, unhandledErrors: vitest.state.getUnhandledErrors(), stuck })),
  ])
  now.files?.close()
  now = null
  isStuck = stuck !== undefined
  const failed = stuck ?? []
  const seen = []
  for (const module of testModules) {
    const file = fileOf(module)
    // Vitest also hands back files of earlier jobs, with the reds they had then.
    if (!files.includes(file)) continue
    const { one, failed: reds } = answerOf(module, ended.some((m) => fileOf(m) === file), isCut)
    failed.push(...reds)
    seen.push(one)
  }
  failed.push(...outside(unhandledErrors))
  const uses = existsSync(usesFile) ? readFileSync(usesFile, 'utf8') : ''
  const passed = seen.reduce((sum, one) => sum + one.passed, 0)
  const isSilent = (file) => ![...stuck, ...seen].some((one) => one.file === file)
  return { passed, failed, seen, uses, isCut, isHanging, isLost: unhandledErrors.some(isLost), ...(stuck && { left: files.filter(isSilent) }) }
}

process.on('message', async ({ id, job, end }) => {
  if (end) {
    // Twice, as somebody at the keys would: the first lets every test end by itself, the second ends it.
    if (isStuck) for (let n = 0; n < 2; n++) vitest.cancelCurrentRun('test-failure').catch(() => {})
    await vitest.close()
    // What a stopped file started lives on without it, and is found only while this process is there.
    if (isStuck) return process.send({ closed: true })
    process.exit(0)
  }
  try {
    process.send({ id, result: await run(job) })
  } catch (error) {
    process.send({ id, broke: String(error?.stack ?? error).slice(0, 4000) })
  }
})
process.on('disconnect', () => process.exit(1))
process.send({ ready: true })
