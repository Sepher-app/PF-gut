// Fixed name: sweep(folder, leaves = [], now = Date.now(), until = Infinity) in lib/sweep.mjs. `leaves` are the rules of a
// project as its settings give them, [{ name, hours, empty }]; gut's own list is always asked beside them.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { openStore } from '../lib/store.mjs'
import { sweep } from '../lib/sweep.mjs'
import { git } from '../lib/git.mjs'

const slots = pathToFileURL(join(import.meta.dirname, '..', 'lib', 'slots.mjs')).href
const HOUR = 3600e3
const own = (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'disk-test-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}
const LEAVES = [{ name: 'miniflare-', hours: 6 }, { name: 'board-pack-', hours: 24 }, { name: 'board-no-hooks-', hours: 24, empty: true }]
const MINI = `miniflare-${'a1'.repeat(16)}`

test('what stopped tests left behind goes after a while; what is new, what nobody knows and what the product still uses stays', (t) => {
  const folder = own(t)
  const made = (name, hours, file = 'x') => {
    mkdirSync(join(folder, name), { recursive: true })
    const then = (Date.now() - hours * HOUR) / 1000
    if (file) {
      writeFileSync(join(folder, name, file), 'x')
      utimesSync(join(folder, name, file), then, then)
    }
    utimesSync(join(folder, name), then, then)
  }
  made(MINI, 7)
  made(`miniflare-${'b2'.repeat(16)}`, 1)
  made('miniflare-notes', 99)
  made('board-pack-AbC123', 25)
  made('board-pack-New123', 2)
  made('board-no-hooks-Empty1', 25, null)
  made('board-no-hooks-Full12', 25)
  made('board-start-check-AbC123', 99)
  made('board-attempts', 99)
  made('gut-slots', 99)
  made('my photos', 999)
  assert.equal(sweep(folder, LEAVES), 3)
  assert.deepEqual(readdirSync(folder).sort(), ['board-attempts', 'board-no-hooks-Full12', 'board-pack-New123', 'board-start-check-AbC123', 'gut-slots', `miniflare-${'b2'.repeat(16)}`, 'miniflare-notes', 'my photos'])
})

test('a sweep never goes through a link: what stands behind it stays', (t) => {
  const folder = own(t)
  const real = join(folder, 'real')
  mkdirSync(real)
  writeFileSync(join(real, 'work.txt'), 'mine')
  mkdirSync(join(folder, MINI))
  symlinkSync(real, join(folder, MINI, 'node_modules'), 'junction')
  symlinkSync(real, join(folder, 'board-pack-Link12'), 'junction')
  sweep(folder, LEAVES, Date.now() + 48 * HOUR)
  assert.equal(existsSync(join(folder, MINI)), false)
  assert.equal(readFileSync(join(real, 'work.txt'), 'utf8'), 'mine')
})

test('with little disk left only one run goes at a time, and it says why', async (t) => {
  const folder = own(t)
  const log = join(folder, 'log')
  writeFileSync(log, '')
  const code = `import { withSlot } from ${JSON.stringify(slots)}
import { appendFileSync } from 'node:fs'
await withSlot(4, async () => {
  appendFileSync(process.env.LOG, 'in\\n')
  await new Promise((d) => setTimeout(d, 400))
  appendFileSync(process.env.LOG, 'out\\n')
}, { say: (words) => appendFileSync(process.env.LOG + '.said', words + '\\n'), train: process.env.TRAIN === '1', small: process.env.SMALL === '1' })
process.exit()`
  const run = (extra) =>
    new Promise((done) =>
      spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, GUT_SLOTS: join(folder, 'slots'), GUT_DISK: String(2 ** 30), LOG: log, ...extra }, stdio: 'inherit' }).once('exit', done),
    )
  assert.deepEqual(await Promise.all([run({}), run({}), run({ TRAIN: '1' }), run({ SMALL: '1' })]), [0, 0, 0, 0])
  assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), Array(4).fill(['in', 'out']).flat())
  assert.match(readFileSync(`${log}.said`, 'utf8'), /less than 10 GB of disk/)
})

test('the list of what each test touches is kept packed, and one an older gut wrote plain is still read and can be packed', (t) => {
  const folder = own(t)
  git(['init', '-q', '-b', 'day', folder])
  const id = ['-c', 'user.name=t', '-c', 'user.email=t@example.com']
  const commit = () => (git([...id, '-C', folder, 'commit', '-q', '--allow-empty', '-m', 'x']), git(['-C', folder, 'rev-parse', 'HEAD']).out.trim())
  const [one, two, three] = [commit(), commit(), commit()]
  const gut = join(folder, '.git', 'gut')
  mkdirSync(join(gut, 'uses'), { recursive: true })
  writeFileSync(join(gut, 'home.json'), JSON.stringify({ branch: 'day', start: one }))
  const plain = { 'a.test.ts': { ran: ['a.ts'] } }
  writeFileSync(join(gut, 'uses', `${one}.json`), JSON.stringify(plain))
  const store = openStore(join(folder, '.git'))
  assert.deepEqual(store.uses(one), plain)
  const none = store.uses(two)
  assert.ok(!none || Object.keys(none).length === 0, 'a version is not told by the list of an older one')
  const big = { 'b.test.ts': { ran: Array(5000).fill('packages/engine/src/work/engine.ts') } }
  store.saveUses(three, big)
  assert.deepEqual(store.uses(three), big)
  assert.equal(store.packUses(), 1)
  assert.deepEqual(readdirSync(join(gut, 'uses')).sort(), [`${one}.json.gz`, `${three}.json.gz`].sort())
  assert.deepEqual([store.uses(one), store.uses(three)], [plain, big])
})
