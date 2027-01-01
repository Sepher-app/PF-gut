// What a landing says and in which order, so that nobody waits for an answer that was there at the start.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

const promise = (name, expected, from = '../../src/price') => `import { expect, it } from 'vitest'
import { price } from '${from}'
it('${name}', () => { expect(price(4)).toBe(${expected}) })
`
const set = (lead, more) => {
  const settings = join(lead.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), ...more }))
  lead.fine('settings', settings)
}
const lastLines = (out, count) => out.trimEnd().split('\n').slice(-count).join('\n')

test('a landing asks the quick checks first, names every red one, and runs no promise', (t) => {
  const lead = startedToy(t)
  const mark = join(lead.base, 'a promise ran').replaceAll('\\', '/')
  lead.write('promises/price/marks.test.ts', `import { writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('three hours are six', () => { writeFileSync('${mark}', ''); expect(price(3)).toBe(6) })
`)
  lead.change('src/price.ts', 'return sum\n', "return\t'sum'\n")
  const { ok, out } = lead.gut('land', 'wrong types and a tab')
  assert.equal(ok, false)
  assert.match(lastLines(out, 2), /no promise was asked[^]*red checks: types, no tabs$/)
  assert.equal(existsSync(mark), false)
  lead.change('src/price.ts', "return\t'sum'\n", 'return sum\n')
  assert.match(lead.fine('land', 'three hours'), /ok {2}types[^]*ok {2}promises[^]*landed as/)
  assert.equal(existsSync(mark), true)
})

test('a refused landing ends with every promise file that was red', (t) => {
  const lead = startedToy(t)
  lead.write('promises/price/four.test.ts', promise('four hours are nine', 9))
  lead.write('promises/tax/five.test.ts', promise('five hours are nine', 9))
  const { ok, out } = lead.gut('land', 'two wrong promises')
  assert.equal(ok, false)
  assert.match(lastLines(out, 3), /^red in 2 files:\n {2}promises\/price\/four\.test\.ts\n {2}promises\/tax\/five\.test\.ts$/)
})

