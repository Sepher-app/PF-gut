// Group 3 of package 158: what gut tells in a line. What must be true stands in docs/package-158-rules.md, "Group 3".
//
// Names and words the builder takes from here:
//   gut status        without a part: one line for each part, as
//                     <n> of <m>  <part>[, locked]  next: <command>     or     done  <part>[, locked]
//                     gut status <part> tells every step, as today
//     next: gut try <part>                      its promises were not asked, or are red
//     next: gut place <folder> builder <part>   promises of it wait until it is built
//     next: gut place <folder> attacker <part>  no wrong version is kept
//     next: gut wrongs <part>                   there are some, and not all are settled on this code
//     next: gut exam | beside | faults <part>, gut place <folder> reader <part>   the steps after that, in the list's order
//   gut used [days]   what the queue was used for in the last days, 7 without a number, from used.tsv in gut's slots:
//                     <command>  <n> runs, middle <s> s, one in ten over <s> s, waited <s> s in all
//                     a line for each command, the one that ran longest in all first. Of n times in order the middle is
//                     number n/2 and the other 9n/10, both rounded up.
// Both were seen red on 1 January 2027, on the MacBook.
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

test('status without a part is one line for each part, with what to type next', (t) => {
  const lead = startedToy(t)
  const lines = () => lead.fine('status').split('\n').filter((line) => /price|tax|\[.\]/.test(line)).map((line) => line.trim().replace(/ +/g, ' '))
  // Changed on the lead's word, 1 January 2027, here and below: tax has no hidden tests, so it has no step for them (Group 5, 13).
  assert.deepEqual(lines(), ['0 of 6 price next: gut try price', '0 of 5 tax next: gut try tax'])
  lead.fine('try', 'price')
  lead.fine('lock', 'tax')
  assert.deepEqual(lines(), ['1 of 6 price next: gut place <folder> attacker price', '0 of 5 tax, locked next: gut try tax'])
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 3')
  lead.fine('wrong', 'a dearer hour', '--part', 'price')
  assert.match(lines()[0], /next: gut wrongs price$/)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/most.test.ts', "import { expect, it } from 'vitest'\nimport { price } from '../../src/price'\nit('never over a hundred', () => { expect(price(90)).toBe(100) })\n")
  writer.fine('land', 'a most', '--until-built', 'nobody built it')
  assert.match(lines()[0], /next: gut place <folder> builder price$/)
})

test('gut used tells how often each command ran, how long it took and waited, in the days that are asked for', (t) => {
  const lead = startedToy(t)
  const slots = join(lead.base, 'slots')
  mkdirSync(slots, { recursive: true })
  const row = (days, waited, held, ...words) => `${[new Date(Date.now() - days * 86_400_000).toISOString(), waited, held, ...words].join('\t')}\n`
  const mixed = [5, 11, 1, 8, 3, 10, 2, 7, 4, 9, 6]
  appendFileSync(join(slots, 'used.tsv'), [
    ...mixed.map((held) => row(1, 3, held, 'quick', 'price', lead.root)),
    row(2, 0, 90, 'faults', 'price', lead.root),
    row(40, 0, 50, 'quick', 'price', lead.root),
    // A line that a stop cut off, and one of a run without any word: neither is counted, neither is in the way.
    `${new Date().toISOString()}\t3\n`,
    'x',
    '\n',
  ].join(''))
  const out = lead.fine('used')
  assert.match(out, /^ *faults {2,}1 runs, middle 90 s, one in ten over 90 s, waited 0 s in all\n[^]*^ *quick {2,}11 runs, middle 6 s, one in ten over 10 s, waited 33 s in all$/m)
  assert.match(lead.fine('used', '60'), /^ *quick {2,}12 runs, middle 6 s, one in ten over 11 s, waited 33 s in all$/m)
  assert.equal(lead.gut('used', 'x').ok, false)
})
