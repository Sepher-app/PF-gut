import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'

// How busy this computer is changes nothing in these tests but the last.
process.env.GUT_MOST = '0'
const slots = pathToFileURL(join(import.meta.dirname, '..', 'lib', 'slots.mjs')).href

test('never more at once than there are slots, and a dead owner holds none', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'gut-slots-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const log = join(folder, 'log')
  writeFileSync(log, '')
  // Somebody who died with both slots in hand.
  const dead = spawn(process.execPath, ['-e', ''])
  await new Promise((done) => dead.once('exit', done))
  for (const n of [0, 1]) writeFileSync(join(folder, `slot-${n}`), String(dead.pid))
  const code = `import { withSlot } from ${JSON.stringify(slots)}
import { appendFileSync } from 'node:fs'
await withSlot(2, async () => {
  appendFileSync(process.env.LOG, 'in\\n')
  await new Promise((d) => setTimeout(d, 60))
  appendFileSync(process.env.LOG, 'out\\n')
})
process.exit()`
  const run = () =>
    new Promise((done) =>
      spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, GUT_SLOTS: folder, LOG: log }, stdio: 'inherit' }).once('exit', done),
    )
  assert.deepEqual(await Promise.all(Array.from({ length: 8 }, run)), Array(8).fill(0))
  let now = 0
  let most = 0
  const lines = readFileSync(log, 'utf8').trim().split('\n')
  for (const line of lines) most = Math.max(most, (now += line === 'in' ? 1 : -1))
  assert.equal(lines.length, 16)
  assert.ok(most <= 2, `${most} at once`)
})

test('who came first goes first, and one that is let in goes before all', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'gut-slots-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const log = join(folder, 'order.txt')
  writeFileSync(log, '')
  const code = `import { withSlot } from ${JSON.stringify(slots)}
import { appendFileSync } from 'node:fs'
const [name, ms, first] = process.argv.slice(1)
await withSlot(1, async () => {
  appendFileSync(${JSON.stringify(log)}, name + '\\n')
  await new Promise((done) => setTimeout(done, Number(ms)))
}, { first: first === 'first' })
process.exit()`
  const start = (...args) =>
    new Promise((done) => spawn(process.execPath, ['--input-type=module', '-e', code, ...args], { env: { ...process.env, GUT_SLOTS: folder }, stdio: 'inherit' }).on('close', done))
  const rest = (ms) => new Promise((done) => setTimeout(done, ms))
  const all = [start('holder', '4000')]
  for (const args of [['one', '50'], ['two', '50'], ['three', '50'], ['urgent', '50', 'first']]) {
    await rest(700)
    all.push(start(...args))
  }
  await Promise.all(all)
  assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), ['holder', 'urgent', 'one', 'two', 'three'])
})

test('a dead owner whose process number belongs to somebody else holds nothing, and a long run keeps its place', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'gut-slots-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const log = join(folder, 'order.txt')
  writeFileSync(log, '')
  // This test's own process lives, but it never made these.
  for (const name of ['slot-0', 'wait-0-000000000000001-1-gone']) writeFileSync(join(folder, name), `${process.pid}\n`)
  const code = `import { withSlot } from ${JSON.stringify(slots)}
import { appendFileSync } from 'node:fs'
const [name, ms] = process.argv.slice(1)
await withSlot(1, async () => {
  appendFileSync(${JSON.stringify(log)}, name + ' in\\n')
  await new Promise((done) => setTimeout(done, Number(ms)))
  appendFileSync(${JSON.stringify(log)}, name + ' out\\n')
})
process.exit()`
  const env = { ...process.env, GUT_SLOTS: folder, GUT_BEAT: '200', GUT_LOOKS: '10' }
  const start = (...args) =>
    new Promise((done) => spawn(process.execPath, ['--input-type=module', '-e', code, ...args], { env, stdio: 'inherit' }).on('close', done))
  const long = start('long', '6000')
  await new Promise((done) => setTimeout(done, 1000))
  await Promise.all([long, start('next', '50')])
  assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), ['long in', 'long out', 'next in', 'next out'])
})