test('a promise that cannot wait, because it stands outside the named part, is told before the others run', (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/tax/four.test.ts', promise('four hours are nine', 9))
  const away = writer.gut('land', 'nine', '--part', 'price', '--until-built', 'nine is new')
  assert.equal(away.ok, false)
  assert.match(away.out, /outside the promises of price[^]*promises\/tax\/four\.test\.ts/)
  assert.doesNotMatch(away.out, /(ok|NO) {2}promises \(/, 'nothing else ran')
  // The part that is named counts, not the one the place was made for.
  assert.match(writer.fine('land', 'nine', '--part', 'tax', '--until-built', 'nine is new'), /1 promises of tax wait[^]*landed as/)
  assert.match(lead.gut('status', 'tax').out, /1 promises wait until it is built/)
  // One that is green needs not wait, wherever it stands.
  writer.write('promises/tax/six.test.ts', promise('four hours are eight', 8))
  writer.write('promises/price/seven.test.ts', promise('four hours are seven', 7))
  assert.match(writer.fine('land', 'seven', '--until-built', 'seven is new'), /1 promises of price wait[^]*landed as/)
})

test('a red the change does not reach never waits: it is red for a reason of its own', (t) => {
  const lead = startedToy(t)
  const mood = join(lead.root, '..', 'bad-day')
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/moody.test.ts', `import { existsSync } from 'node:fs'
import { expect, it } from 'vitest'
it('is red on a bad day', () => { expect(existsSync(${JSON.stringify(mood)})).toBe(false) })
`)
  writer.fine('land', 'moody')
  writeFileSync(mood, '')
  writer.write('promises/price/nine.test.ts', promise('four hours are nine', 9))
  const { ok, out } = writer.gut('land', 'nine', '--until-built', 'nine is new')
  assert.equal(ok, false)
  assert.match(out, /cannot wait for price to be built: is red on a bad day \(promises\/price\/moody\.test\.ts, which your change does not reach\)/)
  rmSync(mood)
  assert.match(writer.fine('land', 'nine', '--until-built', 'nine is new'), /1 promises of price wait[^]*landed as/)
})

test('a quick run says what it left out', (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/nine.test.ts', promise('four hours are nine', 9))
  writer.fine('land', 'nine', '--until-built', 'nine is new')
  const waits = writer.fine('quick', 'price/')
  assert.match(waits, /not the whole answer:\n {2}red and waiting until price is built: four hours are nine \(promises\/price\/nine\.test\.ts\)\n$/)
  const named = writer.fine('quick', 'price/', '--only', 'two for each hour')
  assert.match(named, /not the whole answer:[^]*nothing ran in promises\/price\/nine\.test\.ts/)
  assert.doesNotMatch(writer.fine('quick', 'price/price'), /not the whole answer/)
  writer.write('promises/price/slow.test.ts', promise('slow', 8).replace("() => {", "async () => { await new Promise((r) => setTimeout(r, 60_000));"))
  const slow = writer.gut('quick', 'price/slow', '--late', '0.1')
  assert.equal(slow.ok, false)
  assert.match(slow.out, /not the whole answer:\n {2}no answer within 0\.1 minutes[^\n]*--late/)
})

test('a landing carries one line of co-author, whoever wrote it', (t) => {
  const lead = startedToy(t)
  const line = 'Co-Authored-By: A Model <a@example.test>'
  const lines = () => lead.clone.git('log', '-1', '--format=%B', 'day').split('\n').filter((l) => /^co-authored-by:/i.test(l))
  lead.write('a.md', 'a')
  lead.fine('land', `a page\n\n${line}\nco-authored-by: B <b@example.test>`)
  assert.deepEqual(lines(), [line])
  set(lead, { trailer: 'Co-Authored-By: The Settings <s@example.test>' })
  lead.write('a.md', 'b')
  lead.fine('land', `the page again\n\n${line}`)
  assert.deepEqual(lines(), ['Co-Authored-By: The Settings <s@example.test>'])
  lead.write('a.md', 'c')
  assert.match(lead.gut('land', line).out, /say why/)
})

test('the old tests a change touches and no place runs are named, with how, and never red', (t) => {
  const lead = startedToy(t)
  const old = (name, text) => lead.write(`test/hidden/${name}.test.ts`, text)
  const empty = "import { it } from 'vitest'\nit('is', () => {})\n"
  old('quotes', `${empty}const file = 'price.ts'\n`)
  old('longer', `${empty}const file = "src/price.ts"\n`)
  old('mocks', `${empty.replace("'vitest'", "'vitest'\nimport { vi } from 'vitest'")}vi.mock('../../src/price.js', () => ({}))\n`)
  old('others', `${empty}const words = ['half-price.ts', 'price', 'other/price.ts']\n`)
  lead.fine('land', 'old tests')
  set(lead, { tests: ['test/none'] })
  const builder = lead.place('one', 'builder', 'price')
  assert.equal(existsSync(join(builder.root, 'test/hidden')), false)
  builder.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  const told = /4 old tests touch this change and are not run here[^\n]*\n {2}test\/hidden\/longer\.test\.ts names src\/price\.ts\n {2}test\/hidden\/quotes\.test\.ts names src\/price\.ts\n {2}test\/hidden\/mocks\.test\.ts imports src\/price\.ts\n {2}test\/hidden\/price\.test\.ts imports src\/price\.ts\n/
  assert.match(builder.fine('quick', 'price/'), told)
  assert.match(builder.fine('land', 'the same sum', '--no-guesses'), told)
  lead.fine('take')
  for (let n = 0; n < 9; n++) old(`more${n}`, `${empty}import '../../src/price'\n`)
  const many = lead.fine('land', 'nine more')
  assert.match(many, /9 old tests[^]*more0\.test\.ts changed itself/)
  builder.fine('take')
  builder.change('src/price.ts', 'return 0 + sum\n', 'return sum\n')
  const cut = builder.fine('land', 'the sum', '--no-guesses')
  assert.match(cut, /13 old tests[^]*and 3 more/)
  builder.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  assert.doesNotMatch(builder.fine('land', 'the rate', '--no-guesses'), /old tests/)
})

test("old tests run with the project's own setup files, which the settings for ordinary tests may leave out", (t) => {
  const lead = startedToy(t)
  lead.write('test/setup.ts', 'Object.assign(globalThis, { ready: true })\n')
  lead.write('own.config.ts', "export default { test: { setupFiles: ['test/setup.ts'] } }\n")
  lead.write('test/hidden/ready.test.ts', "import { expect, it } from 'vitest'\nit('is ready', () => { expect(globalThis).toHaveProperty('ready', true) })\n")
  set(lead, { tests: [], vitest: { promises: 'vitest.config.ts', tests: { test: { testTimeout: 9000 } }, exam: 'own.config.ts' } })
  lead.fine('land', 'an old test')
  assert.match(lead.fine('old', 'ready'), /1 files asked/)
})

test('old tests on record are named by the functions they run, and whoever sees them runs those', (t) => {
  const lead = startedToy(t)
  const old = (name, text) => lead.write(`test/hidden/${name}.test.ts`, text)
  lead.write('src/two.ts', 'export function one() { return 1 }\nexport function two() { return 2 }\n')
  lead.write('src/helper.ts', "import { two } from './two'\nexport function four() { return two() * 2 }\n")
  const ask = (name, call, answer) => old(name, `import { expect, it } from 'vitest'\nimport { ${call} } from '../../src/${call === 'four' ? 'helper' : 'two'}'\nit('${name}', () => { expect(${call}()).toBe(${answer}) })\n`)
  ask('ones', 'one', 1)
  ask('twos', 'two', 2)
  ask('fours', 'four', 4)
  old('program', "import { execFileSync } from 'node:child_process'\nimport { it } from 'vitest'\nit('starts', () => { execFileSync(process.execPath, ['-e', '0']) })\n")
  lead.fine('land', 'old tests')
  set(lead, { tests: ['test/none'] })
  assert.match(lead.fine('old', '--record', '--most', '2'), /2 files asked, 3 left out \(--most 2\); 2 of 5 old tests are on record/)
  assert.match(lead.fine('old', '--record'), /5 of 5 old tests are on record/)
  const builder = lead.place('one', 'builder', 'price')
  assert.match(builder.gut('old').out, /a builder does not see the old tests/)
  builder.change('src/two.ts', 'return 2', 'return 1 + 1')
  const out = builder.fine('land', 'two', '--no-guesses')
  assert.match(out, /2 old tests touch this change[^]*fours\.test\.ts runs src\/two\.ts/, 'through a file in between')
  assert.match(out, /twos\.test\.ts runs src\/two\.ts/)
  assert.doesNotMatch(out, /ones\.test/, 'its function did not change')
  assert.match(out, /1 start programs, and what those touch nobody sees/)
  lead.fine('take')
  lead.change('src/two.ts', 'return 1 + 1', 'return 3')
  const red = lead.gut('old')
  assert.equal(red.ok, false)
  assert.match(red.out, /2 files asked;[^]*red in 2 files/)
  assert.match(lead.read('.gut/reds.txt'), /✗ fours[^]*✗ twos|✗ twos[^]*✗ fours/)
})

test('the rules over all files are asked once a landing is through: a red one is said last, and it lands all the same', (t) => {
  const lead = startedToy(t)
  const rule = (name, word) => ({ name, run: ['-e', `const n = require('fs').readdirSync('src').length; if (n > ${word}) { console.log(n + ' files in src'); process.exit(1) }`] })
  set(lead, { after: [rule('few files', 4), rule('any files', 99)] })
  lead.write('promises/price/four.test.ts', promise('four hours are eight', 8))
  const fine = lead.fine('land', 'a promise')
  assert.match(fine, /landed as[^]*ok {2}few files/)
  assert.doesNotMatch(fine, /Mend it/)
  lead.write('src/more.ts', 'export const MORE = 1\n')
  lead.write('src/most.ts', 'export const MOST = 1\n')
  const red = lead.fine('land', 'two files more')
  assert.match(red, /landed as[^]*NO {2}few files[^]*files in src[^]*it landed, but a rule of the project is red[^]*: few files\. Mend it before you push\n$/)
})

test('a check of the project that names no files is asked once, and a red one lands nothing', (t) => {
  const lead = startedToy(t)
  set(lead, { checks: [{ name: 'never', run: ['-e', "console.log('no ' + (process.argv.length - 1)); process.exit(1)"] }] })
  lead.write('promises/price/four.test.ts', promise('four hours are eight', 8))
  const { ok, out } = lead.gut('land', 'a promise')
  assert.equal(ok, false)
  assert.match(out, /NO {2}never[^]*no 0[^]*red checks: never/)
})
