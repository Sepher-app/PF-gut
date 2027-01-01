// BUILD-368, rule 9: gut quick <files> --busy asks three times beside a load that gut makes and takes away.
//
// Names fixed here for whoever builds it:
//   --busy          the flag of gut quick
//   lib/busy.mjs    the program each busy process runs: its name stands in the command line of every one, and all of them
//                   descend from the gut that was asked. That is how they are counted here.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism, cpus, getPriority } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { bin, startedToy } from './toy.mjs'

const LIMIT = { timeout: 180_000 }
// Who descends from whom, and how nice it is, is asked of ps and /proc.
const SEEN = { ...LIMIT, skip: process.platform !== 'linux' && 'only on Linux' }
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
const until = async (isSo, what, ms = 30_000) => {
  for (const end = Date.now() + ms; !isSo(); await rest(100)) assert.ok(Date.now() < end, `never came: ${what}`)
}

function toy(t) {
  const running = new Set()
  t.after(async () => {
    for (const child of running) {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'])
      else child.kill('SIGTERM')
    }
    for (let n = 0; n < 100 && running.size > 0; n++) await rest(50)
  })
  const lead = startedToy(t)
  const log = join(lead.base, 'asked.txt')
  return Object.assign(lead, {
    start(...args) {
      const env = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1' }
      const child = spawn(process.execPath, [bin, ...args], { cwd: lead.root, env })
      running.add(child)
      let out = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (out += data))
      const end = new Promise((done) => child.on('close', (code) => (running.delete(child), done({ ok: code === 0, out }))))
      return { child, end }
    },
    times: (name) => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter((one) => one === name).length : 0),
    /** One promise; `body` knows as n the how manyth asking this is. */
    promise(name, body, limit = 60_000) {
      lead.write(`promises/price/${name}.test.ts`, `import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
it('the promise ${name}', async () => {
  appendFileSync(${JSON.stringify(log)}, '${name}\\n')
  const n = readFileSync(${JSON.stringify(log)}, 'utf8').split('\\n').filter((one) => one === '${name}').length
  ${body}
}, ${limit})
`)
    },
    /** Waits at each asking until the test lets that one go, and never longer than a minute. */
    gate(name) {
      lead.promise(name, `for (let i = 0; i < 1000 && !existsSync(${JSON.stringify(join(lead.base, 'go-'))} + n); i++) await sleep(50)`, 90_000)
      return (n) => writeFileSync(join(lead.base, `go-${n}`), '')
    },
  })
}

/** The busy processes under this gut, by number. */
function load(gut) {
  const rows = spawnSync('ps', ['-eo', 'pid=,ppid=,args='], { encoding: 'utf8' }).stdout.split('\n')
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line)).filter(Boolean).map(([, pid, parent, args]) => ({ pid: Number(pid), parent: Number(parent), args }))
  const under = new Set([gut])
  for (let size = 0; size !== under.size; ) {
    size = under.size
    for (const { pid, parent } of rows) if (under.has(parent)) under.add(pid)
  }
  return rows.filter(({ pid, args }) => under.has(pid) && /\bbusy\.mjs\b/.test(args)).map(({ pid }) => pid)
}
const stat = (pid) => {
  try {
    // The name in brackets may hold spaces.
    return readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /s, '').split(' ')
  } catch {
    return null
  }
}
const lives = (pid) => ![undefined, 'Z', 'X'].includes(stat(pid)?.[0])
const worked = (pid) => Number(stat(pid)?.[11] ?? 0) + Number(stat(pid)?.[12] ?? 0)
const isFull = (n) => n === cpus().length || n === availableParallelism()

test('a quick run with --busy asks every file three times and is green when all three are, and without it once', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promise('one', '')
  lead.promise('two', '')
  const { ok, out } = await lead.start('quick', 'price/one', 'price/two', '--busy').end
  assert.ok(ok, out)
  assert.deepEqual([lead.times('one'), lead.times('two')], [3, 3])
  assert.ok((await lead.start('quick', 'price/one').end).ok)
  assert.equal(lead.times('one'), 4)
})

