// BUILD-368, the mends read by somebody who wrote none of them: each is red on the code as it was read on 1 January 2027.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { bin, makeToy, startedToy } from './toy.mjs'

const LIMIT = { timeout: 180_000 }
const ON_LINUX = { ...LIMIT, skip: process.platform === 'win32' && 'only on Linux' }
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
  })
}

/** ROUND is set only where a test wants the promises to misbehave: a landing before that sees them green. */
const promises = (log, text) => `import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
const never = () => new Promise(() => {})
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
const asked = (line: string) => {
  appendFileSync(${JSON.stringify(log)}, line + '\\n')
  return readFileSync(${JSON.stringify(log)}, 'utf8').split('\\n').filter((one) => one === line).length
}
const round = process.env.ROUND ? asked('round') : 0
${text}
`
const spin = (ms) => `for (const end = Date.now() + ${ms}; Date.now() < end; );`

/** Lands a promise file, then lets the night ask it with ROUND set. */
async function askedAtNight(t, file, text) {
  const lead = tools(t, startedToy(t))
  lead.set({ trains: true, nightOn: 'here' })
  lead.write(file, promises(lead.log, text))
  lead.write('promises/tax/calm.test.ts', "import { it } from 'vitest'\nit('is calm', () => {})\n")
  assert.match(lead.fine('land', 'more promises'), /landed as/)
  const other = lead.place('other', 'lead')
  const { out } = await lead.run(['night'], { ROUND: '1' }, other.root)
  return { lead, out }
}

// Whether a red is taken back, or excused

test('an error outside every test that the night once found does not excuse such an error of another part later', LIMIT, async (t) => {
  const { lead, out } = await askedAtNight(t, 'promises/tax/loose.test.ts', `it('leaves something behind', async () => {
  if (round > 0) void Promise.reject(new Error('loose in tax'))
  await sleep(200)
})`)
  assert.match(out, /^night \w+: RED[^]*outside any test/m, out)
  lead.write('promises/price/own.test.ts', promises(lead.log, `it('is wrong by itself', async () => {
  void Promise.reject(new Error('loose in price'))
  await sleep(200)
})`))
  const tried = await lead.run(['try'])
  assert.equal(tried.ok, false, tried.out)
})

test('the night takes an error outside every test not back while the file it came from left everything out at the second asking', LIMIT, async (t) => {
  const { out } = await askedAtNight(t, 'promises/tax/loose.test.ts', `it.skipIf(round > 1)('leaves something behind', async () => {
  if (round === 1) void Promise.reject(new Error('loose in tax'))
  await sleep(200)
})`)
  assert.match(out, /^night \w+: RED/m, out)
})

test('the night does not say green when a file could not load at first and a promise of it is red at the second asking', LIMIT, async (t) => {
  const { out } = await askedAtNight(t, 'promises/tax/load.test.ts', `if (round === 1) throw new Error('could not load')
it('is fine', () => {})
it('one is two', () => { if (round > 0) expect(1).toBe(2) })`)
  assert.match(out, /^night \w+: RED/m, out)
})

// Stopping a file

test("the project's own clean-up after all files still runs when one file was stopped", LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  lead.write('vitest.config.ts', "export default { test: { testTimeout: 9000, globalSetup: ['./world.ts'] } }\n")
  lead.write('world.ts', `import { appendFileSync } from 'node:fs'
const tell = (line: string) => appendFileSync(${JSON.stringify(lead.log)}, line + '\\n')
export default () => (tell('world made'), () => tell('world gone'))
`)
  lead.write('promises/price/round.test.ts', promises(lead.log, `it('goes round for ever', () => { ${spin(40_000)} })`))
  const { ok, out } = await lead.run(['try'], { GUT_STOP_QUIET: '6000' })
  assert.equal(ok, false)
  assert.match(out, /stopped/, out)
  const count = (line) => lead.lines().filter((one) => one === line).length
  assert.ok(count('world made') > 0)
  assert.equal(count('world gone'), count('world made'))
})

