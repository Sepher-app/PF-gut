import assert from 'node:assert/strict'
import test from 'node:test'
import { startedToy } from './toy.mjs'

const counted = (out) => /\((\d+) checks/.exec(out)?.[1]

test('only what a change reaches runs', (t) => {
  const lead = startedToy(t)
  const reached = (change) => {
    change()
    return counted(lead.fine('land', 'next'))
  }
  assert.equal(reached(() => lead.change('src/name.ts', "'toy'", "'to' + 'y'")), '1')
  // The promise and the hidden test of the lead both run the price.
  assert.equal(reached(() => lead.change('src/price.ts', 'LEAST = 5', 'LEAST = 4 + 1')), '2')
  assert.equal(reached(() => lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')), '2')
  assert.equal(reached(() => lead.change('packages/shared/index.ts', '10', '5 + 5')), '1')
  assert.equal(reached(() => lead.change('data/words.txt', 'hello', 'hello you')), '1')
  assert.equal(reached(() => lead.change('package.json', '"toy"', '"toy2"')), '5')
  assert.equal(reached(() => lead.write('notes.md', 'words')), '0')
})

test('a changed constant and a changed data file turn their tests red', (t) => {
  const lead = startedToy(t)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 3')
  assert.equal(lead.gut('try').ok, false)
  lead.change('src/rate.ts', 'RATE = 3', 'RATE = 2')
  lead.change('data/words.txt', 'hello', 'bye')
  assert.equal(lead.gut('try').ok, false)
})

test('a test that starts a program runs on every change of code', (t) => {
  const lead = startedToy(t)
  lead.write(
    'test/starts.test.ts',
    `import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'
it('starts node', () => { expect(String(execFileSync(process.execPath, ['-p', '1']))).toContain('1') })
`,
  )
  lead.fine('land', 'a test that starts a program')
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  assert.equal(counted(lead.fine('try')), '2')
})

test('code no test loads is named', (t) => {
  const lead = startedToy(t)
  lead.write('src/lonely.ts', 'export const lonely = 1\n')
  lead.fine('land', 'a file nobody uses')
  lead.change('src/lonely.ts', '= 1', '= 2')
  assert.match(lead.fine('try'), /no promise or test here loads src\/lonely.ts/)
})

test("wrong types are not green, nor is a red check of the project's own", (t) => {
  const lead = startedToy(t)
  lead.change('src/name.ts', "() => 'toy'", "(): number => 'toy'")
  assert.match(lead.gut('try').out, /NO {2}types/)
  lead.change('src/name.ts', "(): number => 'toy'", "() =>\t'toy'")
  assert.match(lead.gut('try').out, /NO {2}no tabs[^]*a tab/)
})

test('the same files are not checked twice', (t) => {
  const lead = startedToy(t)
  lead.change('src/price.ts', 'hours * RATE', 'RATE * hours')
  lead.fine('try')
  assert.match(lead.fine('land', 'turned'), /green already/)
  lead.change('src/price.ts', 'RATE * hours', 'RATE + hours')
  assert.match(lead.gut('land', '--help').out, /say why/, 'a flag is no reason')
  assert.equal(lead.gut('land', 'wrong').ok, false)
})

test('a builder can change neither the promises nor the lock', (t) => {
  const lead = startedToy(t)
  lead.fine('lock', 'price')
  const builder = lead.place('one', 'builder', 'price')
  assert.equal(builder.gut('lock', 'price').ok, false)
  builder.change('promises/price/price.test.ts', 'h < 50', 'h < 1')
  assert.match(builder.gut('land', 'an easier promise', '--no-guesses').out, /never changes them/)
})

test('a promise changed after the lock is refused until it is locked again', (t) => {
  const lead = startedToy(t)
  lead.fine('lock', 'price')
  lead.change('promises/price/price.test.ts', 'h < 50', 'h < 60')
  assert.match(lead.gut('try').out, /promises of price were changed after the lock/)
  lead.fine('lock', 'price')
  const builder = lead.place('two', 'builder', 'price')
  builder.change('src/price.ts', 'hours * RATE', 'RATE * hours')
  assert.match(builder.fine('land', 'turned', '--no-guesses'), /landed as/, 'a lock that has not landed stops nobody else')
  lead.fine('land', 'a harder promise')
  assert.match(lead.gut('status', 'price').out, /price, locked/)
})

test('another landing in between: what it cannot have touched is not run again, what it may have is', { timeout: 240_000 }, async (t) => {
  const lead = startedToy(t)
  const race = async (name, long, meanwhile) => {
    const writer = lead.place(name, 'promises', 'price')
    writer.write(
      `promises/price/${name}.test.ts`,
      `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('${name}: three hours are six', async () => {
  await new Promise((r) => setTimeout(r, ${long}))
  expect(price(3)).toBe(6)
}, 60_000)
`,
    )
    const landing = writer.later('land', name)
    await new Promise((r) => setTimeout(r, 1500))
    meanwhile()
    const { ok, out } = await landing
    assert.match(out, /another change landed first/)
    return { ok, out }
  }
  const apart = await race('apart', 9_000, () => {
    lead.change('src/name.ts', "'toy'", "'to' + 'y'")
    lead.fine('land', 'a name')
  })
  assert.equal(apart.ok, true, apart.out)
  assert.match(apart.out, /0 of 2 files again/)
  assert.match(lead.fine('take'), /apart\.test\.ts/)
  assert.match(lead.read('src/name.ts'), /'to' \+ 'y'/)
  const same = await race('same', 35_000, () => {
    lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
    lead.fine('land', 'a rate')
  })
  assert.equal(same.ok, true, same.out)
  assert.match(same.out, /3 of 3 files again/)
})

test('what a try found green is not run again by the landing, except what came in between can reach it', (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/four.test.ts', `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('four hours are eight', () => { expect(price(4)).toBe(8) })
`)
  writer.fine('try', 'price')
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  lead.fine('land', 'a name')
  const apart = writer.fine('land', 'four')
  assert.match(apart, /0 of 2 files again[^]*landed as/)
  assert.doesNotMatch(apart, /promises \(/)

  writer.write('promises/price/five.test.ts', `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('five hours are ten', () => { expect(price(5)).toBe(10) })
`)
  writer.fine('try', 'price')
  writer.write('promises/price/five.test.ts', `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('five hours are eleven', () => { expect(price(5)).toBe(11) })
`)
  assert.equal(writer.gut('land', 'five').ok, false, 'other files than the ones tried')
  assert.match(writer.fine('try', 'price', '--until-built', 'eleven'), /1 promises of price wait/)
  assert.equal(writer.gut('land', 'five').ok, false, 'a red is said at the landing too')
  assert.match(writer.fine('land', 'five', '--until-built', 'eleven'), /green already[^]*landed as/)
  assert.match(lead.gut('status', 'price').out, /1 promises wait until it is built/)
})
