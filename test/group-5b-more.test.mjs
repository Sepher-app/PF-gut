// Of point 9 of group 5b what its promises do not reach.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { bin, startedToy } from './toy.mjs'

test('a file that was written again after a killed try began is not taken for the one its promises read', { timeout: 120_000 }, async (t) => {
  const lead = startedToy(t)
  const [log, go] = [join(lead.base, 'asked.txt'), join(lead.base, 'go')]
  const promise = (name, first, body) => lead.write(`promises/price/${name}.test.ts`, `import { appendFileSync, existsSync } from 'node:fs'
import { expect, it } from 'vitest'
${first}
it('the promise ${name}', async () => { appendFileSync(${JSON.stringify(log)}, '${name}\\n'); ${body} }, 50_000)
`)
  promise('costs', "import { price } from '../../src/price'", 'expect(price(10)).toBe(20)')
  promise('one', '', 'expect(1).toBe(1)')
  promise('slow', '', `while (!existsSync(${JSON.stringify(go)})) await new Promise((done) => setTimeout(done, 50))`)
  const child = spawn(process.execPath, [bin, 'try'], { cwd: lead.root, stdio: 'ignore', env: { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1' } })
  const ended = new Promise((done) => child.once('close', done))
  const notes = () => readdirSync(join(lead.root, '.gut')).filter((name) => name.startsWith('answered-try')).map((name) => readFileSync(join(lead.root, '.gut', name), 'utf8')).join('\n')
  const has = (name) => notes().includes(`["promises/price/${name}.test.ts"`)
  for (let n = 0; n < 600 && !(has('costs') && has('one')); n++) await new Promise((done) => setTimeout(done, 100))
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'])
  else child.kill('SIGKILL')
  await ended
  assert.ok(has('costs') && has('one'), 'the try noted no answers')
  // The same letters: nobody can say what stood here while it ran.
  lead.write('src/price.ts', lead.read('src/price.ts'))
  writeFileSync(go, '')
  lead.fine('try')
  const times = (name) => readFileSync(log, 'utf8').split('\n').filter((line) => line === name).length
  assert.deepEqual(['costs', 'one', 'slow'].map(times), [2, 1, 2])
})
