// What the promises of test/group-5a.test.mjs do not reach.
import assert from 'node:assert/strict'
import test from 'node:test'
import { startedToy } from './toy.mjs'

process.env.GUT_NO_SWEEP = '1'
const HALF = 'promises/price/half.test.ts'
const half = (it) => `import { expect, it } from 'vitest'\n${it}('half of ten hours is ten', () => { expect(0).toBe(10) })\n`

test('a promise that waits is not taken for built by a landing in which nothing ran in its file', (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write(HALF, half('it'))
  writer.fine('land', 'half', '--until-built', 'half is new')
  writer.write(HALF, half('it.skipIf(true)'))
  assert.match(writer.fine('land', 'not on this system'), /nothing ran in promises\/price\/half\.test\.ts/)
  assert.match(lead.fine('status', '--waiting'), /half of ten hours is ten/)
})

test('a part of which nothing ran is not noted as green by gut try, also when that is asked twice', (t) => {
  const lead = startedToy(t)
  lead.write('promises/tax/tax.test.ts', half('it.skipIf(true)'))
  for (let n = 0; n < 2; n++) {
    lead.fine('try', 'tax')
    assert.doesNotMatch(lead.gut('status', 'tax').out, /\[x\] its promises are green/)
  }
})
