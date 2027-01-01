// BUILD-368: what its reader had only read, and what came up while it was mended. By the one who mended it.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { replaceSeen } from '../lib/mend.mjs'
import { bin, startedToy } from './toy.mjs'

const LIMIT = { timeout: 180_000 }
const folder = (t) => {
  const at = mkdtempSync(join(tmpdir(), 'gut-more-'))
  t.after(() => rmSync(at, { recursive: true, force: true }))
  return at
}
/** gut with an environment of its own; stopped with its test. */
const gut = (t, lead, args, env = {}) => {
  const child = spawn(process.execPath, [bin, ...args], { cwd: lead.root, env: { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', ...env } })
  t.after(() => child.kill('SIGTERM'))
  let out = ''
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (out += data))
  return new Promise((done) => child.on('close', (code) => done({ ok: code === 0, out })))
}

test('a change that makes everything hang is red at the twentieth promise or hook out of time, says so, and waits for none of them twice', LIMIT, async (t) => {
  const lead = startedToy(t)
  const log = join(lead.base, 'asked.txt')
  const head = `import { appendFileSync } from 'node:fs'
import { beforeAll, describe, it } from 'vitest'
const never = (line: string) => () => (appendFileSync(${JSON.stringify(log)}, line + '\\n'), new Promise<void>(() => {}))
`
  lead.write('promises/price/hang.test.ts', `${head}for (let n = 0; n < 40; n++)
  if (n % 2) it('late ' + n, never('late ' + n), 200)
  else describe('group ' + n, () => {
    beforeAll(never('hook ' + n), 200)
    it('waits for it', () => {})
  })
`)
  const { ok, out } = await gut(t, lead, ['try'])
  assert.equal(ok, false, out)
  assert.match(out, /out of time/)
  assert.match(out, /twenty promises ran out of time, so the run was ended there/)
  assert.match(out, /stopped at the twentieth promise out of time/)
  const asked = readFileSync(log, 'utf8').split('\n').filter(Boolean)
  assert.equal(new Set(asked).size, asked.length, `asked twice: ${asked}`)
  assert.ok(asked.length >= 20 && asked.length < 40, `${asked.length} of 40 were waited for`)
})

test('a mend writes over a file only while it is as it was seen', (t) => {
  const at = folder(t)
  const [file, beside] = ['price.ts', 'beside'].map((name) => join(at, name))
  const [seen, mended] = ['a\tb', 'a  b'].map((text) => Buffer.from(text))
  writeFileSync(file, 'a\tb and mine')
  assert.equal(replaceSeen(file, seen, mended, { beside }), false)
  assert.equal(readFileSync(file, 'utf8'), 'a\tb and mine')
  rmSync(file)
  assert.equal(replaceSeen(file, seen, mended, { beside }), false)
  assert.deepEqual(readdirSync(at), [], 'a deleted file does not come back, and nothing lies beside it')
  writeFileSync(file, seen)
  assert.equal(replaceSeen(file, seen, mended, { beside }), true)
  assert.equal(readFileSync(file, 'utf8'), 'a  b')
  assert.deepEqual(readdirSync(at), ['price.ts'])
})

test('a mend that does not end is stopped with what it started, and nothing of it is taken', LIMIT, async (t) => {
  const lead = startedToy(t)
  const [pids, mend] = ['pids.txt', 'stuck.mjs'].map((name) => join(lead.base, name))
  writeFileSync(mend, `import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
for (const f of process.argv.slice(2)) writeFileSync(f, 'half')
const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 90000)'], { stdio: 'ignore' })
writeFileSync(${JSON.stringify(pids)}, process.pid + ' ' + child.pid)
setTimeout(() => {}, 90000)
`)
  const settings = join(lead.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), checks: [{ name: 'no tabs', run: ['tabs.mjs'], files: '\\.ts$', mend: [mend] }] }))
  lead.fine('settings', settings)
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  const text = lead.read('src/price.ts')
  const since = Date.now()
  const { ok, out } = await gut(t, lead, ['try'], { GUT_MEND_MOST: '3000' })
  assert.equal(ok, false, out)
  assert.ok(Date.now() - since < 60_000, 'it was waited for')
  assert.match(out, /no tabs: what should put it right failed[^]*NO {2}no tabs \([^]*a tab/)
  assert.equal(lead.read('src/price.ts'), text)
  const lives = (pid) => {
    try {
      return process.kill(pid, 0)
    } catch {
      return false
    }
  }
  await new Promise((done) => setTimeout(done, 500))
  assert.ok(existsSync(pids), out)
  assert.deepEqual(readFileSync(pids, 'utf8').split(' ').map(Number).filter(lives), [])
})
