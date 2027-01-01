// What the promises of test/between-folders.test.mjs do not reach: wrong versions that lie in a folder, links, a name that
// is used again, code without its insides, and when a folder with handed work may go.
import assert from 'node:assert/strict'
import { chmodSync, existsSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

const PRICE = 'src/price.ts'
const RATE = 'src/rate.ts'
const noLinks = { skip: process.platform === 'win32' && 'links need rights here' }

test('nothing is handed, brought or dropped while a wrong version lies in one of the two folders', (t) => {
  const lead = startedToy(t)
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  const helper = lead.place('helper', 'builder', 'price', '--with-mine')
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  const note = (place) => join(place.root, '.gut', 'wrong-in.json')
  const says = JSON.stringify({ tree: lead.clone.git('rev-parse', 'day^{tree}'), files: [PRICE] })
  helper.change(PRICE, 'return sum\n', 'return 7\n')
  writeFileSync(note(helper), says)
  const was = lead.read(PRICE)
  for (const word of ['hand', 'bring', 'drop']) {
    const { ok, out } = lead.gut(word, helper.root)
    assert.equal(ok, false, word)
    assert.match(out, /NO {2}.*wrong version.*gut diff/, word)
  }
  assert.equal(lead.read(PRICE), was)
  assert.match(helper.read('src/name.ts'), /'toy'/)
  rmSync(note(helper))
  helper.change(PRICE, 'return 7\n', 'return sum\n')
  writeFileSync(note(lead), says)
  for (const [from, word] of [[lead, 'hand'], [lead, 'bring'], [lead.clone, 'drop']]) assert.match(from.gut(word, helper.root).out, /wrong version/, word)
  assert.ok(existsSync(helper.root))
})

test('a link is handed as a link, stays where both turned it, and keeps its folder once the lead turned it again', noLinks, (t) => {
  const lead = startedToy(t)
  const link = (place) => join(place.root, 'data', 'link.txt')
  const turn = (place, to) => (rmSync(link(place), { force: true }), symlinkSync(to, link(place)))
  const helper = lead.place('helper', 'builder', 'price')
  turn(lead, 'words.txt')
  lead.fine('hand', helper.root)
  assert.equal(readlinkSync(link(helper)), 'words.txt')
  turn(helper, 'one.txt')
  turn(lead, 'two.txt')
  const { ok, out } = lead.gut('hand', helper.root)
  assert.equal(ok, false)
  assert.match(out, /both changed data\/link\.txt/)
  assert.equal(readlinkSync(link(helper)), 'one.txt')
  turn(helper, 'words.txt')
  assert.match(lead.gut('drop', helper.root).out, /NO {2}1 files there have not landed: data\/link\.txt/)
  turn(lead, 'words.txt')
  lead.fine('drop', helper.root)
  assert.equal(readFileSync(join(lead.root, 'data', 'words.txt'), 'utf8'), 'hello\n')
})

test('a folder goes only when what was handed stands the same where it came from, in that moment', (t) => {
  const first = startedToy(t)
  const lead = first.place('second', 'lead')
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  rmSync(join(lead.root, 'data/words.txt'))
  const [same, own, last] = ['same', 'own', 'last'].map((name) => lead.place(name, 'reader', 'price', '--with-mine'))
  lead.change(RATE, '1 + 1', '4 / 2')
  assert.match(lead.gut('drop', same.root).out, /NO {2}1 files there have not landed: src\/rate\.ts/)
  lead.change(RATE, '4 / 2', '1 + 1')
  lead.fine('drop', same.root)
  own.change(RATE, '1 + 1', '1 + 1 + 0')
  assert.match(first.gut('drop', own.root).out, /NO {2}1 files there have not landed: src\/rate\.ts/)
  first.fine('drop', lead.root, '--anyway')
  assert.match(first.gut('drop', last.root).out, /NO {2}2 files there have not landed: /)
  assert.ok(existsSync(own.root) && existsSync(last.root))
})

test('a new folder under an old name gets everything, and what only landed there meanwhile is not brought', (t) => {
  const lead = startedToy(t)
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  lead.fine('drop', lead.place('helper', 'builder', 'price', '--with-mine').root)
  const helper = lead.place('helper', 'builder', 'price', '--with-mine')
  assert.match(helper.read(RATE), /1 \+ 1/)
  const other = lead.place('other', 'lead')
  other.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  other.fine('land', 'the same tax')
  helper.fine('take')
  assert.match(lead.fine('bring', helper.root), /nothing new there/)
  assert.doesNotMatch(lead.read('src/tax.ts'), /10 \* 10/)
})

test('a new lead\'s folder under the old one\'s name hands nothing to the old one\'s helper, which keeps the only copy', (t) => {
  const first = startedToy(t)
  const lead = first.place('second', 'lead')
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  const helper = lead.place('helper', 'builder', 'price', '--with-mine')
  first.fine('drop', lead.root, '--anyway')
  first.place('second', 'lead').change('src/name.ts', "'toy'", "'to' + 'y'")
  assert.equal(lead.gut('hand', helper.root).ok, false)
  assert.match(helper.read(RATE), /1 \+ 1/)
})

test('a bring names by its full path what another folder handed there and this one has not', (t) => {
  const lead = startedToy(t)
  const first = lead.place('first', 'lead')
  first.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  const helper = first.place('helper', 'builder', 'price', '--with-mine')
  helper.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  assert.match(lead.fine('bring', helper.root), /not brought, as .*first handed it there.*: src\/rate\.ts/)
  assert.match(lead.read(PRICE), /0 \+ sum/)
  assert.match(lead.read(RATE), /RATE = 2/)
  assert.doesNotMatch(first.fine('bring', helper.root), /not brought/)
})

test('marks of a bring that could not write all of it still stop a landing', (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  for (const [place, name, rate] of [[lead, "'mine'", '3'], [helper, "'theirs'", '4']]) {
    place.change('src/name.ts', "'toy'", name)
    place.change(RATE, 'RATE = 2', `RATE = ${rate}`)
  }
  chmodSync(join(lead.root, RATE), 0o444)
  const { ok, out } = lead.gut('bring', helper.root)
  chmodSync(join(lead.root, RATE), 0o644)
  assert.equal(ok, false)
  assert.match(out, /could not be written here.*src\/rate\.ts/)
  assert.match(lead.read('src/name.ts'), /^<{7} /m)
  const landing = lead.gut('land', 'half', '--no-guesses')
  assert.equal(landing.ok, false)
  assert.match(landing.out, /src\/name\.ts/)
})

test('code without its insides never comes back over the lead\'s, and the insides are not handed later', (t) => {
  const lead = startedToy(t)
  lead.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  const builder = lead.place('builder', 'builder', 'price', '--empty', '--with-mine')
  const mine = lead.read(PRICE)
  assert.match(lead.fine('bring', builder.root), /nothing new there/)
  assert.equal(lead.read(PRICE), mine)
  lead.change(PRICE, '0 + sum', 'sum + 0')
  assert.match(lead.fine('hand', builder.root), /nothing new to hand\nhidden there: src\/price\.ts/)
  assert.match(builder.read(PRICE), /not built/)
})
