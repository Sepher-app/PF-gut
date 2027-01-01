// BUILD-368, read by somebody who wrote none of it: each is red on the code as it was read on 1 January 2027.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { bin, makeToy, startedToy } from './toy.mjs'

const LIMIT = { timeout: 180_000 }
const rest = (ms) => new Promise((done) => setTimeout(done, ms))

function tools(t, lead) {
  const running = new Set()
  t.after(async () => {
    for (const child of running) child.kill('SIGTERM')
    for (let n = 0; n < 100 && running.size > 0; n++) await rest(50)
  })
  const log = join(lead.base, 'asked.txt')
  return Object.assign(lead, {
    log,
    run(args, env = {}, cwd = lead.root) {
      const all = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', ...env }
      const child = spawn(process.execPath, [bin, ...args], { cwd, env: all })
      running.add(child)
      let out = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (out += data))
      return new Promise((done) => child.on('close', (code) => (running.delete(child), done({ ok: code === 0, out }))))
    },
    lines: () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []),
    set(more) {
      const file = join(lead.base, 'gut.json')
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...more }))
      lead.fine('settings', file)
    },
    program(name, text) {
      writeFileSync(join(lead.base, name), text)
      return join(lead.base, name)
    },
  })
}

const promises = (log, text) => `import { appendFileSync, readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
const never = () => new Promise(() => {})
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
const asked = (line: string) => {
  appendFileSync(${JSON.stringify(log)}, line + '\\n')
  return readFileSync(${JSON.stringify(log)}, 'utf8').split('\\n').filter((one) => one === line).length
}
${text}
`
/** Endless for these tests, and it ends by itself should nobody stop it. */
const spin = (ms) => `for (const end = Date.now() + ${ms}; Date.now() < end; );`

test('the night tells a file that never ends as red, also when another promise of it was the last to begin at the second asking', LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  lead.set({ trains: true, nightOn: 'here' })
  // Every promise of the file stands still in the same line, so the order of the day decides which one is named.
  lead.write('promises/tax/many.test.ts', promises(lead.log, `import { price } from '../../src/price'
beforeEach(() => void price(1000))
for (let n = 0; n < 40; n++) it('tax number ' + n, () => {})`))
  lead.fine('land', 'many promises')
  const other = lead.place('other', 'lead')
  other.fine('night')
  lead.change('src/price.ts', 'const sum', `if (hours === 1000) ${spin(40_000)}\n  const sum`)
  assert.match(lead.fine('land', 'a price that never ends'), /landed as/)
  const { out } = await lead.run(['night'], { GUT_STOP_LEAST: '3000' }, other.root)
  assert.match(out, /^night \w+: RED/m, out)
  assert.match(out, /many\.test\.ts/)
})

test('a red check stays red when another check of the same name is green', LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  const nothing = lead.program('nothing.mjs', '')
  lead.set({ checks: [{ name: 'tidy', run: ['tabs.mjs'], files: '\\.ts$', mend: [nothing] }, { name: 'tidy', run: [nothing], files: '\\.txt$', mend: [nothing] }] })
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  lead.write('data/words.txt', 'hello you\n')
  const { ok, out } = await lead.run(['try'])
  assert.equal(ok, false, out)
  assert.match(out, /a tab/)
})

test('a mend that writes over a link of the project does not take that link out of what lands', { ...LIMIT, skip: process.platform === 'win32' && 'links need rights on Windows' }, async (t) => {
  const clone = makeToy(t)
  symlinkSync('words.txt', join(clone.root, 'data', 'also.txt'))
  clone.git('add', '-A')
  clone.git('commit', '-qm', 'a link')
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  const lead = tools(t, clone.lead)
  const mend = lead.program('greedy.mjs', `import { readFileSync, renameSync, writeFileSync } from 'node:fs'
for (const f of process.argv.slice(2)) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\\t', '  '))
writeFileSync('data/new', 'hello\\n')
renameSync('data/new', 'data/also.txt')
`)
  lead.set({ checks: [{ name: 'no tabs', run: ['tabs.mjs'], files: '\\.ts$', mend: [mend] }] })
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  const { out } = await lead.run(['land', 'the price'])
  assert.match(clone.git('ls-tree', 'day', 'data/also.txt'), /^120000 /, out)
})

