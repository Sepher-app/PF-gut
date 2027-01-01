// What is told early, what is not asked twice, what a locked part takes, and the other system.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { spawn } from 'node:child_process'
import { bin, startedToy } from './toy.mjs'

const promise = (name, expected) => `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('${name}', () => { expect(price(4)).toBe(${expected}) })
`
const moody = (name, file) => `import { existsSync } from 'node:fs'
import { expect, it } from 'vitest'
it('${name}', () => { expect(existsSync(${JSON.stringify(file)})).toBe(false) })
`
const set = (lead, more) => {
  const settings = join(lead.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), ...more }))
  lead.fine('settings', settings)
}

test('a quick run asks the own checks of what changed too, and only of that', (t) => {
  const lead = startedToy(t)
  set(lead, { partless: [] })
  const builder = lead.place('one', 'builder', 'price')
  assert.doesNotMatch(builder.fine('quick', 'price/'), /no tabs/, 'nothing changed')
  builder.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  const red = builder.gut('quick', 'price/')
  assert.equal(red.ok, false)
  assert.match(red.out, /ok {2}1 files[^]*red checks: no tabs/)
  assert.match(red.out, /NO {2}no tabs \([^]*a tab/)
  builder.change('src/price.ts', 'return\tsum\n', 'return 0 + sum\n')
  builder.write('src/new.ts', 'export const NEW = 1\n')
  const homeless = builder.fine('quick', 'price/')
  assert.match(homeless, /in no part[^]*src\/new\.ts/, 'said, and not red: only the lead can mend it')
  assert.match(homeless, /ok {2}no tabs/)
})

test('a red quick check is not asked again on the same files, unless somebody insists', (t) => {
  const lead = startedToy(t)
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  assert.match(lead.gut('land', 'a tab').out, /NO {2}no tabs \(/)
  assert.match(lead.read('.gut/reds.txt'), /no promise was asked/)
  const again = lead.gut('land', 'a tab')
  assert.equal(again.ok, false)
  assert.match(again.out, /still red[^]*no tabs: a tab[^]*red checks: no tabs/)
  assert.doesNotMatch(again.out, /(ok|NO) {2}(types|no tabs) \(/)
  assert.match(lead.gut('land', 'a tab', '--again').out, /NO {2}no tabs \(/)
  set(lead, { checks: [] })
  assert.match(lead.fine('land', 'a tab'), /landed as/, 'other settings are another question')
})

test('a red promise is asked first on the same files, and the rest only when it is green', (t) => {
  const lead = startedToy(t)
  const mood = join(lead.base, 'bad-day').replaceAll('\\', '/')
  writeFileSync(mood, '')
  lead.write('promises/price/moody.test.ts', moody('is red on a bad day', mood))
  lead.write('promises/price/four.test.ts', promise('four hours are eight', 8))
  assert.match(lead.gut('land', 'two').out, /NO {2}promises/)
  const again = lead.gut('land', 'two')
  assert.equal(again.ok, false)
  assert.match(again.out, /NO {2}red last time[^]*the others were not asked[^]*red in 1 files:\n {2}promises\/price\/moody/)
  assert.doesNotMatch(again.out, /(ok|NO) {2}promises \(/)
  assert.match(lead.read('.gut/reds.txt'), /is red on a bad day/)
  rmSync(mood)
  assert.match(lead.fine('land', 'two'), /ok {2}red last time[^]*red by itself[^]*ok {2}promises \([^]*landed as/)
  // A green ends what was red before, and a red what was green.
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  lead.fine('try', 'price')
  writeFileSync(mood, '')
  assert.match(lead.gut('try', 'price', '--again').out, /is red on a bad day/)
  assert.match(lead.gut('land', 'the name', '--part', 'price').out, /is red on a bad day/, 'the older green does not count')
  rmSync(mood)
  lead.fine('try', 'price', '--again')
  assert.doesNotMatch(lead.fine('land', 'the name', '--part', 'price'), /last time/)
  // Changed files are asked whole, whatever was red before.
  lead.write('promises/price/five.test.ts', promise('four hours are nine', 9))
  lead.gut('land', 'five')
  lead.write('promises/price/five.test.ts', promise('four hours are eight again', 8))
  const mended = lead.fine('land', 'five')
  assert.doesNotMatch(mended, /last time/)
})

test('a run that was stopped leaves no reds of the run before', async (t) => {
  const lead = startedToy(t)
  lead.write('promises/price/nine.test.ts', promise('four hours are nine', 9))
  lead.gut('quick', 'price/nine')
  assert.match(lead.read('.gut/reds.txt'), /four hours are nine/)
  lead.write('promises/price/nine.test.ts', promise('slow', 8).replace('() => {', 'async () => { await new Promise((r) => setTimeout(r, 60_000));'))
  const child = spawn(process.execPath, [bin, 'quick', 'price/nine'], { cwd: lead.root, env: { ...process.env, GUT_OWN: '1', GUT_SLOTS: join(lead.base, 'slots') } })
  const over = new Promise((done) => child.once('exit', done))
  for (let n = 0; n < 300 && lead.read('.gut/reds.txt').includes('nine'); n++) await new Promise((r) => setTimeout(r, 100))
  child.kill()
  await over
  assert.match(lead.read('.gut/reds.txt'), /^this run has not ended, or was stopped/)
})

test('a locked part is opened for one landing and is locked again, whatever happens', (t) => {
  const lead = startedToy(t)
  lead.fine('lock', 'price')
  lead.write('promises/price/four.test.ts', promise('four hours are eight', 8))
  assert.match(lead.gut('land', 'four').out, /changed after the lock; [^\n]*--opens price/)
  assert.match(lead.gut('land', 'four', '--opens', 'tax').out, /tax is not locked; locked now: price/)
  const builder = lead.place('one', 'builder', 'price')
  assert.match(builder.gut('land', 'x', '--no-guesses', '--opens', 'price').out, /only the lead opens/)
  assert.match(lead.fine('land', 'four', '--opens', 'price'), /price are locked again[^]*landed as/)
  const words = lead.clone.git('log', '-1', '--format=%B', 'day')
  assert.match(words, /^four\n[^]*Opened: price/)
  // Tried with the part opened, landed without saying so.
  lead.write('promises/price/six.test.ts', promise('four hours are eight, still', 8))
  lead.fine('try', '--opens', 'price')
  assert.match(lead.gut('land', 'six').out, /changed after the lock/)
  lead.fine('land', 'six', '--opens', 'price')
  // A landing that fails leaves it as it was, and the one that landed is what the lock holds now.
  lead.write('promises/price/five.test.ts', promise('four hours are nine', 9))
  assert.match(lead.gut('land', 'five', '--opens', 'price').out, /four hours are nine/)
  assert.match(lead.gut('try').out, /changed after the lock/)
  rmSync(join(lead.root, 'promises/price/five.test.ts'))
  lead.write('src/name.ts', "export const name = () => 'toy' + ''\n")
  assert.match(lead.fine('land', 'the name'), /landed as/)
})

test('the parts that behave by the system are asked on the other one, and what was not asked is owed', (t) => {
  const lead = startedToy(t)
  const program = join(lead.base, 'far.mjs')
  const answer = (code, words = '') => {
    rmSync(join(lead.base, 'asked'), { force: true })
    writeFileSync(program, `import { appendFileSync } from 'node:fs'
appendFileSync(${JSON.stringify(join(lead.base, 'asked'))}, process.argv.slice(2).join(' '))
console.log(${JSON.stringify(words)})
${code === null ? 'setInterval(() => {}, 1000)' : `process.exit(${code})`}
`)
  }
  const asked = () => (existsSync(join(lead.base, 'asked')) ? readFileSync(join(lead.base, 'asked'), 'utf8') : '')
  const change = (n) => lead.write('src/rate.ts', `export const RATE = ${n} - ${n - 2}\n`)
  const far = { name: 'Moon', run: [program], parts: ['price'], red: 'MOON RED' }
  set(lead, { far })
  answer(0)
  lead.write('src/tax.ts', lead.read('src/tax.ts').replace('sum + ', '0 + sum + '))
  assert.doesNotMatch(lead.fine('land', 'tax'), /Moon/)
  assert.equal(asked(), '', 'tax is the same on every system')
  change(5)
  assert.match(lead.fine('land', 'green'), /ok {2}Moon[^]*landed as/)
  assert.equal(asked(), 'promises/price/price.test.ts')

  change(6)
  answer(1, 'MOON RED: dust')
  const red = lead.gut('land', 'red there')
  assert.equal(red.ok, false)
  assert.match(red.out, /NO {2}Moon[^]*dust[^]*red checks: Moon/)
  assert.match(lead.gut('land', 'red there').out, /still red on Moon/)
  answer(0)
  assert.match(lead.fine('land', 'red there'), /landed as/)

  // Green here, then landed: only the other system is left to ask.
  change(7)
  lead.fine('try')
  assert.equal(asked(), 'promises/price/price.test.ts', 'from the landing before: a try asks nobody else')
  answer(75, 'busy')
  assert.match(lead.fine('land', 'busy there'), /green already[^]*-- {2}Moon[^]*busy[^]*1 promise files were never asked on Moon[^]*landed as/)
  assert.match(lead.clone.git('log', '-1', '--format=%B', 'day'), /Not asked on Moon: busy/)
  assert.match(lead.gut('status').out, /never asked on Moon/)
  assert.match(lead.gut('far').out, /still not asked on Moon/)
  answer(0)
  lead.fine('far')
  assert.match(lead.fine('far'), /nothing is owed/)

  // Only what has landed is paid back, by a folder that stands on it.
  const old = lead.place('old', 'lead')
  answer(75, 'busy')
  lead.write('promises/price/new.test.ts', promise('four hours are eight', 8))
  lead.fine('land', 'new and owed')
  answer(0)
  assert.match(old.gut('far').out, /not exactly what landed last/)
  lead.write('src/name.ts', "export const name = () => 'to' + 'y'\n")
  assert.match(lead.gut('far').out, /not exactly what landed last/)
  lead.write('src/name.ts', "export const name = () => 'toy'\n")
  assert.match(lead.fine('far'), /ok {2}Moon/)
  assert.match(asked(), /new\.test\.ts/)

  // One that breaks, is missing or never ends is no answer, and never a red.
  for (const [n, how] of [[8, () => answer(1, 'a crash')], [9, () => rmSync(program)], [10, () => (answer(null), set(lead, { far: { ...far, minutes: 0.05 } }))]]) {
    change(n)
    how()
    assert.match(lead.fine('land', `no answer ${n}`), /-- {2}Moon[^]*landed as/)
  }
})

test('promises that wait for their part are not asked on the other system, the green ones beside them are', (t) => {
  const lead = startedToy(t)
  const asked = join(lead.base, 'asked')
  const program = join(lead.base, 'far.mjs')
  writeFileSync(program, `import { writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(asked)}, process.argv.slice(2).join(' '))
const isRed = process.argv.some((one) => one.includes('nine'))
console.log(isRed ? 'MOON RED' : 'fine')
process.exit(isRed ? 1 : 0)
`)
  set(lead, { far: { name: 'Moon', run: [program], parts: ['price'], red: 'MOON RED' } })
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/nine.test.ts', promise('four hours are nine', 9))
  assert.match(writer.fine('land', 'nine', '--until-built', 'nine is new'), /1 promises of price wait[^]*ok {2}Moon[^]*landed as/)
  assert.equal(readFileSync(asked, 'utf8'), 'promises/price/price.test.ts')
  lead.fine('take')
  lead.write('src/rate.ts', 'export const RATE = 1 + 1\n')
  assert.match(lead.fine('land', 'the rate'), /ok {2}Moon[^]*landed as/)
})

test('a landing that was overtaken owes the other system both changes together', async (t) => {
  const lead = startedToy(t)
  const [begun, go, program] = ['begun', 'go', 'far.mjs'].map((name) => join(lead.base, name))
  writeFileSync(program, `import { existsSync, writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(begun)}, '')
const wait = setInterval(() => existsSync(${JSON.stringify(go)}) && process.exit(0), 50)
`)
  set(lead, { far: { name: 'Moon', run: [program], parts: ['price'] } })
  const other = lead.place('other', 'lead')
  lead.write('src/rate.ts', 'export const RATE = 1 + 1\n')
  const first = lead.later('land', 'the rate')
  for (let n = 0; n < 600 && !existsSync(begun); n++) await new Promise((r) => setTimeout(r, 100))
  other.write('src/name.ts', "export const name = () => 'to' + 'y'\n")
  other.fine('land', 'the name')
  writeFileSync(go, '')
  const { ok, out } = await first
  assert.equal(ok, true, out)
  assert.match(out, /ok {2}Moon[^]*another change landed first[^]*1 promise files were never asked on Moon[^]*landed as/)
  assert.match(lead.clone.git('log', '-1', '--format=%B', 'day'), /Not asked on Moon: another landing came first/)
})

test('a program that ended is an answer, whatever it left running; two notes of what is owed never meet', async (t) => {
  const { runNode } = await import('../lib/checks.mjs')
  const { owed } = await import('../lib/far.mjs')
  const base = mkdtempSync(join(tmpdir(), 'gut-toy-'))
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }))
  const program = join(base, 'leaves.mjs')
  writeFileSync(program, `import { spawn } from 'node:child_process'
spawn(process.execPath, ['-e', 'setTimeout(() => {}, 12000)'], { stdio: 'inherit', detached: true, windowsHide: true }).unref()
console.log('done')
process.exit(0)
`)
  const since = Date.now()
  const { code } = await runNode([program], { cwd: base, late: 60_000 })
  assert.equal(code, 0)
  assert.ok(Date.now() - since < 10_000)
  const store = { at: (...more) => join(base, 'store', ...more) }
  const one = owed(store).add(['a', 'b'])
  one.landed('v1')
  const seen = owed(store).all()
  await new Promise((r) => setTimeout(r, 5))
  owed(store).add(['a']).landed('v2')
  owed(store).clear(seen)
  assert.deepEqual(owed(store).all().map(({ file, version }) => [file, version]), [['a', 'v2']])
})
