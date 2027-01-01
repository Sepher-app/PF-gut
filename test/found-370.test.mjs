// What reading gut night found (BUILD-370). Each is red on the code as it was read.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { bin, startedToy } from './toy.mjs'

const HOUR = 3600e3
const DAY = 24 * HOUR
const ONE = Date.UTC(2026, 2, 11, 1)
process.env.TZ = 'UTC'
process.env.GUT_NOW = String(ONE - 21 * HOUR)
process.env.GUT_NO_SWEEP = '1'
for (const name of ['GUT_NIGHT_WAIT', 'GUT_NIGHT_AIR', 'GUT_HELD', 'AIR_EACH']) delete process.env[name]

const PRICE = 'promises/price/price.test.ts'
const TAX = 'promises/tax/tax.test.ts'
const air = fileURLToPath(new URL('../sepher-tools/ci-runner/air.mjs', import.meta.url))
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
const nights = () => readdirSync(tmpdir()).filter((name) => name.startsWith('gut-night-'))

/** A project whose other system is the program `moon`; far: in place of it. Everything here ends once `stop` is written. */
function toy(t, moon, far = {}) {
  let end = async () => {}
  t.after(() => end())
  const lead = startedToy(t)
  const at = (name) => join(lead.base, name)
  mkdirSync(at('slots'), { recursive: true })
  writeFileSync(at('moon.mjs'), `import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const at = (name) => join(${JSON.stringify(lead.base)}, name)
const files = process.argv.at(-1).startsWith('test ') ? process.argv.at(-1).split(' ').slice(1) : process.argv.slice(2)
if (existsSync(at('stop'))) process.exit(75)
const say = (file, failed = []) => console.log(JSON.stringify({ file, passed: 1, failed }))
/** Somebody else comes to the MacBook, and this run goes on for long. */
const somebodyComes = () => writeFileSync(at('slots/away-' + process.pid), process.pid + '\\n')
const goOn = async () => { while (!existsSync(at('stop'))) await new Promise((done) => setTimeout(done, 25)); process.exit(75) }
${moon}
`)
  const first = JSON.parse(readFileSync(at('gut.json'), 'utf8'))
  const set = (night) => {
    writeFileSync(at('gut.json'), JSON.stringify({ ...first, night, far: { name: 'Moon', run: [at('moon.mjs')], parts: [], most: 2, minutes: 5, ...far } }))
    lead.fine('settings', at('gut.json'))
  }
  set(true)
  const run = (args, now, { root = lead.root, ...env } = {}) =>
    new Promise((done) => {
      const child = spawn(process.execPath, [bin, ...args], { cwd: root, env: { ...process.env, GUT_SLOTS: at('slots'), GUT_MOST: '0', GUT_OWN: '1', GUT_NOW: String(now), ...env } })
      let out = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (piece) => (out += piece))
      child.on('close', (code) => done({ code, out }))
    })
  end = async () => {
    writeFileSync(at('stop'), '')
    for (let n = 0; n < 400 && nights().length > 0; n++) await rest(50)
  }
  const whole = (now, more) => run(['status'], now, { GUT_NIGHT_WAIT: '1', ...more })
  const news = () => {
    const file = join(lead.clone.root, '.git', 'gut', 'night-news.json')
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).text : ''
  }
  return { lead, at, run, set, whole, news }
}

test('a red that the lead has not read yet is still told after a night that could not finish', async (t) => {
  const { lead, at, run, whole, news } = toy(t, `if (existsSync(at('off'))) { console.log('the Moon is off'); process.exit(75) }
for (const file of files) say(file, file === '${PRICE}' ? [{ name: 'a price', error: 'no' }] : [])
process.exitCode = files.includes('${PRICE}') ? 1 : 0`)
  const { root } = lead.place('other', 'reader')
  await whole(ONE, { root })
  assert.match(news(), /RED, 1 promises/)
  writeFileSync(at('off'), '')
  await whole(ONE + DAY, { root })
  const { out } = await run(['status'], ONE + DAY + 1)
  assert.match(out, /not finished/)
  assert.match(out, /RED, 1 promises/, out)
})

test('a red of the other system names the landing that broke it also when everything was tried green here since', async (t) => {
  const { lead, at, run, set, whole } = toy(t, `const isRed = existsSync(at('red')) && files.includes('${TAX}')
for (const file of files) say(file, isRed && file === '${TAX}' ? [{ name: 'a tax', error: 'no' }] : [])
process.exitCode = isRed ? 1 : 0`)
  await whole(ONE)
  const tax = lead.place('tax', 'builder', 'tax')
  tax.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  tax.fine('land', 'the same tax', '--no-guesses')
  writeFileSync(at('red'), '')
  lead.fine('take')
  set(false)
  const tried = await run(['try', '--all', '--again'], ONE + 12 * HOUR)
  assert.equal(tried.code, 0, tried.out)
  set(true)
  await whole(ONE + DAY)
  const { out } = await run(['status'], ONE + DAY + 1)
  assert.match(out, /RED, 1 promises/)
  assert.match(out, /tax\.test\.ts on Moon, broken by \w+/, out)
})

// Changed on the lead's word, 1 January 2027: the night never breaks off a call of its own to let somebody through.
test('a night whose every call of more than one file runs out of its time still comes to an answer', async (t) => {
  const { run, news } = toy(t, `if (files.length > 1) { somebodyComes(); say(files[0]); await goOn() }
say(files[0])`, { minutes: 0.1 })
  await run(['status'], ONE)
  for (const end = Date.now() + 60e3; news() === '' && Date.now() < end; ) await rest(100)
  assert.match(news(), /^night \w+: /, 'a minute of calls, and neither an answer nor a word')
})

// Changed on the lead's word, 1 January 2027: the night never breaks off a call of its own to let somebody through.
test('a call of the night that ran out of its time leaves neither its mark on the MacBook nor its folder behind', async (t) => {
  const { at, whole, news } = toy(t, `process.stdin.resume()
const isFirst = !existsSync(at('came'))
if (isFirst) { writeFileSync(at('came'), ''); somebodyComes() }
for (const file of isFirst ? files.slice(0, 1) : files) console.log(' ✓ ' + file + ' (1 test) 2ms')
if (isFirst) await goOn()
console.log('MacBook: green')
process.exit(0)`, { run: [air], minutes: 0.1 })
  await whole(ONE, { AIR_SSH: JSON.stringify([process.execPath, at('moon.mjs')]), LANDING_GH: JSON.stringify([process.execPath, '-e', 'process.exit(1)']) })
  assert.ok(existsSync(at('came')))
  assert.match(news(), /green, 2 files/)
  const marks = readdirSync(at('slots')).filter((name) => name.startsWith('away-') && readFileSync(join(at('slots'), name), 'utf8').includes('night'))
  const folders = readdirSync(tmpdir()).filter((name) => name.startsWith('sepher-air-'))
  // rmSync is for the next test alone.
  for (const name of folders) rmSync(join(tmpdir(), name), { recursive: true, force: true })
  assert.deepEqual({ marks, folders }, { marks: [], folders: [] })
})
