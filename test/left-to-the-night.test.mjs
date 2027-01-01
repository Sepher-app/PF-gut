// Where `trains` is set, a landing asks its own part and leaves the other parts to `gut night`.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

/** What `gut night` says when something is red. */
function redNight(lead) {
  const { ok, out } = lead.gut('night')
  assert.equal(ok, false, out)
  assert.match(out, /^night \w+: RED/m)
  return out
}

test('a landing asks its own part; the night finds what it broke elsewhere and names it, and that excuses nobody', (t) => {
  const lead = startedToy(t)
  const settings = join(lead.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), trains: true, nightOn: 'here' }))
  lead.fine('settings', settings)
  const other = lead.place('other', 'lead')
  const tax = lead.place('tax', 'builder', 'tax')
  const price = lead.place('price', 'builder', 'price')
  assert.equal(tax.gut('night').ok, false, 'only in a folder of the lead')
  assert.match(other.fine('night'), /^night \w+: green, 2 files/m)

  assert.match(tax.fine('quick', 'tax/', '--only', '.'), /ok  1 files/)
  tax.change('src/rate.ts', 'RATE = 2', 'RATE = 3')
  assert.match(tax.gut('try', '--reach').out, /not green/)
  assert.match(tax.fine('land', 'a new rate', '--no-guesses'), /1 files of other parts are left to the night[^]*landed as/)
  const broke = lead.clone.git('rev-parse', 'day')
  const isNamed = (out) => {
    assert.match(out, /a price is two/)
    const named = [...out.matchAll(/broken by (\w+)/g)].map(([, one]) => lead.clone.git('rev-parse', one))
    assert.deepEqual(named, [broke], out)
  }
  isNamed(redNight(other))

  price.fine('take')
  price.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  const held = price.gut('land', 'the same price', '--no-guesses')
  assert.equal(held.ok, false, 'a red is a red, whoever broke it')
  assert.match(held.out, /a price is two/)
  assert.doesNotMatch(held.out, /red as expected|landed as/)
  assert.doesNotMatch(price.gut('status', 'price').out, /\[x\] its promises are green/, 'and not told as green')
  // Another landing since, which does not reach it: the next night still names the one that broke it.
  tax.fine('take')
  tax.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  tax.fine('land', 'the same tax', '--no-guesses')
  isNamed(redNight(other))

  tax.change('src/rate.ts', 'RATE = 3', 'RATE = 4 / 2')
  tax.fine('land', 'the old rate', '--no-guesses')
  assert.match(other.fine('night'), /^night \w+: green, 2 files/m)

  price.fine('take')
  price.fine('land', 'the same price', '--no-guesses')
  price.change('src/price.ts', 'return 0 + sum\n', 'return sum\n')
  price.fine('try')
  tax.fine('take')
  tax.change('src/tax.ts', '/ (10 * 10)', '/ 100')
  tax.fine('land', 'tax', '--no-guesses')
  assert.match(price.fine('land', 'price', '--no-guesses'), /the night asks both changes together|green already/, 'overtaken, and not run again')
})

test('a night that starts late names who broke what before it, and until then a landing says that none has run', (t) => {
  const lead = startedToy(t)
  const settings = join(lead.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), trains: true, nightOn: 'here' }))
  lead.fine('settings', settings)
  // As in a clone whose day began before gut knew of nights.
  for (const name of ['night.json', 'train.json']) rmSync(join(lead.clone.root, '.git', 'gut', name), { force: true })
  const tax = lead.place('tax', 'builder', 'tax')
  tax.change('src/rate.ts', 'RATE = 2', 'RATE = 3')
  assert.match(tax.fine('land', 'a new rate', '--no-guesses'), /1 files of other parts are left to the night, and NO NIGHT HAS RUN HERE: 0 landings/)
  const broke = lead.clone.git('rev-parse', 'day')
  tax.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  assert.match(tax.fine('land', 'the same tax', '--no-guesses'), /NO NIGHT HAS RUN HERE: 1 landings before/)
  const other = lead.place('other', 'lead')
  for (const when of ['the first night', 'nothing landed since, and it is as red']) {
    const named = [...redNight(other).matchAll(/broken by (\w+)/g)].map(([, one]) => lead.clone.git('rev-parse', one))
    assert.deepEqual(named, [broke], when)
  }
  tax.change('src/tax.ts', '/ (10 * 10)', '/ 100')
  assert.doesNotMatch(tax.fine('land', 'tax', '--no-guesses'), /NO NIGHT|landings behind/)
  tax.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  assert.match(tax.fine('land', 'tax again', '--no-guesses'), /it is 1 landings behind/)
})

