// The folders of a day branch: what stands only in one of them is told before it is lost.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

const MORE = "import { expect, it } from 'vitest'\nimport { price } from '../../src/price'\nit('one hour is five', () => { expect(price(1)).toBe(5) })\n"

test('a landing names the promises that stay in the folder of who wrote them', (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  const other = lead.place('other', 'promises', 'tax')
  writer.write('promises/price/more.test.ts', MORE)
  other.write('promises/tax/more.test.ts', MORE)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 4 / 2')
  const out = lead.fine('land', 'the code alone')
  assert.match(out, /NOT IN THIS LANDING: 1 promise files in .*writer \(promises\): price\/more\.test\.ts/)
  assert.doesNotMatch(out, /tax\/more/, 'another part is not asked about')
  assert.match(out, /landed as \w+ on day: 1 files of code, 0 promise files, 0 others/)
  lead.fine('bring', writer.root)
  // Changed after it was brought: that is no news.
  lead.change('promises/price/more.test.ts', 'one hour', 'a single hour')
  lead.change('src/rate.ts', 'RATE = 4 / 2', 'RATE = 2')
  const both = lead.fine('land', 'both')
  assert.doesNotMatch(both, /NOT IN THIS LANDING/)
  assert.match(both, /1 files of code, 1 promise files \(1 new\), 0 others/)
})

test('every folder is told with what it holds, and only an empty one is cleared', (t) => {
  const lead = startedToy(t)
  const empty = lead.place('empty', 'reader', 'price')
  const full = lead.place('full', 'promises', 'price')
  const fresh = lead.place('fresh', 'builder', 'tax')
  full.write('promises/price/more.test.ts', MORE)
  // Made by an older gut, which wrote nothing down.
  rmSync(join(lead.clone.root, '.git', 'gut', 'places'), { recursive: true })
  const long = new Date(Date.now() - 3 * 3600e3)
  const rest = (place) => ['place.json', join('git', 'index')].forEach((name) => utimesSync(join(place.root, '.gut', name), long, long))
  rest(empty)
  rest(full)
  const all = lead.fine('places')
  assert.match(all, /can go {2}.*empty\n +reader of price, 0 landings behind, last used 3 h ago: nothing that has not landed/)
  assert.match(all, /\n {8}.*full\n +promises of price.*: 1 files that have not landed, 1 of them promises/)
  assert.doesNotMatch(all, /can go {2}.*(lead|fresh|full)\n/)
  assert.match(lead.fine('places', '--clear'), /empty is gone/)
  assert.deepEqual([empty, full, fresh, lead].map((one) => existsSync(one.root)), [false, true, true, true])
  assert.match(lead.gut('drop', full.root).out, /NO {2}1 files there have not landed: price\/more\.test\.ts/)
  assert.ok(existsSync(full.root))
  lead.fine('drop', full.root, '--anyway')
  assert.ok(!existsSync(full.root))
})

test('a folder with a copy in it is dropped without touching what the links of the copy point to', (t) => {
  const lead = startedToy(t)
  const one = lead.place('one', 'reader', 'price')
  const behind = join(lead.base, 'behind')
  mkdirSync(behind)
  writeFileSync(join(behind, 'kept.txt'), 'kept')
  const copy = join(one.root, '.gut', 'copy')
  mkdirSync(join(copy, '.gut'), { recursive: true })
  mkdirSync(join(copy, 'node_modules'))
  symlinkSync(behind, join(copy, 'node_modules', 'behind'), 'junction')
  writeFileSync(join(copy, '.gut', 'place.json'), one.read('.gut/place.json'))
  lead.fine('drop', one.root)
  assert.ok(!existsSync(one.root))
  assert.ok(existsSync(join(behind, 'kept.txt')))
})

test('a folder somebody uses or keeps notes in is not cleared, and a broken one stops nobody', (t) => {
  const lead = startedToy(t)
  const [used, notes, broken] = ['used', 'notes', 'broken'].map((name) => lead.place(name, 'reader', 'price'))
  notes.write('.gut/own/found.md', 'what I found')
  const long = new Date(Date.now() - 3 * 3600e3)
  const rest = (place, ...names) => ['place.json', join('git', 'index'), ...names].forEach((name) => utimesSync(join(place.root, '.gut', name), long, long))
  rest(used)
  used.fine('log')
  rest(notes, join('own', 'found.md'))
  const about = broken.read('.gut/place.json')
  broken.write('.gut/place.json', '')
  t.after(() => existsSync(broken.root) && broken.write('.gut/place.json', about))
  const out = lead.fine('places', '--clear')
  assert.match(out, /1 notes of its helper in \.gut\/own/)
  assert.deepEqual([used, notes, broken].map((one) => existsSync(one.root)), [true, true, true])
  assert.match(lead.gut('drop', notes.root).out, /its helper left 1 notes: own\/found\.md/)
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  assert.match(lead.fine('land', 'price'), /landed as/)
  broken.write('.gut/place.json', about)
})

test('a folder of an earlier day branch is still looked into and dropped, also from inside another one of that day', (t) => {
  const lead = startedToy(t)
  const [full, done] = ['full', 'done'].map((name) => lead.place(name, 'promises', 'price'))
  full.write('promises/price/more.test.ts', MORE)
  lead.clone.fine('begin', 'next', join(lead.base, 'next'))
  assert.match(lead.gut('drop', full.root).out, /NO {2}1 files there have not landed: price\/more\.test\.ts/)
  lead.fine('drop', done.root)
  lead.fine('drop', full.root, '--anyway')
  assert.deepEqual([full, done].map((one) => existsSync(one.root)), [false, false])
})
