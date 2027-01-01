// Starts runners and gives them jobs.
import { fork, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, constants, setPriority, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sayCases } from './cases.mjs'
import { samePath } from './path.mjs'
import { clearUp } from './take.mjs'

const here = (name) => fileURLToPath(new URL(name, import.meta.url))
const running = new Set()
const stopAll = () => running.forEach((r) => r.kill())
process.on('exit', stopAll)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1))

export function killTree(pid) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 10_000 })
  else
    try {
      process.kill(-pid, 'SIGKILL')
    } catch {
      // already gone
    }
}
export function lower(pid) {
  try {
    setPriority(pid, constants.priority.PRIORITY_BELOW_NORMAL)
  } catch {
    // not ours to change
  }
}

/** One busy process for each processor. Gives back what ends them; they also end when gut itself is gone. */
export function startLoad() {
  const all = Array.from({ length: availableParallelism() }, () => fork(here('./busy.mjs'), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true }))
  for (const one of all) {
    one.on('error', () => {}) // it did not start: the others are load enough
    if (one.pid) lower(one.pid)
  }
  return () => all.forEach((one) => one.kill())
}

/**
 * kind: 'promises', 'tests' or 'exam' (the hidden old ones), which picks the project's Vitest settings.
 * onEnd: hears each file of a job when it has ended, with its own answer: { seen, failed, uses }.
 */
export async function openRunner(project, kind, { lanes = project.config.lanes, shuffle = 0, bail = 0, old = null, freeze = false, cache = false, env = {}, onEnd = null } = {}) {
  const { root, at, config } = project
  mkdirSync(join(at, '.gut'), { recursive: true })
  writeFileSync(join(at, '.gut', '.gitignore'), '*\n')
  copyFileSync(here('./record.mjs'), join(at, '.gut', 'record.mjs'))
  const folder = mkdtempSync(join(tmpdir(), 'gut-run-'))
  const about = { root, at, own: project.settings(kind), lanes, shuffle, bail, old, freeze, cache, code: config.code, isHeard: onEnd !== null }
  const child = fork(here('./runner.mjs'), [], {
    cwd: at,
    detached: process.platform !== 'win32',
    silent: true,
    windowsHide: true,
    env: {
      ...samePath({ platform: process.platform, env: process.env, exists: existsSync }),
      NO_COLOR: '1',
      GUT_ROOT: root,
      GUT_CODE: old ?? root, // for a world that builds the product itself: from here
      GUT_RUN: JSON.stringify(about),
      GUT_USES: join(folder, 'uses.txt'),
      GUT_KNOWN_PROGRAMS: config.knownPrograms,
      ...env,
    },
  })
  lower(child.pid)
  let said = ''
  const hear = (data) => (said = (said + data).slice(-8000))
  child.stdout.on('data', hear)
  child.stderr.on('data', hear)
  const waiting = new Map()
  let over = null
  const finish = (why) => {
    over ??= why // a killed runner is over before its process has ended
    for (const { fail } of waiting.values()) fail(new Error(over))
    waiting.clear()
    running.delete(runner)
    clearUp(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }))
  }
  const runner = {
    kill() {
      if (over) return
      over = 'the runner was stopped'
      killTree(child.pid)
    },
    /** late: milliseconds after which the job counts as hanging and the runner is killed. */
    job(job, { late } = {}) {
      if (over) return Promise.reject(new Error(over))
      return new Promise((done, fail) => {
        const id = Math.random()
        const timer = late && setTimeout(() => {
          waiting.delete(id)
          const error = sayCases(folder, job.files)
          runner.kill()
          done({ hung: true, passed: 0, failed: [{ file: '', name: `(no answer after ${Math.round(late / 1000)} s)`, error }], seen: [], uses: '' })
        }, late)
        const end = (go) => (value) => (clearTimeout(timer), go(value))
        waiting.set(id, { done: end(done), fail: end(fail) })
        child.send({ id, job })
      })
    },
    get gone() {
      return over !== null
    },
    async close() {
      if (over) return
      const ended = new Promise((done) => child.once('exit', done))
      child.send({ end: true })
      const timers = [setTimeout(() => runner.kill(), 10_000)]
      // Also one that cannot be ended is waited for no longer.
      await Promise.race([ended, new Promise((done) => timers.push(setTimeout(done, 20_000)))])
      timers.forEach(clearTimeout)
    },
  }
  running.add(runner)
  child.on('exit', (code, signal) => finish(`Vitest stopped before it answered (${signal ?? code}), so nothing is known of these files; did a time limit or somebody stop it?${said.trim() ? `\n${said}` : ''}`))
  // A message to a process that is just ending: its end is told by 'exit'.
  child.on('error', () => {})
  await new Promise((done, fail) => {
    waiting.set('start', { done, fail })
    child.on('message', (message) => {
      if (message.closed) return runner.kill()
      if (message.ended) return onEnd(message.ended, message.answer)
      const id = message.ready ? 'start' : message.id
      const one = waiting.get(id)
      if (!one) return
      waiting.delete(id)
      if (message.broke) one.fail(new Error(message.broke))
      else one.done(message.result)
    })
  })
  return runner
}

export const readUses = (text) =>
  Object.fromEntries(
    text
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line))
      .map(({ test, ...uses }) => [test, uses]),
  )
export const newSeed = () => 1 + Math.floor(Math.random() * 999_999)
