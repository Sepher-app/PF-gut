// After a red: what was green and is not touched by the mend stays green, and what is likely red answers first.
import assert from 'node:assert/strict'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

const taxed = (name, expected) => `import { expect, it } from 'vitest'
import { withTax } from '../../src/tax'
it('${name}', () => { expect(withTax(10)).toBe(${expected}) })
`

test('a mend asks the red again and what it reaches, and nothing else', (t) => {
  const lead = startedToy(t)
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  lead.write('promises/tax/ten.test.ts', taxed('ten are eleven', 12))
  const red = lead.gut('try')
  assert.equal(red.ok, false)
  assert.match(red.out, /1 of 2 red/)
  lead.change('promises/tax/ten.test.ts', 'toBe(12)', 'toBe(11)')
  const mended = lead.fine('try')
  assert.match(mended, /2 promises in 2 files; 1 of the files were green here before/)
  assert.match(mended, /green \(3 checks/, 'two promises and one ordinary test')
  assert.match(lead.fine('land', 'both'), /landed as/)

  // A change of what it uses asks it again, and so does --again.
  lead.change('src/price.ts', 'return 0 + sum\n', 'return 1 + sum\n')
  assert.match(lead.gut('try').out, /a price is two/)
  lead.change('src/price.ts', 'return 1 + sum\n', 'return sum + 0\n')
  assert.doesNotMatch(lead.fine('try', '--again'), /green here before/)
  // Taking what others landed is a change like any other.
  const other = lead.place('other', 'lead')
  other.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  other.fine('land', 'the same rate')
  lead.fine('take')
  assert.doesNotMatch(lead.fine('try'), /green here before/, 'the rate reaches the price')
  // Other settings are another question.
  const settings = join(lead.base, 'gut.json')
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), lanes: 1 }))
  lead.fine('settings', settings)
  assert.doesNotMatch(lead.fine('try', 'price'), /green here before/)
})

test('a run that was cut short at the fifth red leaves no file green that did not end', (t) => {
  const lead = startedToy(t)
  const reds = Array.from({ length: 6 }, (_, n) => `it('red ${n}', () => { expect(withTax(1)).toBe(0) })`).join('\n')
  lead.write('promises/tax/reds.test.ts', `import { expect, it } from 'vitest'\nimport { withTax } from '../../src/tax'\n${reds}\n`)
  for (const n of [1, 2, 3]) lead.write(`promises/tax/slow${n}.test.ts`, `import { expect, it } from 'vitest'\nit('is slow ${n}', async () => { await new Promise((done) => setTimeout(done, 3000)); expect(1).toBe(1) })\nit('is red at its end ${n}', () => { expect(${n}).toBe(0) })\n`)
  assert.match(lead.gut('try').out, /it stopped at the fifth red/)
  rmSync(join(lead.root, 'promises/tax/reds.test.ts'))
  assert.match(lead.gut('try').out, /red in 3 files/, 'none of the three was taken for green')
})

test('files whose process died before it ran anything are asked once more; one that always dies is red, with why', (t) => {
  const lead = startedToy(t)
  const dies = (when) => `import { existsSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
const mark = ${JSON.stringify(join(lead.base, 'died'))}
if (${when}) { writeFileSync(mark, ''); process.kill(process.pid, 'SIGKILL') }
it('lives', () => { expect(existsSync(mark)).toBe(true) })
`
  lead.write('promises/price/dies.test.ts', dies('!existsSync(mark)'))
  assert.match(lead.fine('quick', 'price/dies'), /1 promises in 1 files, 1 asked twice, as their process died before it ran anything/)
  lead.write('promises/price/dies.test.ts', dies('true'))
  const red = lead.gut('quick', 'price/dies')
  assert.equal(red.ok, false)
  assert.match(red.out, /Worker forks emitted error\.\n\s+Worker exited unexpectedly/)
})

test('what changed, was red or lists the change is asked before a long run', (t) => {
  const lead = startedToy(t)
  lead.write('promises/tax/ten.test.ts', taxed('ten are eleven', 12))
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  const times = join(lead.clone.root, '.git', 'gut', 'times.json')
  writeFileSync(times, JSON.stringify({ 'promises/price/price.test.ts': { ms: 90_000 }, 'promises/tax/ten.test.ts': { ms: 10 } }))
  const red = lead.gut('land', 'both')
  assert.match(red.out, /NO {2}those most likely red[^]*the other 1 files were not asked[^]*red in 1 files:\n {2}promises\/tax\/ten/)
  assert.doesNotMatch(red.out, /(ok|NO) {2}promises \(/)
  lead.change('promises/tax/ten.test.ts', 'toBe(12)', 'toBe(11)')
  assert.match(lead.fine('land', 'both'), /ok {2}those most likely red[^]*ok {2}promises \([^]*2 promises in 2 files[^]*landed as/)
})

test('a red of any run ends a green, however small the run', (t) => {
  const lead = startedToy(t)
  const mood = join(lead.base, 'bad-day').replaceAll('\\', '/')
  lead.write('promises/price/moody.test.ts', `import { existsSync } from 'node:fs'\nimport { expect, it } from 'vitest'\nit('is red on a bad day', () => { expect(existsSync(${JSON.stringify(mood)})).toBe(false) })\n`)
  lead.write('promises/tax/ten.test.ts', taxed('ten are eleven', 12))
  assert.match(lead.gut('try').out, /1 of 2 red/)
  writeFileSync(mood, '')
  assert.equal(lead.gut('quick', 'moody').ok, false)
  lead.change('promises/tax/ten.test.ts', 'toBe(12)', 'toBe(11)')
  assert.match(lead.gut('land', 'both').out, /is red on a bad day[^]*not green/)
})

test('a new file of code reaches who loaded the files beside it, for a folder can be loaded whole', (t) => {
  const lead = startedToy(t)
  lead.write('src/plugins/one.ts', 'export const size = 1\n')
  lead.write('promises/price/all.test.ts', "import { expect, it } from 'vitest'\nconst all = import.meta.glob('../../src/plugins/*.ts', { eager: true }) as Record<string, { size: number }>\nit('every one is small', () => { for (const one of Object.values(all)) expect(one.size).toBeLessThan(5) })\n")
  lead.fine('try', 'price')
  lead.write('src/plugins/two.ts', 'export const size = 9\n')
  assert.match(lead.gut('try', 'price').out, /every one is small/)
})
