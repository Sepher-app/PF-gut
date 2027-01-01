// What the promises of the night (night.test.mjs) do not reach: what it leaves, what it takes along from the command that
// started it, and how it listens to the other system.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { sweep } from '../lib/sweep.mjs'
import { bin, startedToy } from './toy.mjs'

const HOUR = 3600e3
const ONE = Date.UTC(2026, 2, 11, 1)
process.env.TZ = 'UTC'
process.env.GUT_NOW = String(ONE - 21 * HOUR)
process.env.GUT_NO_SWEEP = '1'
for (const name of ['GUT_NIGHT_WAIT', 'GUT_NIGHT_AIR', 'GUT_HELD']) delete process.env[name]

const rest = (ms) => new Promise((done) => setTimeout(done, ms))
async function until(what, isThere) {
  for (const end = Date.now() + 90e3; !(await isThere()); await rest(50)) assert.ok(Date.now() < end, `never came: ${what}`)
}
const lives = (pid) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

/** A project due for its night at ONE, whose other system is `moon`: the body of a program that has files, say, note and at. */
function toy(t, moon, settings = {}, minutes = 1) {
  const lead = startedToy(t)
  const { base } = lead
  const at = (name) => join(base, name)
  writeFileSync(at('moon.mjs'), `import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
const at = (name) => join(${JSON.stringify(base)}, name)
const files = process.argv.slice(2)
const note = (one) => appendFileSync(at('log'), JSON.stringify(one) + '\\n')
const say = (file, failed = []) => console.log(JSON.stringify({ file, passed: 1, failed }))
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
note({ files, pid: process.pid, parent: process.ppid, cwd: process.cwd() })
${moon}
`)
  const file = at('gut.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), night: true, far: { name: 'Moon', run: [at('moon.mjs')], parts: [], most: 2, minutes }, ...settings }))
  lead.fine('settings', file)
  const run = (args, now = ONE, env = {}) =>
    new Promise((done) => {
      const child = spawn(process.execPath, [bin, ...args], { cwd: lead.root, env: { ...process.env, GUT_SLOTS: at('slots'), GUT_MOST: '0', GUT_OWN: '1', GUT_NOW: String(now), ...env } })
      let out = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (piece) => (out += piece))
      child.on('close', (code) => done({ code, out }))
    })
  const calls = () => (existsSync(at('log')) ? readFileSync(at('log'), 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [])
  const store = (name) => join(lead.clone.root, '.git', 'gut', name)
  return { lead, at, run, calls, store, whole: (now = ONE) => run(['status'], now, { GUT_NIGHT_WAIT: '1' }) }
}
const GREEN = 'for (const file of files) say(file)'
const nights = () => readdirSync(tmpdir()).filter((name) => name.startsWith('gut-night-'))

test('a night that has ended leaves no folder, no lock and no note of its folder', async (t) => {
  const { lead, calls, whole, store, run } = toy(t, GREEN)
  await whole()
  assert.match((await run(['status'])).out, /^night \w+: green, 2 files/)
  const [{ cwd }] = calls()
  assert.match(cwd, /gut-night-/)
  assert.equal(existsSync(dirname(cwd)), false)
  assert.deepEqual(readdirSync(store('.')).filter((name) => /^night/.test(name)).sort(), ['night-open.json', 'night.json'])
  assert.doesNotMatch(lead.fine('places'), /gut-night-/)
})

test('what a killed night leaves holds up no later one, and its folder goes with the sweep', async (t) => {
  const { lead, at, calls, run, whole, store } = toy(t, `while (!existsSync(at('go')) && files.length > 0) { if (!existsSync('/proc/' + process.ppid) && process.platform === 'linux') process.exit(70); await rest(50) }\n${GREEN}`)
  await run(['status'])
  await until('the call', () => calls().length === 1)
  process.kill(calls()[0].parent, 'SIGKILL')
  assert.ok(existsSync(store('night.lock')))
  const [left] = nights()
  assert.ok(left)
  writeFileSync(at('go'), '')
  await until('the program has ended', () => !lives(calls()[0].pid))
  await whole(ONE + 1.1 * HOUR)
  assert.match((await run(['status'], ONE + 1.2 * HOUR)).out, /^night \w+: green/)
  assert.deepEqual(nights(), [left], 'only the folder of the killed one')
  // The toy lies in the same temp folder, and has the name of one.
  mkdirSync(at('temp'))
  renameSync(join(tmpdir(), left), at(`temp/${left}`))
  sweep(at('temp'), [], Date.now() + 5 * HOUR)
  assert.deepEqual(readdirSync(at('temp')), [left], 'not before its time')
  sweep(at('temp'), [], Date.now() + 7 * HOUR)
  assert.deepEqual(readdirSync(at('temp')), [])
  assert.ok(existsSync(join(lead.clone.root, 'node_modules', 'vitest', 'package.json')), 'and nothing behind its links')
})

test('an end that says red and names no red is told as red, with its words', async (t) => {
  const { run, whole } = toy(t, `${GREEN}\nconsole.log('Error: nobody caught this')\nconsole.log('MOON: RED')\nprocess.exit(1)`)
  await whole()
  const { out } = await run(['status'])
  assert.match(out, /^night \w+: RED[^]*outside any test[^]*nobody caught this/)
})

test('without another system in the settings a night that has to be there is not finished, and asks nothing here', async (t) => {
  const { run, whole, lead } = toy(t, GREEN, { far: null })
  rmSync(join(lead.base, 'slots'), { recursive: true, force: true })
  await whole()
  assert.match((await run(['status'])).out, /^night \w+: not finished.*the settings name no other system/)
  assert.equal(existsSync(join(lead.base, 'slots')), false, 'no place of this computer was taken')
})

test('a command that works for whoever holds the computer starts a night that waits all the same, and asks in its own folder', async (t) => {
  const { at, run, calls, lead } = toy(t, GREEN)
  mkdirSync(at('slots'), { recursive: true })
  const hold = () => writeFileSync(at('slots/held'), JSON.stringify({ pid: process.pid, token: 'of the test', why: 'a whole Check', since: ONE }))
  hold()
  await run(['status'], ONE, { GUT_HELD: 'of the test', GIT_INDEX_FILE: join(lead.root, 'no-such-index') })
  await until('the night', () => nights().length === 1)
  for (let n = 0; n < 12; n++) {
    hold()
    await rest(250)
  }
  assert.deepEqual(calls(), [])
  rmSync(at('slots/held'))
  await until('its answer', async () => /^night \w+: green/.test((await run(['status'])).out))
})

test('a try beside the night names no folder of the night as left behind', async (t) => {
  const { at, run, calls, whole } = toy(t, `while (!existsSync(at('go'))) await rest(50)\n${GREEN}`)
  const trying = run(['try', '--all'], ONE)
  await until('the call', () => calls().length === 1)
  const { code, out } = await trying
  assert.equal(code, 0, out)
  assert.doesNotMatch(out, /left in the temp folder/)
  writeFileSync(at('go'), '')
  await until('the night has ended', () => nights().length === 0)
  await whole()
})

test('a call that ran out of time is asked again in halves; a file that does so alone is named, and the others have their answer', async (t) => {
  const { at, run, whole, calls } = toy(t, `for (const file of files) {
  if (file.includes('price') && !existsSync(at('go'))) await rest(60_000)
  say(file)
}`, {}, 0.1)
  await whole()
  assert.match((await run(['status'])).out, /^night \w+: not finished, 1 of 2 files.*no answer within 0.1 minutes, asked alone: price\/price\.test\.ts/)
  writeFileSync(at('go'), '')
  await whole(ONE + 1.1 * HOUR)
  assert.match((await run(['status'], ONE + 1.2 * HOUR)).out, /^night \w+: green, 2 files/)
  assert.deepEqual(calls().map(({ files }) => files.length), [2, 1, 1, 1])
})

test('a call holds three minutes at most by the times that are known', async (t) => {
  const { run, whole, calls, store } = toy(t, GREEN)
  const times = (ms) => writeFileSync(store('times.json'), JSON.stringify({ 'promises/price/price.test.ts': { ms }, 'promises/tax/tax.test.ts': { ms } }))
  times(91_000)
  await whole()
  times(89_000)
  await whole(ONE + 24 * HOUR)
  assert.match((await run(['status'], ONE + 25 * HOUR)).out, /^night \w+: green, 2 files/)
  assert.deepEqual(calls().map(({ files }) => files.length), [1, 1, 2])
})

test('a night that starts by itself asks the other system alone, also where the settings say here', async (t) => {
  const { run, whole, calls } = toy(t, GREEN, { nightOn: 'here' })
  await whole()
  assert.match((await run(['status'])).out, /^night \w+: green, 2 files/)
  assert.deepEqual(calls().map(({ files }) => files.length), [2])
})

test('a green try of everything puts no night off', async (t) => {
  const { lead, run, whole, calls } = toy(t, `if (!existsSync(at('on'))) process.exit(75)\n${GREEN}`)
  await whole()
  const settings = JSON.parse(readFileSync(join(lead.base, 'gut.json'), 'utf8'))
  const turn = (night) => {
    writeFileSync(join(lead.base, 'gut.json'), JSON.stringify({ ...settings, night }))
    lead.fine('settings', join(lead.base, 'gut.json'))
  }
  turn(false)
  assert.equal((await run(['try', '--all', '--again'], ONE + 2 * HOUR)).code, 0)
  turn(true)
  writeFileSync(join(lead.base, 'on'), '')
  const before = calls().length
  await whole(ONE + 2 * HOUR + 1)
  assert.equal(calls().length, before + 1)
})

test('the night of another project on the MacBook does not stop this one', async (t) => {
  const { at, run, whole, calls } = toy(t, `${GREEN}\nawait rest(500)`)
  mkdirSync(at('slots'), { recursive: true })
  writeFileSync(at(`slots/away-${process.pid}`), `${process.pid}\nnight\n`)
  await whole()
  assert.match((await run(['status'])).out, /^night \w+: green, 2 files/)
  assert.equal(calls().length, 1)
})

test('a MacBook that answers nothing any more ends the night after three files in a row, and the night says it is not finished', async (t) => {
  const { run, lead, whole, calls } = toy(t, `await new Promise((done) => process.stdin.resume().once('end', done))`, {}, 0.02)
  for (const n of [1, 2, 3, 4, 5, 6]) lead.write(`promises/tax/more${n}.test.ts`, `import { expect, it } from 'vitest'\nit('holds ${n}', () => expect(${n}).toBe(${n}))\n`)
  lead.fine('land', 'more promises', '--part', 'tax')
  await whole()
  const { out } = await run(['status'])
  assert.match(out, /^night \w+: not finished, 0 of 8 files.*asked alone: [^,]+, [^,]+, [^,]+$/m)
  assert.deepEqual(calls().map(({ files }) => files.length), [2, 1, 1, 1])
})
