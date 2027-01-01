// The road of one part: attack, empty files, exam, old beside new, a reader, the list of what is missing.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { makeToy, startedToy } from './toy.mjs'

test('wrong versions are kept, shown to the promises, and close when a promise notices them', (t) => {
  const lead = startedToy(t)
  const attacker = lead.place('attack', 'attacker', 'price')
  attacker.change('src/price.ts', 'return sum\n', 'return hours > 60 ? 0 : sum\n')
  assert.match(attacker.fine('wrong', 'long work is free'), /kept as 1/)
  assert.doesNotMatch(attacker.read('src/price.ts'), /60/, 'the right code is back')
  attacker.change('src/price.ts', 'LEAST = 5', 'LEAST = 4')
  attacker.fine('wrong', 'the least is four')
  const first = attacker.gut('wrongs')
  assert.equal(first.ok, false)
  assert.match(first.out, /2 wrong versions: 1 noticed, 1 got through[^]*long work is free/)
  attacker.change('promises/price/price.test.ts', 'h < 50', 'h < 90')
  assert.match(attacker.fine('wrongs'), /2 noticed, 0 got through/)
  attacker.fine('land', 'longer work is asked about')
  attacker.change('src/price.ts', 'return sum\n', 'return hours > 95 ? 0 : sum\n')
  attacker.fine('wrong', 'very long work is free')
  attacker.gut('wrongs')
  attacker.fine('harmless', 'price', 'w3', 'nobody works that long')
  assert.match(attacker.fine('wrongs'), /1 harmless/)
})

test('a wrong version of a program that starts from the disk is noticed, and never stays in the folder', { timeout: 120_000 }, (t) => {
  const clone = makeToy(t)
  clone.write('src/say.mjs', "console.log('hello')\n")
  clone.write('promises/say/say.test.ts', `import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'
it('says hello', () => { expect(execFileSync(process.execPath, ['src/say.mjs'], { encoding: 'utf8' })).toContain('hello') })
`)
  clone.git('add', '-A')
  clone.git('commit', '-qm', 'a program')
  const settings = join(clone.base, 'gut.json')
  const config = JSON.parse(readFileSync(settings, 'utf8'))
  config.fromDisk = ['src/say.mjs']
  config.parts.say = { code: ['src/say.mjs'], promises: 'say' }
  writeFileSync(settings, JSON.stringify(config))
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  const attacker = clone.lead.place('attack', 'attacker', 'say')
  attacker.change('src/say.mjs', "'hello'", "'bye'")
  attacker.fine('wrong', 'it says bye')
  attacker.change('src/say.mjs', "log('hello')", "log('hello', 1)")
  attacker.fine('wrong', 'it says one more word')
  const shown = attacker.gut('wrongs')
  assert.match(shown.out, /2 wrong versions: 1 noticed, 1 got through[^]*one more word/)
  assert.match(attacker.read('src/say.mjs'), /^console\.log\('hello'\)/)
  // Killed in the middle: the next command puts the right code back.
  const tree = clone.git('rev-parse', 'day^{tree}')
  const note = join(attacker.root, '.gut', 'wrong-in.json')
  writeFileSync(note, JSON.stringify({ tree, files: ['src/say.mjs'] }))
  attacker.change('src/say.mjs', "'hello'", "'bye'")
  assert.match(attacker.gut('try').out, /wait for gut wrongs/)
  const long = new Date(Date.now() - 10 * 60_000)
  utimesSync(note, long, long)
  assert.match(attacker.gut('try').out, /the right code is back/)
  assert.match(attacker.read('src/say.mjs'), /'hello'/)
  assert.equal(existsSync(note), false)
})

test('a red of the wrong version before says nothing about the next one', (t) => {
  const lead = startedToy(t)
  const settings = join(lead.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), slots: 1 })) // one runner tries them all
  lead.fine('settings', settings)
  lead.write('promises/price/second.test.ts', `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('seventy hours are 140', () => { expect(price(70)).toBe(140) })
`)
  lead.fine('land', 'long work')
  const attacker = lead.place('attack', 'attacker', 'price')
  attacker.change('src/price.ts', 'return sum\n', 'return hours === 70 ? 0 : sum\n')
  attacker.fine('wrong', 'only the second file sees it')
  attacker.change('src/price.ts', 'LEAST = 5', 'LEAST = 4')
  attacker.fine('wrong', 'only the first file sees it')
  attacker.change('src/price.ts', 'return sum\n', 'return hours === 80 ? 0 : sum\n')
  attacker.fine('wrong', 'nobody sees it')
  assert.match(attacker.gut('wrongs').out, /3 wrong versions: 2 noticed, 1 got through[^]*nobody sees it/)
})

