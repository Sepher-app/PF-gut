// What a landing says of how its promises came to be: never seen red, never attacked, never read. It refuses nothing.
import assert from 'node:assert/strict'
import test from 'node:test'
import { startedToy } from './toy.mjs'

const file = (...promises) => `import { expect, it } from 'vitest'\nimport { price } from '../../src/price'\n${promises.map(([name, hours, cost]) => `it('${name}', () => { expect(price(${hours})).toBe(${cost}) })`).join('\n')}\n`

test('a landing names new promises that nobody ever saw red', (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/more.test.ts', file(['ten are twenty', 10, 21], ['six are twelve', 6, 12]))
  assert.equal(writer.gut('quick', 'price/more').ok, false)
  writer.write('promises/price/more.test.ts', file(['ten are twenty', 10, 20], ['six are twelve', 6, 12]))
  // Green in a try first: a landing that asks nothing again still knows.
  writer.fine('try')
  assert.match(writer.fine('land', 'more'), /1 of 2 new promises were never seen red[^\n]*: six are twelve\n/)
  writer.write('promises/price/more.test.ts', file(['ten are twenty', 10, 20], ['six are twelve', 6, 12], ['seven are fourteen', 7, 14]))
  assert.match(writer.fine('land', 'one more'), /1 of 1 new promises were never seen red[^\n]*: seven are fourteen\n/)
  lead.fine('take')
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  assert.doesNotMatch(lead.fine('land', 'code'), /seen red/)
})

test('a wrong version that is noticed counts as seen red, and an attack and a reader are told by their version', (t) => {
  const lead = startedToy(t)
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  assert.match(lead.fine('land', 'one'), /price: never attacked; never read by somebody else\n/)
  const attacker = lead.place('attacker', 'attacker', 'price')
  attacker.write('promises/price/two.test.ts', file(['two are five', 2, 5]))
  attacker.change('src/price.ts', 'LEAST = 5', 'LEAST = 4')
  attacker.fine('wrong', 'the least is four')
  attacker.fine('wrongs')
  attacker.fine('land', 'the least')
  const reader = lead.place('reader', 'reader', 'price')
  reader.fine('read', 'nothing wrong')
  lead.fine('take')
  lead.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  const other = lead.fine('land', 'tax')
  assert.match(other, /tax: never attacked/)
  assert.doesNotMatch(other, /price: /)
  lead.change('src/price.ts', 'return 0 + sum\n', 'return sum\n')
  assert.match(lead.fine('land', 'two'), /price: last attacked at \w+, and 1 landings have changed it since; last read by somebody else at \w+, and 1 landings have changed it since/)
})
