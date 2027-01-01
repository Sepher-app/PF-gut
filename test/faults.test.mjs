import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { markFunctions } from '../lib/faults.mjs'
import { startedToy } from './toy.mjs'

const ts = createRequire(import.meta.url)('typescript')

test('marking a file changes nothing it does', () => {
  const source = `const a = (x) => (y) => ({ sum: x + y })
class K { #n = 1; get n() { return this.#n } static make = () => new K() }
function* two() { yield 1; yield (() => 2)() }
const later = async (x) => x ?? (await Promise.resolve(3))
out = [a(1)(2).sum, K.make().n, ...two(), ((x = () => 7) => x())(), later]`
  const hits = []
  const live = (text) => {
    let out
    globalThis.__gutHit = (m) => hits.push(m)
    try {
      out = new Function(`let out;${text};return out`)()
    } finally {
      delete globalThis.__gutHit
    }
    return JSON.stringify(out)
  }
  const plain = live(source)
  assert.equal(hits.length, 0)
  assert.equal(live(markFunctions(ts, source, 'x')), plain)
  assert.ok(hits.length >= 7, String(hits))
})

test('faults count nothing when the promises are red already', (t) => {
  const lead = startedToy(t)
  lead.change('src/rate.ts', '= 2', '= 3')
  const run = lead.gut('faults', 'src/price.ts')
  assert.equal(run.ok, false)
  assert.match(run.out, /red with no fault planted/)
})

test('what only the tests notice is named', (t) => {
  const lead = startedToy(t)
  lead.write(
    'test/price.test.ts',
    `import { expect, it } from 'vitest'
import { price } from '../src/price'
it('costs five for one hour', () => { expect(price(1)).toBe(5) })
`,
  )
  lead.change('promises/price/price.test.ts', 'let h = 0', 'let h = 10')
  lead.gut('faults', 'src/price.ts')
  assert.match(lead.gut('faults', 'src/price.ts', '--by', 'tests').out, /only the tests [1-9]/)
})

test('a promise inside a group is asked by its name as well', (t) => {
  const lead = startedToy(t)
  lead.write(
    'promises/price/price.test.ts',
    `import { describe, expect, it } from 'vitest'
import { price } from '../../src/price'
describe('a price (per hour)', () => {
  describe('of whole hours', () => {
    it('is told for 1 to 40', () => { for (let h = 1; h <= 40; h++) expect(price(h)).toBeGreaterThan(0) })
  })
  it('of one hour is five', () => { expect(price(1)).toBe(5) })
})
`,
  )
  const out = lead.gut('faults', 'src/price.ts').out
  const [, planted, missed] = out.match(/(\d+) faults planted, (\d+) not noticed/) ?? []
  assert.ok(Number(missed) < Number(planted), out)
})