test('noticed on older code is not noticed on new code, and a reader cannot sign for what came after', (t) => {
  const lead = startedToy(t)
  const mark = (step) => lead.gut('status', 'price').out.split('\n').find((l) => l.includes(step))
  const attacker = lead.place('attack', 'attacker', 'price')
  const reader = lead.place('read', 'reader', 'price')
  attacker.change('src/price.ts', 'LEAST = 5', 'LEAST = 4')
  attacker.fine('wrong', 'the least is four')
  attacker.fine('wrongs')
  assert.match(mark('wrong versions'), /\[x\]/)
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  lead.fine('land', 'the same sum')
  assert.match(lead.fine('wrongs', 'price'), /1 were noticed on an older version/)
  assert.doesNotMatch(mark('wrong versions'), /\[x\]/)
  assert.doesNotMatch(lead.fine('wrongs', 'price', '--again'), /older version/)
  assert.match(mark('wrong versions'), /\[x\]/)
  assert.match(reader.gut('read', 'nothing wrong').out, /changed since your place was made/)
  assert.doesNotMatch(mark('has read it'), /\[x\]/)
  reader.fine('read', 'nothing wrong', '--at', 'day')
  assert.match(mark('has read it'), /\[x\]/)
})

test('faults: found where a promise is weak, named, and gone when it is mended', (t) => {
  const lead = startedToy(t)
  const few = lead.gut('faults', 'price', '--some', '2').out
  assert.match(few, /2 of the \d+ faults that can be planted/)
  assert.match(few, /^2 faults planted/m)
  const full = lead.gut('faults', 'price').out
  // A sum of exactly five gives five either way, so nobody could ever notice that one.
  assert.match(full, /, 1 not noticed/)
  lead.fine('harmless', 'price', /^\s+(\d+)\. .*<=/m.exec(full)[1], 'five either way')
  lead.fine('faults', 'price')
  lead.change('promises/price/price.test.ts', 'expect(price(h)).toBe(Math.max(5, h * 2))', 'expect(price(h)).toBeGreaterThan(0)')
  const weak = lead.gut('faults', 'price')
  assert.equal(weak.ok, false)
  assert.match(weak.out, /src\/price.ts:\d+/)
  lead.change('promises/price/price.test.ts', 'expect(price(h)).toBeGreaterThan(0)', 'expect(price(h)).toBe(Math.max(5, h * 2))')
  lead.fine('faults', 'price', '--missed')
})

test('a promise that turns red by itself now and then has noticed nothing', (t) => {
  const lead = startedToy(t)
  const attacker = lead.place('attack', 'attacker', 'price')
  attacker.change('src/price.ts', 'return sum\n', 'return hours > 60 ? 0 : sum\n')
  attacker.fine('wrong', 'long work is free')
  // Green, red once, green: what a full computer does to a promise. Its first run is the one on the right code.
  attacker.write('promises/price/shaky.test.ts', `import { appendFileSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
it('is red the second time', () => {
  appendFileSync('.gut/times.txt', 'x')
  expect(readFileSync('.gut/times.txt', 'utf8')).not.toBe('xx')
})
`)
  assert.match(attacker.gut('wrongs').out, /0 noticed, 1 got through/)
  assert.match(attacker.read('.gut/times.txt'), /^x{3,}$/, 'the promise was asked, turned red and was asked again')
})

test('a fault that never ends counts as noticed', { timeout: 120_000 }, (t) => {
  const lead = startedToy(t)
  lead.write('src/price.ts', `import { RATE } from './rate'
export function price(hours: number): number {
  let sum = 0
  let left = hours
  while (left > 0) {
    sum += RATE
    left = left - 1
  }
  return sum < 5 ? 5 : sum
}
`)
  lead.fine('land', 'a loop')
  assert.match(lead.gut('faults', 'price').out, /faults planted/)
})

