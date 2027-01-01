// BUILD-368 and BUILD-369 read together, last: each is red on the code as it was read on 1 January 2027.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import test from 'node:test'
import { bin, startedToy } from './toy.mjs'

const LIMIT = { timeout: 180_000 }
const NEVER = 'if (process.env.ROUND) await new Promise(() => {})'

/** A landed promise that only tax/own.test.ts holds. `run` is gut in the lead's folder, or in another one. */
function landed(t, text) {
  const lead = startedToy(t)
  const settings = `${lead.base}/gut.json`
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), nightOn: 'here' }))
  lead.fine('settings', settings)
  lead.write('promises/tax/own.test.ts', `import { expect, it } from 'vitest'\nimport { withTax } from '../../src/tax'\n${text}`)
  assert.match(lead.fine('land', 'a promise about money given back'), /landed as/)
  const run = (args, more, cwd = lead.root) =>
    new Promise((done) => {
      const child = spawn(process.execPath, [bin, ...args], { cwd, env: { ...process.env, GUT_SLOTS: `${lead.base}/slots`, GUT_MOST: '0', GUT_OWN: '1', ...more } })
      let out = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (out += data))
      child.on('close', (code) => done({ ok: code === 0, out }))
    })
  return {
    run,
    async night(env) {
      const { out } = await run(['night'], { ROUND: '1', ...env }, lead.place('other', 'lead').root)
      assert.match(out, /^night \w+: RED[^]*own\.test\.ts/m, out)
    },
    breakIt: () => lead.change('src/tax.ts', '=> sum +', '=> sum < 0 ? 0 : sum +'),
  }
}

for (const command of ['each', 'night'])
  test(`a promise that ran out of time in gut ${command} before it reached the code is asked all the same when that code changes`, LIMIT, async (t) => {
    const toy = landed(t, `it('money given back takes its tax along', async () => {
  ${NEVER}
  expect(withTax(-100)).toBe(-110)
}, 1500)\n`)
    if (command === 'night') await toy.night()
    else assert.match((await toy.run(['each'], { ROUND: '1' })).out, /NO {2}tax[^]*out of time/)
    toy.breakIt()
    const tried = await toy.run(['try'])
    assert.match(tried.out, /asked: 2 promise files/, tried.out)
  })

test('code that breaks a promise is no green because the night had once found that promise only out of time', LIMIT, async (t) => {
  const toy = landed(t, `it('money given back takes its tax along', async () => {
  const sum = withTax(-100)
  ${NEVER}
  expect(sum).toBe(-110)
}, 1500)\n`)
  await toy.night()
  toy.breakIt()
  const tried = await toy.run(['try'])
  assert.equal(tried.ok, false, tried.out)
})

test('a file that had to be stopped is red in a try too, also when the night had once stopped it', LIMIT, async (t) => {
  const env = { ROUND: '1', GUT_STOP_LEAST: '5000' }
  const toy = landed(t, `it('goes round', () => { if (process.env.ROUND) for (const end = Date.now() + 60_000; Date.now() < end; ); })
it('money given back takes its tax along', () => { expect(withTax(-100)).toBe(-110) })\n`)
  await toy.night(env)
  toy.breakIt()
  const tried = await toy.run(['try'], env)
  assert.equal(tried.ok, false, tried.out)
})
