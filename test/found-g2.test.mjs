// What the reading of group 2 of package 158 found. The first part was red when it was written, on 1 January 2027; the
// second part is green on the code as it was read, and each of its promises notices a wrong version that got past the others.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { pause, pauseWords, whyNotHere } from '../lib/hold.mjs'
import { makeToy } from './toy.mjs'

for (const name of ['GUT_HELD', 'GUT_NOW', 'GUT_NIGHT_AIR', 'GUT_NIGHT_WAIT', 'AIR_EACH', 'AIR_NIGHT', 'AIR_SSH']) delete process.env[name]
const own = dirname(import.meta.dirname)
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
async function until(what, isThere, most = 90e3) {
  for (const end = Date.now() + most; !isThere(); await rest(50)) assert.ok(Date.now() < end, `never came: ${what}`)
}
const linesOf = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : [])

const PRICE = 'promises/price/price.test.ts'
const MORE = 'promises/price/more.test.ts'
const promise = (words) => `import { expect, it } from 'vitest'\nimport { price } from '../../src/price'\nit('${words}', () => { expect(price(10)).toBe(20) })\n`

/** A project begun green. moon: what the other system does with `files`, its `n`-th call; green(file) says that line. */
function toy(t, { moon = '', far = {}, files = {}, checks = (at, all) => all, ...settings } = {}) {
  const clone = makeToy(t)
  const at = (name) => join(clone.base, name)
  writeFileSync(at('moon.mjs'), `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
const files = process.argv.slice(2)
appendFileSync(${JSON.stringify(at('log'))}, JSON.stringify(files) + '\\n')
const n = readFileSync(${JSON.stringify(at('log'))}, 'utf8').trim().split('\\n').length
const green = (file) => console.log(JSON.stringify({ file, passed: 1, failed: [] }))
${moon || 'files.forEach(green)'}
`)
  const first = JSON.parse(readFileSync(at('gut.json'), 'utf8'))
  const config = { ...first, ...settings, checks: checks(at, first.checks), far: { name: 'Moon', run: [at('moon.mjs')], parts: ['price'], red: 'MOON RED', ...far } }
  writeFileSync(at('gut.json'), JSON.stringify(config))
  for (const [file, text] of Object.entries(files)) clone.write(file, typeof text === 'function' ? text(at) : text)
  if (Object.keys(files).length > 0) {
    clone.git('add', '-A')
    clone.git('commit', '-qm', 'more files')
  }
  return { clone, lead: clone.lead, at, calls: () => linesOf(at('log')).map((line) => JSON.parse(line)), store: (name) => join(clone.root, '.git', 'gut', name) }
}
const begin = (one) => {
  const begun = one.clone.begin()
  assert.ok(begun.ok, begun.out)
  return one
}

const GATE = 'promises/price/gate.test.ts'
/** A promise that says it began, and ends once `may-end` is there. */
const gate = (at, more = '') => `import { appendFileSync, existsSync } from 'node:fs'
import { it } from 'vitest'
it('the gate opens${more}', async () => {
  appendFileSync(${JSON.stringify(at('marks'))}, 'began\\n')
  while (!existsSync(${JSON.stringify(at('may-end'))})) await new Promise((done) => setTimeout(done, 25))
}, 120_000)
`
function gated(t, more) {
  const one = toy(t, { files: { [GATE]: gate }, ...more })
  writeFileSync(one.at('may-end'), '')
  begin(one)
  rmSync(one.at('may-end'))
  rmSync(one.at('marks'))
  return { ...one, began: () => linesOf(one.at('marks')).length > 0 }
}

/** gut faults, paused while its first run is at work. Gives { said, go }. */
async function faultsPaused(t) {
  const { lead, at, began } = gated(t)
  let said = ''
  const run = lead.heard((text) => (said = text), 'faults', 'price')
  await until('the first run of gut faults', began)
  lead.fine('pause', 'a film is rendered')
  writeFileSync(at('may-end'), '')
  return { said: () => said, go: async () => (lead.fine('go'), run) }
}