test('a short run passes a long one that came just before, but not one that has waited long', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'gut-slots-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const log = join(folder, 'order.txt')
  writeFileSync(log, '')
  const code = `import { withSlot } from ${JSON.stringify(slots)}
import { appendFileSync } from 'node:fs'
const { NAME, LONG, AGO, STAY } = process.env
await withSlot(1, async () => {
  appendFileSync(process.env.LOG, NAME + '\\n')
  await new Promise((d) => setTimeout(d, Number(STAY)))
}, { long: Number(LONG), since: Date.now() - Number(AGO) })
process.exit()`
  const run = (NAME, LONG, AGO, STAY = 20) =>
    new Promise((done) =>
      spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, GUT_FIRST: '', GUT_SLOTS: folder, LOG: log, NAME, LONG: String(LONG), AGO: String(AGO), STAY: String(STAY) }, stdio: 'inherit' }).once('exit', done),
    )
  const holder = run('holder', 0, 0, 6000)
  while (!readFileSync(log, 'utf8').includes('holder')) await new Promise((d) => setTimeout(d, 50))
  await Promise.all([holder, run('long', 400_000, 0), run('waited', 400_000, 3_600_000), run('short', 20_000, 0)])
  assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), ['holder', 'waited', 'short', 'long'])
})

test('more runs than the fixed places are let in while the computer has room, and none when it is busy', async (t) => {
  const most = async (idle) => {
    const folder = mkdtempSync(join(tmpdir(), 'gut-slots-'))
    t.after(() => rmSync(folder, { recursive: true, force: true }))
    const log = join(folder, 'log')
    writeFileSync(log, '')
    const code = `import { withSlot } from ${JSON.stringify(slots)}
import { appendFileSync } from 'node:fs'
await withSlot(1, async () => {
  appendFileSync(process.env.LOG, 'in\\n')
  await new Promise((d) => setTimeout(d, 2500))
  appendFileSync(process.env.LOG, 'out\\n')
})
process.exit()`
    const env = { ...process.env, GUT_SLOTS: folder, LOG: log, GUT_MOST: '3', GUT_SETTLES: '200', GUT_IDLE: idle }
    await Promise.all(Array.from({ length: 5 }, () => new Promise((done) => spawn(process.execPath, ['--input-type=module', '-e', code], { env, stdio: 'inherit' }).once('exit', done))))
    let now = 0
    let top = 0
    for (const line of readFileSync(log, 'utf8').trim().split('\n')) top = Math.max(top, (now += line === 'in' ? 1 : -1))
    return top
  }
  assert.deepEqual(await Promise.all([most('0.8'), most('0.1')]), [3, 1])
})

test('a short run has places beside the full ones, and the train has its own', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'gut-slots-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const log = join(folder, 'log')
  writeFileSync(log, '')
  const code = `import { withSlot } from ${JSON.stringify(slots)}
import { appendFileSync } from 'node:fs'
const { NAME, STAY, HOW } = process.env
await withSlot(1, async () => {
  appendFileSync(process.env.LOG, NAME + '\\n')
  await new Promise((d) => setTimeout(d, Number(STAY)))
}, JSON.parse(HOW))
process.exit()`
  const run = (NAME, STAY, HOW = {}) =>
    new Promise((done) =>
      spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, GUT_FIRST: '', GUT_SLOTS: folder, LOG: log, NAME, STAY: String(STAY), HOW: JSON.stringify(HOW) }, stdio: 'inherit' }).once('exit', done),
    )
  const said = () => readFileSync(log, 'utf8').trim().split('\n')
  const big = run('big', 7000)
  while (!said().includes('big')) await new Promise((d) => setTimeout(d, 50))
  const waits = run('waits', 10)
  await new Promise((d) => setTimeout(d, 500))
  await Promise.all([run('small', 3000, { small: true }), run('small', 3000, { small: true }), run('train', 10, { train: true })])
  assert.deepEqual(said().sort(), ['big', 'small', 'small', 'train'], 'all in while the one place is taken, and who waited for it still waits')
  await Promise.all([big, waits])
  assert.equal(said().at(-1), 'waits')
})
