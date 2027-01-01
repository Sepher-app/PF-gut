// A landing asks in a copy of the folder: whoever works there can go on, and nothing unasked slips in.
import assert from 'node:assert/strict'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

// Holds the landing until the test lets go: it waits for a file outside the project.
const gated = (base) => `import { existsSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('waits', async () => {
  writeFileSync(${JSON.stringify(join(base, 'began'))}, '')
  while (!existsSync(${JSON.stringify(join(base, 'go'))})) await new Promise((done) => setTimeout(done, 50))
  expect(price(10)).toBe(20)
})
`
const until = async (file) => {
  for (let n = 0; n < 600 && !existsSync(file); n++) await new Promise((done) => setTimeout(done, 100))
  assert.ok(existsSync(file), file)
}

test('what is changed while a landing runs is not in it, and is still there after', async (t) => {
  const lead = startedToy(t)
  lead.write('promises/price/gate.test.ts', gated(lead.base))
  const landing = lead.later('land', 'a gate')
  await until(join(lead.base, 'began'))
  lead.change('src/price.ts', 'return sum\n', 'return sum + 1\n')
  assert.match(lead.gut('land', 'a second').out, /a landing from this folder is running already/)
  writeFileSync(join(lead.base, 'go'), '')
  const { ok, out } = await landing
  assert.ok(ok, out)
  assert.match(out, /changed here while it landed, so not in it: src\/price\.ts[^]*landed as \w+ on day: 0 files of code, 1 promise files \(1 new\)/)
  assert.match(lead.read('src/price.ts'), /sum \+ 1/)
  assert.doesNotMatch(lead.clone.git('show', 'day:src/price.ts'), /sum \+ 1/)
  assert.match(lead.gut('land', 'a second').out, /not green/, 'and it is asked for itself')
  assert.match(lead.gut('land', 'a second').out, /NO {2}red last time/)
  lead.change('src/price.ts', 'return sum + 1\n', 'return 0 + sum\n')
  assert.match(lead.fine('land', 'a second'), /landed as/, 'the same copy serves again')
})

test('an edit made while somebody else landed first is asked too', async (t) => {
  const lead = startedToy(t)
  const other = lead.place('other', 'lead')
  lead.write('promises/price/gate.test.ts', gated(lead.base))
  const landing = lead.later('land', 'a gate')
  await until(join(lead.base, 'began'))
  other.change('src/name.ts', "'toy'", "'to' + 'y'")
  other.fine('land', 'the name')
  lead.change('src/tax.ts', '/ 100', '/ 50')
  writeFileSync(join(lead.base, 'go'), '')
  const { ok, out } = await landing
  assert.equal(ok, false)
  assert.match(out, /another change landed first[^]*changed here meanwhile and go into this landing too[^]*tax is a tenth on top/)
  assert.doesNotMatch(lead.clone.git('show', 'day:src/tax.ts'), /50/)
})

test('a copy that was damaged or half made is made anew', (t) => {
  const lead = startedToy(t)
  const copy = join(lead.root, '.gut', 'copy')
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  lead.fine('land', 'one')
  writeFileSync(join(copy, 'src', 'tax.ts'), 'broken')
  writeFileSync(join(copy, 'src', 'stray.ts'), 'broken')
  lead.change('src/price.ts', 'return 0 + sum\n', 'return sum\n')
  lead.fine('land', 'two')
  rmSync(join(copy, '.gut', 'place.json'))
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  lead.fine('land', 'three')
  assert.ok(existsSync(join(lead.clone.root, 'node_modules', 'vitest', 'package.json')))
  assert.ok(existsSync(join(lead.root, 'node_modules', 'vitest', 'package.json')))
})

test('what was brought during a landing is remembered, and a lock left in the copy stops nobody', async (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'tax')
  writer.write('promises/tax/more.test.ts', "import { expect, it } from 'vitest'\nit('is', () => { expect(1).toBe(1) })\n")
  lead.write('promises/price/gate.test.ts', gated(lead.base))
  const landing = lead.later('land', 'a gate')
  await until(join(lead.base, 'began'))
  lead.fine('bring', writer.root)
  writeFileSync(join(lead.base, 'go'), '')
  assert.ok((await landing).ok)
  rmSync(join(lead.root, 'promises/tax/more.test.ts'))
  assert.match(lead.fine('bring', writer.root), /nothing new there/)
  writeFileSync(join(lead.root, '.gut', 'copy', '.gut', 'git', 'index.lock'), '')
  writeFileSync(join(lead.root, '.gut', 'copy', '.gut', 'place.json'), '')
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  assert.match(lead.fine('land', 'one more'), /landed as/)
})
