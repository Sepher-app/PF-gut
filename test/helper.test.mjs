// What a helper gets with a folder, and what every run says at its end.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

test('a folder comes with the page its helper reads first, and the page never lands', (t) => {
  const lead = startedToy(t)
  const builder = lead.place('builder', 'builder', 'price')
  const page = builder.read('.gut/BRIEF.md')
  assert.match(page, /# You build from the promises: price/)
  assert.ok(page.includes(builder.root) && page.includes(join(builder.root, '.gut', 'own')))
  assert.match(page, /Change only src\/price\.ts, src\/rate\.ts\. Read promises\/price and never change it/)
  assert.match(page, /Not in this folder: test\/hidden/)
  assert.match(page, /never a wildcard/)
  const long = /The long page of this role: `(.+)`/.exec(page)[1]
  assert.ok(existsSync(long), long)
  for (const role of ['promises', 'attacker', 'reader']) assert.match(lead.place(role, role, 'tax').read('.gut/BRIEF.md'), /tax/)
  assert.ok(!existsSync(join(lead.place('lead2', 'lead').root, '.gut', 'BRIEF.md')))
  assert.match(builder.fine('land', 'nothing', '--no-guesses'), /nothing to land/)
})

test('a helper lists what it changed, and only the lead sees the lines and other folders', (t) => {
  const lead = startedToy(t)
  const builder = lead.place('builder', 'builder', 'price')
  builder.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  builder.write('src/more.ts', 'export const more = 1\n')
  const own = builder.fine('diff')
  assert.match(own, /A {2}src\/more\.ts\nM {2}src\/price\.ts\n2 files changed since \w+; 1 files are hidden/)
  assert.match(builder.gut('diff', '--full').out, /only the lead/)
  assert.match(builder.gut('diff', lead.root).out, /only the lead/)
  assert.match(lead.fine('diff', builder.root, '--full'), /M {2}src\/price\.ts[^]*\+ {2}return 0 \+ sum/)
})

test('a red run names its order, the same order comes again, and every run ends with what it left out', (t) => {
  const lead = startedToy(t)
  // Twelve promises that are red only when the second runs before the first.
  lead.write('promises/price/order.test.ts', `import { expect, it } from 'vitest'
const ran: number[] = []
for (let n = 0; n < 12; n++) it('number ' + n, () => { ran.push(n) })
it('the order', () => { expect(ran.join()).toBe('') })
`)
  // Of the first few orders one is red: which one is always the same.
  const [order, red] = [1, 2, 3, 4].map((n) => [String(n), lead.gut('quick', 'price/order', '--order', String(n))]).find(([, run]) => !run.ok)
  const again = (out) => /Expected[^]*?Received[^]*?\+ (.*)|expected '([^']*)'/.exec(out)?.[0]
  assert.match(red.out, new RegExp(`order ${order}\n`))
  const first = again(red.out)
  assert.ok(first, red.out)
  assert.equal(again(lead.gut('quick', 'price/order', '--order', order).out), first)
  assert.match(lead.gut('try', '--order', order).out, new RegExp(`order ${order}\n[^]*asked: 1 promise files; left out: 1 old test files \\(gut old\\)`))
  assert.match(lead.gut('try', '--order', order).out, new RegExp(`red last time[^]*order ${order}\n`))
  assert.match(lead.gut('try', '--order', 'x').out, /--order <the number/)
  assert.match(red.out, /asked: only these 1 files; gut try asks all/)
  lead.write('promises/price/order.test.ts', "import { it } from 'vitest'\nit('is', () => {})\n")
  assert.match(lead.fine('try'), /green \([^\n]*\nasked: 1 promise files; left out: 1 old/)
})