/** A clone of gut with these tests, and a stand-in for the MacBook that does `macbook` and then ends with the code and words it gives. */
function gutClone(t, tests, macbook) {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
  const root = join(base, 'gut')
  const links = join(root, 'node_modules')
  t.after(() => {
    rmSync(links, { force: true })
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })
  for (const name of ['bin', 'lib', 'briefs', 'sepher-tools', 'package.json', 'pnpm-lock.yaml', '.node-version']) cpSync(join(own, name), join(root, name), { recursive: true })
  symlinkSync(realpathSync(join(own, 'node_modules')), links, 'junction')
  mkdirSync(join(root, 'test'))
  for (const name of tests) writeFileSync(join(root, 'test', name), "import test from 'node:test'\ntest('one', () => {})\n")
  writeFileSync(join(root, '.gitignore'), 'node_modules\n.given/\n')
  writeFileSync(join(base, 'macbook.mjs'), `import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const root = ${JSON.stringify(root)}
const files = process.argv.at(-1).split(' ').slice(1)
for await (const piece of process.stdin) void piece
const isFirst = !existsSync(${JSON.stringify(join(base, 'called'))})
writeFileSync(${JSON.stringify(join(base, 'called'))}, '')
const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' })
const commit = () => {
  writeFileSync(join(root, 'lib', 'newer.mjs'), '')
  git('add', '-A')
  git('commit', '-qm', 'newer')
}
const give = () => spawnSync(process.execPath, [join(root, 'bin', 'give.mjs'), '--away'], { cwd: root, encoding: 'utf8' })
let code = 0
${macbook}
console.log('MacBook: green, ' + files.length + ' files')
process.exit(code)
`)
  const git = (...args) => {
    const run = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    return run.stdout.trim()
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'toy')
  git('config', 'user.email', 'toy@example.test')
  git('add', '-A')
  git('commit', '-qm', 'the first')
  const version = () => git('rev-parse', '--short=10', 'HEAD')
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:GUT_|GIT_|AIR_|NODE_TEST_CONTEXT|NODE_OPTIONS)/.test(name)))
  Object.assign(env, { GUT_SLOTS: join(base, 'slots'), LANDING_GH: JSON.stringify([process.execPath, '-e', 'process.exit(1)']), AIR_SSH: JSON.stringify([process.execPath, join(base, 'macbook.mjs')]) })
  const give = () => {
    const run = spawnSync(process.execPath, ['bin/give.mjs', '--away'], { cwd: root, encoding: 'utf8', env })
    return { ok: run.status === 0, out: run.stdout + run.stderr }
  }
  const given = () => (existsSync(join(root, '.given', 'now')) ? readFileSync(join(root, '.given', 'now'), 'utf8').trim() : '')
  return { root, version, give, given }
}

// ---- found: red on 1 January 2027

test('gut faults that is at work when the computer is paused says what it waits for', async (t) => {
  const { said, go } = await faultsPaused(t)
  for (const end = Date.now() + 25e3; Date.now() < end && !/paused since/.test(said()); ) await rest(100)
  const heard = said()
  const ended = await go()
  assert.match(heard, /paused since \d\d:\d\d for a film is rendered/, `after 25 seconds it had said only: ${JSON.stringify(heard)}; at the end: ${ended.out}`)
})

