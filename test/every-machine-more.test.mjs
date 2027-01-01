// What the promises of group 2 (every-machine.test.mjs) do not reach, and the builder looked at.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

for (const name of ['GUT_HELD', 'GUT_NOW', 'GUT_NIGHT_AIR', 'GUT_NIGHT_WAIT', 'AIR_EACH', 'AIR_NIGHT']) delete process.env[name]
const PRICE = 'promises/price/price.test.ts'

/** A lead whose other system notes each call in `log` and then does what `moon` says, which gets a path as it stands in code. */
function toy(t, moon) {
  const lead = startedToy(t)
  const at = (name) => join(lead.base, name)
  writeFileSync(at('moon.mjs'), `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
const files = process.argv.slice(2)
appendFileSync(${JSON.stringify(at('log'))}, JSON.stringify({ files, each: process.env.AIR_EACH, night: process.env.AIR_NIGHT }) + '\\n')
${moon((...path) => JSON.stringify(join(lead.base, ...path)))}
`)
  const settings = { ...JSON.parse(readFileSync(at('gut.json'), 'utf8')), far: { name: 'Moon', run: [at('moon.mjs')], parts: ['price'], red: 'MOON RED' } }
  writeFileSync(at('gut.json'), JSON.stringify(settings))
  lead.fine('settings', at('gut.json'))
  const calls = () => (existsSync(at('log')) ? readFileSync(at('log'), 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [])
  return { lead, at, calls }
}
const GREEN = () => 'for (const file of files) console.log(JSON.stringify({ file, passed: 1, failed: [] }))'

test('the other system hears which call is the night\'s: gut far and a landing go before it', (t) => {
  const { lead, calls } = toy(t, GREEN)
  lead.write('src/rate.ts', 'export const RATE = 1 + 1\n')
  lead.fine('land', 'the same rate')
  lead.fine('far', PRICE)
  lead.fine('night')
  assert.deepEqual(calls().slice(0, 3).map(({ each, night }) => [each, night]), [['1', '0'], ['1', '0'], ['1', undefined]])
})

test('what is written in the folder while gut far asks is neither sent nor green by it', (t) => {
  const { lead, at, calls } = toy(t, (path) => `writeFileSync(${path('lead', 'src', 'new.ts')}, 'export const NEW = 1\\n')
writeFileSync(${path('sent')}, String(existsSync('src/new.ts')))
${GREEN()}`)
  lead.write('src/rate.ts', 'export const RATE = 1 + 1\n')
  lead.fine('far', PRICE)
  assert.equal(readFileSync(at('sent'), 'utf8'), 'false')
  assert.ok(existsSync(join(lead.root, 'src/new.ts')))
  assert.doesNotMatch(lead.fine('land', 'with what came meanwhile'), /green there before/)
  assert.deepEqual(calls().map(({ files }) => files), [[PRICE], [PRICE]])
})

test('a red that a landing heard there takes the green of gut far away', (t) => {
  const { lead, at, calls } = toy(t, (path) => `if (existsSync(${path('red')})) { console.log('MOON RED'); process.exit(1) }\n${GREEN()}`)
  lead.write('src/rate.ts', 'export const RATE = 1 + 1\n')
  lead.fine('far', PRICE)
  writeFileSync(at('red'), '')
  assert.equal(lead.gut('land', 'the same rate', '--again').ok, false)
  assert.equal(lead.gut('land', 'the same rate').ok, false, 'and the next landing is no green one either')
  assert.equal(calls().length, 3)
})

test('gut far refuses a name that is no promise file, and asks nothing', (t) => {
  const { lead, calls } = toy(t, GREEN)
  const { ok, out } = lead.gut('far', PRICE, 'promises/price/prise.test.ts')
  assert.equal(ok, false)
  assert.match(out, /no promise file is called promises\/price\/prise\.test\.ts/)
  assert.deepEqual(calls(), [])
})

test('a pause that nobody can read is a pause all the same, until gut go', async (t) => {
  const lead = startedToy(t)
  mkdirSync(join(lead.base, 'slots'), { recursive: true })
  writeFileSync(join(lead.base, 'slots', 'paused'), '{"why": "a fi')
  let said = ''
  const run = lead.heard((text) => (said = text), 'quick', 'price/')
  for (const end = Date.now() + 60e3; !/waiting: this computer is paused/.test(said); await new Promise((done) => setTimeout(done, 50))) assert.ok(Date.now() < end, said)
  lead.fine('go')
  const { ok, out } = await run
  assert.ok(ok, out)
})