test('a builder gets the names without the insides, and the exam judges what it made', (t) => {
  const lead = startedToy(t)
  lead.write('src/tax.ts', "import { TAX } from '@toy/shared'\nexport const withTax = (sum: number) => sum + (sum * TAX) / 100\nexport function both(n: number) { return { n, words: ['a'] } }\n")
  lead.write('src/uses-tax.ts', "import { both, withTax } from './tax'\nexport const a: number = withTax(1)\nexport const b: string[] = both(1).words\n")
  lead.fine('land', 'types nobody wrote down')
  const other = lead.place('build-tax', 'builder', 'tax', '--empty')
  assert.match(other.read('src/tax.ts'), /withTax: \(sum: number\) => number = [^]*both\(n: number\)\s*: \{/)
  assert.match(other.gut('try').out, /ok {2}types/, 'the rest still fits')
  const builder = lead.place('build', 'builder', 'price', '--empty')
  const empty = builder.read('src/price.ts')
  assert.match(empty, /export function price\(hours: number\): number \{[^]*not built/)
  assert.doesNotMatch(empty, /LEAST|RATE/)
  assert.equal(builder.gut('try').ok, false)
  builder.write('src/price.ts', 'export function price(hours: number): number {\n  return hours > 60 ? 0 : Math.max(5, hours * 2)\n}\n')
  builder.fine('try')
  assert.equal(builder.gut('exam').ok, false, 'a builder does not see the exam')
  const exam = lead.gut('exam', builder.root)
  assert.equal(exam.ok, false)
  assert.match(exam.out, /a hundred hours are 200/)
  builder.change('src/price.ts', 'hours > 60 ? 0 : ', '')
  lead.fine('exam', builder.root)
})

test('old beside new: green when alike, else the first step that differs', (t) => {
  const lead = startedToy(t)
  lead.change('src/price.ts', 'hours * RATE', 'RATE * hours')
  assert.match(lead.fine('beside', 'price', '--count', '80'), /80 histories, 160 steps, 0 differ/)
  lead.change('src/price.ts', 'return sum\n', 'return hours > 60 ? 0 : sum\n')
  const apart = lead.gut('beside', 'price', '--count', '80')
  assert.equal(apart.ok, false)
  assert.match(apart.out, /19 differ[^]*history 61, step 2: price[^]*old 122[^]*new 0/)
})

test("a reader's test counts only when it is red", (t) => {
  const reader = startedToy(t).place('read', 'reader', 'price')
  const promise = (n) => `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('ten hours', () => { expect(price(10)).toBe(${n}) })
`
  reader.write('promises/price/found.test.ts', promise(20))
  assert.match(reader.gut('found', 'nobody').out, /shows no fault/)
  reader.write('promises/price/found.test.ts', promise(25))
  assert.match(reader.fine('found', 'who works ten hours'), /kept, 1 red/)
  assert.equal(reader.gut('land', 'mine').ok, false)
})

test('the list of a part says what is missing, and what no longer holds', (t) => {
  const lead = startedToy(t)
  const missing = () => lead.gut('status', 'price').out.split('\n').filter((l) => /^\s+\[[^x]\]/.test(l)).length
  assert.equal(missing(), 6)
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  lead.fine('wrong', 'nothing at all', '--part', 'price')
  lead.gut('wrongs', 'price')
  lead.fine('harmless', 'price', 'w1', 'the same sum')
  const none = lead.gut('faults', 'price').out
  lead.fine('harmless', 'price', /^\s+(\d+)\. .*<=/m.exec(none)[1], 'five either way')
  for (const step of [['try', 'price'], ['wrongs', 'price'], ['faults', 'price'], ['exam', 'price'], ['beside', 'price', '--count', '10']]) lead.fine(...step)
  const reader = lead.place('read', 'reader', 'price')
  reader.fine('read', 'nothing wrong')
  assert.equal(missing(), 0, lead.gut('status', 'price').out)
  assert.equal(lead.gut('status', 'price').ok, true)
  lead.change('src/price.ts', 'hours * RATE', 'RATE * hours')
  assert.equal(missing(), 6)
  assert.match(lead.gut('status', 'price').out, /something changed since/)
})

test('promises that today\'s code breaks land and wait by name; the builder of the part lands only when they hold', async (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  const builder = lead.place('builder', 'builder', 'price')
  const other = lead.place('other', 'builder', 'tax')
  writer.write('promises/price/most.test.ts', `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('never over a hundred', () => { expect(price(90)).toBe(100) })
it('three hours are six', () => { expect(price(3)).toBe(6) })
`)
  assert.equal(writer.gut('land', 'a most').ok, false, 'red does not land unsaid')
  assert.match(writer.fine('land', 'a most', '--until-built', 'the most is new'), /1 promises of price wait[^]*landed as/)
  assert.match(lead.gut('status', 'price').out, /1 promises wait until it is built[^]*never over a hundred/)

  other.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  assert.match(other.fine('land', 'tax', '--no-guesses'), /landed as/)
  other.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  assert.match(other.fine('land', 'rate', '--no-guesses'), /1 red as expected/, 'another part is not held up')
  assert.match(other.gut('status', 'tax').out, /\[x\] its promises are green/, 'and is not told as waiting')
  assert.match(lead.gut('faults', 'tax').out, /faults planted/, 'what waits for another part does not stop the planted faults')
  assert.equal(other.gut('beside', 'tax', '--by-hand', 'x').ok, false, 'not for a builder')
  lead.fine('beside', 'tax', '--by-hand', '40 sums, old beside new')
  assert.match(lead.gut('status', 'tax').out, /by hand: 40 sums/)
  other.change('src/rate.ts', 'RATE = 1 + 1', 'RATE = 3')
  assert.equal(other.gut('land', 'rate', '--no-guesses').ok, false, 'a red that nobody named still counts')

  assert.equal(builder.gut('land', 'price', '--no-guesses', '--until-built', 'later').ok, false, 'not for a builder')
  const older = lead.place('older', 'builder', 'tax')
  builder.fine('take')
  builder.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  const red = builder.gut('land', 'price', '--no-guesses')
  assert.equal(red.ok, false)
  assert.match(red.out, /never over a hundred/)
  builder.change('src/price.ts', 'return 0 + sum\n', 'return Math.min(sum, 100)\n')
  // The old exam knows no most; only the promises are asked here.
  assert.match(builder.fine('land', 'price', '--no-guesses'), /landed as/)
  assert.doesNotMatch(lead.gut('status', 'price').out, /promises wait/)
  older.change('src/rate.ts', 'RATE = 1 + 1', 'RATE = 4 / 2')
  assert.match(older.fine('try'), /1 red as expected/, 'in a place from before the build it still waits')
  assert.match(older.read('.gut/reds.txt'), /✗ never over a hundred[^]*expected 180[^]*\n[-+] /, 'every red is kept in full, the expected ones too')
  // Written while the run goes: the page of a part is no test, a code file is.
  const during = async (file) => {
    // Its first answer comes after it has looked at the folder and before the promises have ended.
    let isWritten = false
    const run = await older.heard((out) => {
      if (isWritten || !/^ok /m.test(out)) return
      isWritten = true
      older.write(file, 'export {}\n')
    }, 'try', '--again')
    assert.ok(isWritten)
    return run.out
  }
  assert.match(await during('promises/price/PROMISES.md'), /^green/m)
  assert.match(await during('src/new.ts'), /files changed during the check/)
  writer.fine('take')
  writer.write('promises/tax/more.test.ts', `import { expect, it } from 'vitest'
it('no', () => { expect(1).toBe(2) })
`)
  assert.match(writer.gut('land', 'x', '--until-built', 'x').out, /cannot wait/, 'only its own part')
})

test('a new file in no part is told before the promises run', (t) => {
  const clone = makeToy(t)
  const settings = join(clone.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), partless: [] }))
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  clone.lead.write('src/new.ts', 'export const one = 1\n')
  const tried = clone.lead.gut('try')
  assert.equal(tried.ok, false)
  assert.match(tried.out, /in no part[^]*src\/new\.ts/)
  assert.doesNotMatch(tried.out, /promises \(/)
})