test('a landing also asks the promises of other parts that list or read what changed', (t) => {
  const lead = startedToy(t)
  const settings = join(lead.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), trains: true }))
  lead.fine('settings', settings)
  lead.write('promises/price/count.test.ts', "import { readdirSync } from 'node:fs'\nimport { expect, it } from 'vitest'\nit('there are four files', () => { expect(readdirSync('src').length).toBe(4) })\n")
  lead.fine('land', 'files are counted')
  lead.write('src/more.ts', 'export const more = 1\n')
  lead.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  const out = lead.gut('land', 'one more file').out
  assert.match(out, /asked here: tax[^]*asked too, for they list or read what changed: price\/count\.test\.ts[^]*not green[^]*red in 1 files:\n {2}promises\/price\/count/)
})

test('a landing that names no part is asked by the parts its files belong to, never by everybody it reaches', (t) => {
  const lead = startedToy(t)
  const settings = join(lead.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), trains: true }))
  lead.fine('settings', settings)
  const free = lead.place('free', 'lead')
  free.change('src/rate.ts', 'RATE = 2', 'RATE = 4 / 2')
  assert.match(free.fine('land', 'the same rate, by nobody in particular', '--no-guesses'), /asked here: price\n[^]*1 promises in 1 files[^]*landed as/)
  free.change('packages/shared/index.ts', 'TAX = 10', 'TAX = 20 / 2')
  assert.match(free.fine('land', 'the same tax', '--no-guesses'), /no part owns these files[^]*1 files of other parts are left to the night[^]*landed as/)
  free.change('src/tax.ts', '/ 100', '/ 50')
  assert.match(free.gut('land', 'a wrong tax', '--no-guesses').out, /asked here: tax[^]*not green/, 'its own part still says no')
})

test('a landing waits, before its tests, for an earlier one that changes the same file, and for no other', async (t) => {
  const lead = startedToy(t)
  const tax = lead.place('tax', 'builder', 'tax')
  const folder = join(lead.clone.root, '.git', 'gut', 'landing')
  mkdirSync(folder, { recursive: true })
  const claim = (files) => writeFileSync(join(folder, `${process.pid}.json`), JSON.stringify({ pid: process.pid, since: 1, root: '/other', files }))
  claim(['src/price.ts'])
  tax.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  assert.doesNotMatch(tax.fine('land', 'tax', '--no-guesses'), /waiting for it/)
  claim(['src/tax.ts'])
  tax.change('src/tax.ts', '/ (10 * 10)', '/ 100')
  const landing = tax.later('land', 'tax again', '--no-guesses')
  assert.equal(await Promise.race([landing, new Promise((done) => setTimeout(done, 15_000, 'waits'))]), 'waits')
  rmSync(join(folder, `${process.pid}.json`))
  assert.match((await landing).out, /other is landing a file you change too \(src\/tax\.ts\)[^]*landed as/)
  assert.deepEqual(readdirSync(folder), [], 'nobody left behind')
  // Its owner died and the number belongs to a program that lives: nobody waits for that.
  claim(['src/tax.ts'])
  const long = new Date(Date.now() - 20 * 60_000)
  utimesSync(join(folder, `${process.pid}.json`), long, long)
  tax.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  assert.doesNotMatch(tax.fine('land', 'tax once more', '--no-guesses'), /waiting for it/)
})
