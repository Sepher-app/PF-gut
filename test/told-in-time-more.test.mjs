// What the promises of "told in time" do not reach: a folder that becomes a link, and the small edges of the rest.
import assert from 'node:assert/strict'
import { lstatSync, rmSync, symlinkSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

const noLinks = process.platform === 'win32' && 'Windows makes no links without a right of its own'

test('a folder that became a link by another landing loses nothing behind it, and own work in its way is named', { skip: noLinks }, (t) => {
  const lead = startedToy(t)
  lead.write('docs/new/a.md', 'new\n')
  lead.write('docs/old/a.md', 'old\n')
  lead.fine('land', 'two folders')
  const [behind, inTheWay] = [lead.place('behind', 'builder', 'price'), lead.place('way', 'builder', 'price')]
  inTheWay.write('docs/old/mine.md', 'mine\n')
  rmSync(join(lead.root, 'docs/old'), { recursive: true })
  symlinkSync('new', join(lead.root, 'docs/old'))
  lead.fine('land', 'the old folder leads to the new one')

  behind.fine('take')
  assert.ok(lstatSync(join(behind.root, 'docs/old')).isSymbolicLink())
  assert.equal(behind.read('docs/new/a.md'), 'new\n', 'nothing is deleted through the link')

  const taken = inTheWay.gut('take')
  assert.equal(taken.ok, false)
  assert.match(taken.out, /also changed docs\/old/)
  assert.match(inTheWay.gut('take', '--marked').out, /no place for marks/)
  assert.equal(inTheWay.read('docs/old/mine.md'), 'mine\n')
})

test('an older draft is counted, and one with a promise that the lead does not have is named', (t) => {
  const lead = startedToy(t)
  const file = 'promises/price/price.test.ts'
  const ago = (place) => utimesSync(join(place.root, file), new Date(Date.now() - 3600_000), new Date(Date.now() - 3600_000))
  const [draft, more] = ['draft', 'more'].map((name) => lead.place(name, 'promises', 'price'))
  draft.change(file, 'h < 50', 'h < 60')
  more.write(file, `${more.read(file)}it('nobody else has this', () => {})\n`)
  for (const place of [draft, more]) ago(place)
  lead.change(file, 'h < 50', 'h < 70')
  const lines = lead.fine('land', 'more hours').split('\n')
  const left = lines.filter((line) => line.includes('NOT IN THIS LANDING'))
  assert.equal(left.length, 1, left.join('\n'))
  assert.match(left[0], /more .*price\.test\.ts/)
  assert.match(lines.find((line) => line.startsWith('older drafts')) ?? '', /1 \(gut diff ".*draft"\)/)
})

test('a red on purpose inside a group is left out, and where nothing is kept to be asked it ends red', (t) => {
  const lead = startedToy(t)
  const attacker = lead.place('attack', 'attacker', 'price')
  const none = attacker.gut('wrongs')
  assert.equal(none.ok, false)
  assert.match(none.out, /no wrong version of price is kept/)
  attacker.write('promises/price/most.test.ts', `import { describe, expect, it } from 'vitest'
import { price } from '../../src/price'
describe('the most', () => {
  it('is a hundred (or less)', () => { expect(price(90)).toBe(100) })
  it('is not in the way of 70', () => { expect(price(70)).toBe(140) })
})
`)
  attacker.fine('land', 'a most', '--until-built', 'the most is new')
  attacker.change('src/price.ts', 'return sum\n', 'return hours === 70 ? 0 : sum\n')
  attacker.fine('wrong', '70 hours are free')
  assert.match(attacker.fine('wrongs'), /1 red on purpose[^]*1 wrong versions: 1 noticed/)
})

// A file in place of the link, so that it is asked on Windows too.
test('a folder that becomes a file by a landing or a bring stops both where git leaves something out in it, and names that', (t) => {
  const lead = startedToy(t)
  lead.write('.gitignore', 'node_modules/\n*.log\n')
  lead.write('docs/old/a.md', 'old\n')
  lead.fine('land', 'a folder')
  const [behind, helper] = [lead.place('behind', 'lead'), lead.place('helper', 'builder', 'price')]
  for (const place of [lead, behind]) place.write('docs/old/notes.log', 'mine')
  rmSync(join(helper.root, 'docs/old'), { recursive: true })
  helper.write('docs/old', 'a file\n')
  const stops = (place, ...words) => {
    const { ok, out } = place.gut(...words)
    assert.equal(ok, false, out)
    assert.match(out, /docs\/old\/notes\.log/)
    assert.deepEqual([place.read('docs/old/notes.log'), place.read('docs/old/a.md')], ['mine', 'old\n'])
  }
  stops(lead, 'bring', helper.root)
  helper.fine('land', 'the folder is a file', '--no-guesses')
  stops(behind, 'take')
  behind.write('data/words.txt', 'hello again\n')
  stops(behind, 'land', 'words')
})