test('a landing that is at work when the computer is paused comes to its end', async (t) => {
  const { lead, at, began, store } = gated(t)
  // The changed promise goes first and the rest after it, as in every landing whose known times are over a minute.
  const known = JSON.parse(readFileSync(store('times.json'), 'utf8'))
  writeFileSync(store('times.json'), JSON.stringify({ ...known, [PRICE]: { ...known[PRICE], ms: 400e3 } }))
  lead.write('src/rate.ts', 'export const RATE = 1 + 1\n')
  lead.write(GATE, gate(at, ' again'))
  let isOver = false
  let said = ''
  const landing = lead.heard((text) => (said = text), 'land', 'the same rate').then((one) => ((isOver = true), one))
  await until('the first run of the landing', began)
  lead.fine('pause', 'a film is rendered')
  writeFileSync(at('may-end'), '')
  for (const end = Date.now() + 40e3; Date.now() < end && !isOver; ) await rest(100)
  const [wasOver, heard] = [isOver, said]
  lead.fine('go')
  const { ok, out } = await landing
  assert.ok(ok, out)
  assert.ok(wasOver, `it stood still until gut go: ${heard}`)
})

test('no check of the project begins on this computer while it is paused', async (t) => {
  const one = begin(toy(t, { checks: (at, all) => [...all, { name: 'heavy', run: [at('heavy.mjs')], files: '\\.ts$' }], files: {} }))
  const { lead, at } = one
  writeFileSync(at('heavy.mjs'), `import { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(at('heavy'))}, 'ran\\n')\n`)
  lead.fine('pause', 'a film is rendered')
  lead.write('src/rate.ts', 'export const RATE = 1 + 1\n')
  let said = ''
  const run = lead.heard((text) => (said = text), 'try')
  await until('why it waits', () => /waiting: this computer is paused/.test(said))
  await rest(5000)
  const ran = linesOf(at('heavy'))
  lead.fine('go')
  const { ok, out } = await run
  assert.ok(ok, out)
  assert.deepEqual(linesOf(at('heavy')), ['ran'], 'it does run in the end')
  assert.deepEqual(ran, [], 'it ran under the pause')
})

test('giving out an older version never takes back a newer one that was given out while its tests were asked', (t) => {
  // While the first version is asked on the MacBook somebody commits, and gives out, the next one.
  const { version, give, given } = gutClone(t, ['a.test.mjs'], 'if (isFirst) {\n  commit()\n  const run = give()\n  if (run.status !== 0) console.log(run.stdout + run.stderr)\n}')
  const old = version()
  const { out } = give()
  assert.notEqual(version(), old, out)
  assert.equal(given(), version(), `everybody is back on ${old}: ${out}`)
})

test('one old test that never gives an answer does not keep the others from being asked night after night', (t) => {
  const OTHER = 'test/hidden/other.test.ts'
  const { lead, calls } = begin(toy(t, {
    nightOn: 'away',
    far: { parts: [], most: 1 },
    files: { 'test/hidden/broken.test.ts': promise('is broken'), [OTHER]: promise('another') },
    moon: "if (files.includes('test/hidden/broken.test.ts')) { console.log('the run broke off'); process.exit(75) }\nfiles.forEach(green)",
  }))
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  lead.fine('land', 'the same price')
  const told = [1, 2, 3].map(() => lead.gut('night').out)
  assert.ok(calls().flat().includes(OTHER), told.join('\n'))
})

// ---- promises that were missing: green on the code as it was read

test('a call that ends well with a line nobody can read has answered nothing', (t) => {
  const { lead } = begin(toy(t, { moon: "for (const file of files) console.log(JSON.stringify({ file, passed: 'all', failed: [] }))" }))
  const { ok, out } = lead.gut('far', PRICE)
  assert.equal(ok, false, out)
  assert.match(out, /no answer for/)
})

test('a call that ran out of its time has answered nothing, also when it then ends well', (t) => {
  const { lead } = begin(toy(t, { far: { minutes: 0.05 }, moon: "await new Promise((done) => process.stdin.once('end', done).resume())" }))
  const { ok, out } = lead.gut('far', PRICE)
  assert.equal(ok, false, out)
  assert.match(out, /no answer within/)
})

test('a file that is told red is red, also when its call ends well', (t) => {
  const { lead, calls } = begin(toy(t, { moon: "if (n > 4) process.exit(75)\nfor (const file of files) console.log(JSON.stringify({ file, passed: 0, failed: [{ name: 'dust', error: 'dust' }] }))" }))
  const { ok, out } = lead.gut('far', PRICE)
  assert.equal(ok, false, out)
  assert.match(out, /NO {2}red on Moon/)
  assert.equal(calls().length, 1)
})