test('with --busy one red of the three is a red, whichever it is, and running out of time is one too', LIMIT, async (t) => {
  const lead = toy(t)
  for (const n of [1, 2, 3]) lead.promise(`bad${n}`, `expect(n).not.toBe(${n})`)
  lead.promise('late', 'if (n === 2) await new Promise(() => {})', 700)
  for (const name of ['bad1', 'bad2', 'bad3', 'late']) {
    const { ok, out } = await lead.start('quick', `price/${name}`, '--busy').end
    assert.equal(ok, false, `${name}:\n${out}`)
    assert.ok(out.includes(`the promise ${name}`), out)
    assert.ok(lead.read('.gut/reds.txt').includes(`the promise ${name}`), 'and it stands among the reds in full')
    assert.ok(lead.times(name) <= 3, 'none is asked away by a fourth')
  }
})

test('the load of --busy is one working process for each processor below normal priority, at all three askings, and gone at the end', SEEN, async (t) => {
  const lead = toy(t)
  const go = lead.gate('gate')
  const { child, end } = lead.start('quick', 'price/gate', '--busy')
  const all = new Set()
  for (const n of [1, 2, 3]) {
    await until(() => lead.times('gate') === n, `asking ${n}`)
    await until(() => isFull(load(child.pid).length), `a full load at asking ${n}`, 10_000)
    const pids = load(child.pid)
    const before = pids.map(worked)
    await rest(1500)
    for (const [i, pid] of pids.entries()) {
      all.add(pid)
      assert.ok(worked(pid) > before[i], `process ${pid} does nothing`)
      assert.ok(getPriority(pid) > getPriority(), `process ${pid} is not below normal`)
    }
    go(n)
  }
  const { ok, out } = await end
  assert.ok(ok, out)
  await until(() => ![...all].some(lives), 'the end of the load', 3000)
})

test('the load of --busy is gone after a red', SEEN, async (t) => {
  const lead = toy(t)
  lead.promise('bad', `for (let i = 0; i < 1000 && !existsSync(${JSON.stringify(join(lead.base, 'go'))}); i++) await sleep(50)\n  expect(1).toBe(2)`)
  const { child, end } = lead.start('quick', 'price/bad', '--busy')
  await until(() => isFull(load(child.pid).length), 'the load')
  const pids = load(child.pid)
  writeFileSync(join(lead.base, 'go'), '')
  assert.equal((await end).ok, false)
  await until(() => !pids.some(lives), 'the end of the load', 3000)
})

test('the load of --busy is gone when the command is stopped, also when it had no time to clear up', SEEN, async (t) => {
  const lead = toy(t)
  lead.gate('gate')
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGKILL']) {
    const { child, end } = lead.start('quick', 'price/gate', '--busy')
    await until(() => isFull(load(child.pid).length), `the load before ${signal}`)
    const pids = load(child.pid)
    child.kill(signal)
    await end
    await until(() => !pids.some(lives), `the end of the load after ${signal}`, 10_000)
  }
})

test('a quick run without --busy, or one that finds no file, makes no load', SEEN, async (t) => {
  const lead = toy(t)
  const go = lead.gate('gate')
  const { child, end } = lead.start('quick', 'price/gate')
  await until(() => lead.times('gate') === 1, 'the asking')
  assert.deepEqual(load(child.pid), [])
  go(1)
  assert.ok((await end).ok)
  const none = lead.start('quick', 'price/nobody', '--busy')
  let most = 0
  let isOver = false
  void none.end.then(() => (isOver = true))
  while (!isOver) {
    most = Math.max(most, load(none.child.pid).length)
    await rest(50)
  }
  assert.equal((await none.end).ok, false)
  assert.equal(most, 0)
})
