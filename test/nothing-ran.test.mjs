// Where nothing ran, nothing is green and nothing is shown (read from the code on 1 January 2027, BUILD-380).
import assert from 'node:assert/strict'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

process.env.GUT_NO_SWEEP = '1'

test('old beside new is not ok when no history had a step, or when every one broke on both sides', (t) => {
  const lead = startedToy(t)
  const live = (body) => lead.write('promises/history.ts', `export async function history(seed: number): Promise<unknown[]> { ${body} }\n`)
  for (const body of ['return []', "throw new Error('no world ' + (seed > -1))"]) {
    live(body)
    const { ok, out } = lead.gut('beside', 'price', '--count', '3')
    assert.equal(ok, false, out)
    assert.match(out, /NO  old beside new .*3 had no step or broke on both sides/)
    assert.doesNotMatch(out, /^ok /m)
  }
  live("if (seed === 1) throw new Error('one'); return [['asked', seed]]")
  assert.match(lead.fine('beside', 'price', '--count', '3'), /ok  old beside new .*0 differ, 1 had no step or broke on both sides/)
})

test('a part that was named and has no promises is not green', (t) => {
  const lead = startedToy(t)
  rmSync(join(lead.root, 'promises/tax/tax.test.ts'))
  const { ok, out } = lead.gut('try', 'tax')
  assert.equal(ok, false, out)
  assert.match(out, /NO  tax has no promises yet/)
})

test('a test that is skipped shows no fault', (t) => {
  const lead = startedToy(t)
  const reader = lead.place('reader', 'reader', 'price')
  reader.write('promises/price/found.test.ts', "import { it } from 'vitest'\nit.skip('a price is never nothing', () => {})\n")
  const { ok, out } = reader.gut('found', 'who', 'pays')
  assert.equal(ok, false, out)
  assert.match(out, /no test ran in it/)
  const kept = join(lead.clone.root, '.git', 'gut', 'found')
  assert.ok(!existsSync(kept) || readdirSync(kept).length === 0)
})