test('after a red there gut far makes no further call', (t) => {
  const { lead, calls } = begin(toy(t, {
    far: { most: 1 },
    files: { [MORE]: promise('more') },
    moon: "for (const file of files) console.log(JSON.stringify({ file, passed: 0, failed: [{ name: 'dust', error: 'dust' }] }))\nconsole.log('MOON RED')\nprocess.exit(1)",
  }))
  assert.equal(lead.gut('far', MORE, PRICE).ok, false)
  assert.equal(calls().length, 1)
})

test('what gut far asked counts for nothing when the files it sent were changed meanwhile', (t) => {
  const { lead, calls } = begin(toy(t, { moon: "if (n === 1) writeFileSync('src/new.ts', 'export const NEW = 1\\n')\nfiles.forEach(green)" }))
  lead.write('src/rate.ts', 'export const RATE = 1 + 1\n')
  lead.gut('far', PRICE)
  assert.doesNotMatch(lead.fine('land', 'the same rate'), /green there before/)
  assert.equal(calls().length, 2)
})

test('a call that says green and does not end well gives nothing out', (t) => {
  const { give, given } = gutClone(t, ['a.test.mjs'], 'code = 1')
  const { ok, out } = give()
  assert.equal(ok, false, out)
  assert.equal(given(), '')
})

test('a commit made while the tests are asked is not given out with them', (t) => {
  const { root, version, give, given } = gutClone(t, ['a.test.mjs'], 'if (isFirst) commit()')
  const asked = version()
  const { ok, out } = give()
  assert.ok(ok, out)
  assert.notEqual(version(), asked)
  assert.equal(given(), asked)
  assert.ok(!existsSync(join(root, '.given', asked, 'lib', 'newer.mjs')), 'and nothing of it lies there')
})

test('gut faults that is at work when the computer is paused plants nothing until gut go', async (t) => {
  const { said, go } = await faultsPaused(t)
  await rest(20e3)
  const heard = said()
  const { out } = await go()
  assert.match(out, /faults planted/)
  assert.doesNotMatch(heard, /faults planted/)
})

test('a pause of last week still holds, and the token of a lock that is gone is no way past it', (t) => {
  const slots = mkdtempSync(join(tmpdir(), 'gut-toy-'))
  const was = process.env.GUT_SLOTS
  process.env.GUT_SLOTS = slots
  t.after(() => {
    delete process.env.GUT_HELD
    if (was === undefined) delete process.env.GUT_SLOTS
    else process.env.GUT_SLOTS = was
    rmSync(slots, { recursive: true, force: true })
  })
  assert.ok(pause('a film is rendered'))
  writeFileSync(join(slots, 'paused'), JSON.stringify({ ...JSON.parse(readFileSync(join(slots, 'paused'), 'utf8')), since: Date.now() - 7 * 24 * 3600e3 }))
  assert.match(pauseWords() ?? '', /a film is rendered/)
  process.env.GUT_HELD = 'a token of yesterday'
  assert.match(whyNotHere() ?? '', /a film is rendered/)
})

test('a night asks a hundred old tests at most and says how many were left out', (t) => {
  const names = Array.from({ length: 102 }, (_, n) => `test/hidden/o${n + 100}.test.ts`)
  const { lead, calls } = begin(toy(t, { nightOn: 'away', far: { parts: [] }, files: Object.fromEntries(names.map((name) => [name, promise('old')])) }))
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  lead.fine('land', 'the same price')
  const out = lead.fine('night')
  assert.equal(calls().flat().filter((file) => file.startsWith('test/hidden/')).length, 100)
  // With the one the project had before.
  assert.match(out, /old tests: 3 more touch what landed and were left out/)
})