test('a group whose hook ran out of time is not green when it is left out at the second asking', LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  lead.write('promises/price/shop.test.ts', promises(lead.log, `describe.skipIf(asked('load') > 1)('the shop', () => {
  beforeAll(async () => { await never() }, 700)
  it('is open at eight', () => { expect(1).toBe(2) })
})
it('stands beside it', () => {})`))
  const { ok, out } = await lead.run(['try'])
  assert.equal(ok, false, out)
})

test('a promise that ran out of time and is left out at the second asking stays red beside one that waits for its part', LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  const waits = `it('waits for its part', () => { expect(1).toBe(2) })`
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/both.test.ts', promises(lead.log, waits))
  writer.fine('land', 'what waits', '--until-built', 'the price is built')
  lead.fine('take')
  lead.write('promises/price/both.test.ts', promises(lead.log, `${waits}\nif (asked('load') === 1) it('comes late', never, 700)`))
  const { ok, out } = await lead.run(['try'])
  assert.equal(ok, false, out)
})

test('where tests run as threads a file that never ends takes no answer from the others', LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  lead.write('vitest.config.ts', "export default { test: { testTimeout: 9000, pool: 'threads' } }\n")
  lead.write('promises/price/round.test.ts', promises(lead.log, `it('goes round for ever', () => { ${spin(40_000)} })`))
  lead.write('promises/price/real.test.ts', promises(lead.log, `it('one is two', () => { expect(1).toBe(2) })`))
  const { ok, out } = await lead.run(['try'], { GUT_STOP_QUIET: '6000' })
  assert.equal(ok, false, out)
  assert.match(out, /goes round for ever/)
  assert.match(out, /one is two/)
})

test('where tests run as threads the programs they started are gone after a file was stopped', { ...LIMIT, skip: process.platform === 'win32' && 'only on Linux' }, async (t) => {
  const lead = tools(t, startedToy(t))
  const pids = () => lead.lines().filter((one) => one.startsWith('pid ')).map((one) => Number(one.slice(4)))
  const lives = (pid) => {
    try {
      return process.kill(pid, 0)
    } catch {
      return false
    }
  }
  t.after(() => pids().filter(lives).forEach((pid) => process.kill(pid, 'SIGKILL')))
  lead.write('vitest.config.ts', "export default { test: { testTimeout: 9000, pool: 'threads' } }\n")
  lead.write('promises/price/server.test.ts', promises(lead.log, `it('has a server', async () => {
  asked('pid ' + spawn(process.execPath, ['-e', 'setTimeout(() => {}, 90000)'], { stdio: 'ignore' }).pid)
  await sleep(40_000)
})`))
  lead.write('promises/price/round.test.ts', promises(lead.log, `it('goes round for ever', () => { ${spin(40_000)} })`))
  await lead.run(['try'], { GUT_STOP_QUIET: '8000' })
  await rest(1000)
  assert.equal(pids().length, 1)
  assert.deepEqual(pids().filter(lives), [])
})

test("a file that never gets past the project's own setup file is stopped too", LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  lead.write('vitest.config.ts', "export default { test: { testTimeout: 9000, setupFiles: ['./ready.ts'] } }\n")
  lead.write('ready.ts', `import { expect } from 'vitest'\nif (expect.getState().testPath?.includes('stuck')) ${spin(30_000)}\n`)
  lead.write('promises/price/stuck.test.ts', promises(lead.log, `it('is never reached', () => {})`))
  const { ok, out } = await lead.run(['try'], { GUT_STOP_QUIET: '6000' })
  assert.match(out, /stopped/, out)
  assert.equal(ok, false)
})

test('a landing whose mend leaves nothing changed lands nothing', LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  const mend = lead.program('untab.mjs', `import { readFileSync, writeFileSync } from 'node:fs'
for (const f of process.argv.slice(2)) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\\t', ' '))
`)
  lead.set({ checks: [{ name: 'no tabs', run: ['tabs.mjs'], files: '\\.ts$', mend: [mend] }] })
  const before = lead.clone.git('rev-parse', 'day')
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  const { out } = await lead.run(['land', '--part', 'price', 'the price'])
  assert.equal(lead.clone.git('rev-parse', 'day'), before, out)
})