test('where tests run as threads a file that waits for a program that never ends is ended too', LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  lead.write('vitest.config.ts', "export default { test: { testTimeout: 9000, pool: 'threads' } }\n")
  lead.write('promises/price/round.test.ts', promises(lead.log, `it('waits for a program', () => { execFileSync(process.execPath, ['-e', 'setTimeout(() => {}, 80000)']) })`))
  const since = Date.now()
  const { ok, out } = await lead.run(['try'], { GUT_STOP_QUIET: '6000' })
  assert.equal(ok, false, out)
  assert.ok(Date.now() - since < 60_000, `it was waited for ${Math.round((Date.now() - since) / 1000)} s:\n${out}`)
})

test('a file stuck before its first test is stopped, or gut says it cannot watch, also when Vitest words its messages otherwise', LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  // Vitest as it is, but for the one word gut listens for: changed while each of its processes loads it.
  const words = join(lead.base, 'words.mjs')
  writeFileSync(words, `import { registerHooks } from 'node:module'
import { appendFileSync } from 'node:fs'
const word = '__vitest_worker_request__'
registerHooks({ load(url, about, next) {
  const got = next(url, about)
  if (!url.includes('/vitest/dist/') || !got.source || !String(got.source).includes(word)) return got
  appendFileSync(${JSON.stringify(join(lead.base, 'changed.txt'))}, url + '\\n')
  return { ...got, source: String(got.source).replaceAll(word, '__vitest_worker_asks__') }
} })
`)
  lead.write('vitest.config.ts', "export default { test: { testTimeout: 9000, setupFiles: ['./ready.ts'] } }\n")
  lead.write('ready.ts', `import { expect } from 'vitest'\nif (expect.getState().testPath?.includes('stuck')) ${spin(40_000)}\n`)
  lead.write('promises/price/stuck.test.ts', promises(lead.log, `it('is reached late', () => { asked('reached') })`))
  const since = Date.now()
  const { ok, out } = await lead.run(['try'], { GUT_STOP_QUIET: '6000', NODE_OPTIONS: `--import=${pathToFileURL(words).href}` })
  assert.ok(readFileSync(join(lead.base, 'changed.txt'), 'utf8').split('\n').length > 2)
  assert.doesNotMatch(out, /the file itself/)
  assert.equal(ok, false, out)
  assert.ok(Date.now() - since < 30_000, `nobody stopped it in ${Math.round((Date.now() - since) / 1000)} s, and no line says so:\n${out}`)
})

test('the note of a running file holds the longest limit of the promises that run side by side', LIMIT, async (t) => {
  const lead = tools(t, startedToy(t))
  const seen = join(lead.base, 'notes.txt')
  lead.write('promises/price/beside.test.ts', promises(lead.log, `it.concurrent('takes long', async () => {
  await sleep(1500)
  const at = dirname(process.env.GUT_USES!)
  writeFileSync(${JSON.stringify(seen)}, readdirSync(at).filter((f) => f.endsWith('.case')).map((f) => readFileSync(join(at, f), 'utf8')).join('\\n'))
}, 900_000)
it.concurrent('is short', async () => {}, 1000)`))
  const { ok, out } = await lead.run(['quick', 'price/beside'])
  assert.ok(ok, out)
  assert.equal(JSON.parse(readFileSync(seen, 'utf8')).limit, 900_000, 'after the short one it may be stopped inside its own limit')
})

// Links

test('a mend does not write through a link into a file outside the project', ON_LINUX, async (t) => {
  const lead = tools(t, startedToy(t))
  const mend = join(lead.base, 'untab.mjs')
  writeFileSync(mend, `import { readFileSync, writeFileSync } from 'node:fs'
for (const f of process.argv.slice(2)) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\\t', ' '))
`)
  lead.set({ checks: [{ name: 'no tabs', run: ['tabs.mjs'], files: '\\.ts$', mend: [mend] }] })
  const outside = join(lead.base, 'outside.ts')
  const text = 'export const mine =\t1\n'
  writeFileSync(outside, text)
  symlinkSync(outside, join(lead.root, 'src', 'out.ts'))
  const { out } = await lead.run(['try'])
  assert.equal(readFileSync(outside, 'utf8'), text, out)
})
