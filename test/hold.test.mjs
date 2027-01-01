import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'

const lib = (name) => JSON.stringify(pathToFileURL(join(import.meta.dirname, '..', 'lib', name)).href)
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
const until = async (is, what) => {
  for (let n = 0; n < 200; n++) {
    if (is()) return
    await rest(50)
  }
  assert.fail(`never: ${what}`)
}

function world(t) {
  const folder = mkdtempSync(join(tmpdir(), 'gut-hold-'))
  const log = join(folder, 'log')
  writeFileSync(log, '')
  const children = []
  t.after(async () => {
    for (const child of children) child.kill()
    await rest(300)
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })
  const start = (code, env = {}) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', `import { appendFileSync } from 'node:fs'\nconst log = (w) => appendFileSync(${JSON.stringify(log)}, w + '\\n')\n${code}`], { env: { ...process.env, GUT_SLOTS: folder, GUT_MOST: '0', GUT_BEAT: '100', ...env }, stdio: ['ignore', 'inherit', 'inherit'] })
    children.push(child)
    child.ended = new Promise((done) => child.once('exit', done))
    return child
  }
  const holder = (then, env) => start(`import { hold } from ${lib('hold.mjs')}\nconst { token, free } = await hold('a Check', { say: log })\nlog('held')\n${then}`, env)
  const run = (name, env) => start(`import { withSlot } from ${lib('slots.mjs')}\nawait withSlot(2, async () => log(${JSON.stringify(name)}), { say: log })\nprocess.exit()`, env)
  return { folder, start, holder, run, said: () => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean) }
}

test('while the computer is held no other run begins, and it says for what; after it is given back they go', async (t) => {
  const w = world(t)
  w.holder(`await new Promise((d) => setTimeout(d, 2500))\nlog('free')\nawait free()\nprocess.exit()`)
  await until(() => w.said().includes('held'), 'held')
  assert.equal(await w.run('other').ended, 0)
  const said = w.said()
  assert.ok(said.indexOf('free') < said.indexOf('other'), said.join('\n'))
  assert.match(said.find((l) => l.startsWith('waiting')), /held since \d\d:\d\d for a Check/)
  assert.ok(!existsSync(join(w.folder, 'held')))
})

test('a run for the holder goes at once', async (t) => {
  const w = world(t)
  w.holder(`log('token ' + token)\nawait new Promise(() => setInterval(() => {}, 1000))`)
  await until(() => w.said().some((l) => l.startsWith('token')), 'token')
  const token = w.said().find((l) => l.startsWith('token')).slice(6)
  assert.equal(await w.run('own', { GUT_HELD: token }).ended, 0)
  assert.ok(w.said().includes('own'))
})

test('a holder that is killed holds nothing', async (t) => {
  const w = world(t)
  const holder = w.holder(`await new Promise(() => setInterval(() => {}, 1000))`)
  await until(() => w.said().includes('held'), 'held')
  holder.kill('SIGKILL')
  assert.equal(await w.run('other').ended, 0)
  assert.ok(w.said().includes('other'))
})

test('long work without a pause in the holder is no death', async (t) => {
  const w = world(t)
  w.holder(`Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000)\nlog('free')\nawait free()\nprocess.exit()`)
  await until(() => w.said().includes('held'), 'held')
  assert.equal(await w.run('other', { GUT_SILENT: '1000' }).ended, 0)
  const said = w.said()
  assert.ok(said.indexOf('free') < said.indexOf('other'), said.join('\n'))
})

test('a lock left by a process whose number is somebody else’s now ends', async (t) => {
  const w = world(t)
  writeFileSync(join(w.folder, 'held'), JSON.stringify({ pid: process.pid, token: 'x', why: 'old', since: 0 }))
  utimesSync(join(w.folder, 'held'), 1, 1)
  assert.equal(await w.run('other', { GUT_SILENT: '500' }).ended, 0)
  assert.ok(w.said().includes('other'))
})

test('the holder waits for the runs that had begun, and two holders take turns', async (t) => {
  const w = world(t)
  w.start(`import { withSlot } from ${lib('slots.mjs')}\nawait withSlot(2, async () => { log('begun'); await new Promise((d) => setTimeout(d, 2000)); log('ended') })\nprocess.exit()`)
  await until(() => w.said().includes('begun'), 'begun')
  const first = w.holder(`await new Promise((d) => setTimeout(d, 500))\nlog('free')\nawait free()\nprocess.exit()`)
  await rest(700)
  const second = w.holder(`log('second')\nawait free()\nprocess.exit()`)
  assert.deepEqual(await Promise.all([first.ended, second.ended]), [0, 0])
  const said = w.said().filter((l) => ['begun', 'ended', 'held', 'free', 'second'].includes(l))
  assert.deepEqual(said, ['begun', 'ended', 'held', 'free', 'held', 'second'])
})
