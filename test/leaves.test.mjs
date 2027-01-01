// What gut and the tests of a project leave behind: temporary folders, lists of what tests touch, notes of landings.
//
// Fixed names, for whoever builds it:
//   GUT_SWEEP=now         this command sweeps whatever the hour of the last sweep (temporary folders, lists, notes of
//                         landings), and ends only when that sweep has ended. Without it: at most once an hour for each
//                         set of rules, beside the run.
//   GUT_RUNNER_TEMP       the folder that is swept beside the temp folder, in place of C:/sepher-ci/home/tmp.
//   GUT_NO_SWEEP=1        as today: nothing is swept, also with GUT_SWEEP=now.
//   leaves                in the project's settings: [{ name, hours, empty }]
// Ages are read from the time of the last change (mtime), as these tests move that time instead of waiting.
// The day of a list is a day of UTC here (TZ=UTC), so that the computer's own day and UTC are the same.
// `gut try` with nothing changed is the command that sweeps here: it asks no test and is quick.
//
// Everything lies in a folder of this file's own. On Windows nothing runs until GUT_RUNNER_TEMP is built: without it
// the real folder of the test runner would be swept.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, lstatSync, lutimesSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import nodeTest, { after } from 'node:test'
import { unlinkModules } from '../lib/modules.mjs'
import { bin, makeToy, startedToy } from './toy.mjs'

const top = dirname(import.meta.dirname)
const mayRun = process.platform !== 'win32' || readFileSync(join(top, 'lib', 'sweep.mjs'), 'utf8').includes('GUT_RUNNER_TEMP')
const test = (name, work) => nodeTest(name, { skip: mayRun ? false : 'GUT_RUNNER_TEMP is not built yet: the real temp folder of the runner would be swept' }, work)

const NEST = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
// Whatever the toy itself runs sees this folder as the temp folder, and sweeps nothing.
for (const name of ['TMPDIR', 'TEMP', 'TMP']) process.env[name] = NEST
process.env.GUT_NO_SWEEP = '1'
process.env.GUT_RUNNER_TEMP = join(NEST, 'no-runner')
delete process.env.GUT_SWEEP
after(() => rmSync(NEST, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

const MINUTE = 1 / 60
const HOUR = 3600e3
const DAY = 24 * HOUR
/** The same made-up numbers every time. */
function dice(seed) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32
  }
  const of = (list) => list[Math.floor(next() * list.length)]
  const word = (length, letters = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789') => Array.from({ length }, () => of(letters)).join('')
  return { next, of, word }
}
const setAge = (path, hours) => {
  const then = new Date(Date.now() - hours * HOUR)
  utimesSync(path, then, then)
}
/** The same for all that lies below, the links themselves too and never what is behind them. */
function setAges(path, hours) {
  const about = lstatSync(path)
  if (about.isDirectory()) for (const name of readdirSync(path)) setAges(join(path, name), hours)
  const then = new Date(Date.now() - hours * HOUR)
  lutimesSync(path, then, then)
}
/** A folder that was last changed `own` hours ago, with one thing in it, or deep in it, that was changed `kid` hours ago. */
function lay(temp, name, { own = 999, kid = own, holds = 'file' } = {}) {
  const at = join(temp, name)
  mkdirSync(at)
  if (holds === 'file') writeFileSync(join(at, 'x.txt'), name)
  if (holds === 'folder') mkdirSync(join(at, 'x.txt'))
  if (holds === 'deep') {
    mkdirSync(join(at, 'x.txt', 'a', 'b'), { recursive: true })
    writeFileSync(join(at, 'x.txt', 'a', 'b', 'deep.txt'), name)
    setAges(join(at, 'x.txt'), own)
    setAge(join(at, 'x.txt', 'a', 'b', 'deep.txt'), kid)
  } else if (holds !== 'nothing') setAge(join(at, 'x.txt'), kid)
  setAge(at, own)
  return at
}
const settle = (lead, more) => {
  const file = join(lead.base, 'more.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(join(lead.base, 'gut.json'), 'utf8')), ...more }))
  return lead.gut('settings', file)
}
/** A project on its day branch, with a temp folder of its own. */
function world(t, leaves) {
  const lead = startedToy(t)
  const temp = mkdtempSync(join(NEST, 'temp-'))
  const env = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', TMPDIR: temp, TEMP: temp, TMP: temp, TZ: 'UTC', GUT_SWEEP: 'now' }
  delete env.GUT_NO_SWEEP
  if (leaves) {
    const set = settle(lead, { leaves })
    assert.ok(set.ok, set.out)
  }
  const later = (args, more = {}) =>
    new Promise((done) => {
      const child = spawn(process.execPath, [bin, ...args], { cwd: lead.root, env: { ...env, ...more }, windowsHide: true })
      let out = ''
      for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (d) => (out += d))
      child.on('close', (code) => done({ ok: code === 0, out }))
    })
  const gut = (args, more = {}) => {
    const run = spawnSync(process.execPath, [bin, ...args], { cwd: lead.root, encoding: 'utf8', env: { ...env, ...more } })
    return { ok: run.status === 0, out: run.stdout + run.stderr }
  }
  return {
    lead,
    temp,
    gut,
    later,
    store: join(lead.clone.root, '.git', 'gut'),
    sweep(more) {
      const run = gut(['try'], more)
      assert.ok(run.ok, run.out)
      return run.out
    },
  }
}
/** A program that lives until the test has ended. */
async function living(t) {
  const child = spawn(process.execPath, ['-e', 'console.log(1); setInterval(() => {}, 1000)'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
  t.after(() => child.kill())
  await new Promise((done) => child.stdout.once('data', done))
  return child.pid
}
/** Higher than any system gives. */
const deadPid = (n) => 2 ** 30 + n

// ---- 1 and 3: which temporary folders go

test('of hundreds of temporary folders only those go that carry a known name with a random ending, are old enough by the newest change of anything in them, however deep, and are empty where they have to be', (t) => {
  const rules = [
    { name: 'sepher-no-hooks-', hours: 24, empty: true },
    { name: 'sepher-headline-', hours: 6 },
    { name: 'miniflare-', hours: 8 },
    { name: 'licence promises ', hours: 48 },
    { name: 'toy+pack-', hours: 7 },
  ]
  const { temp, sweep } = world(t, rules)
  const { of, word } = dice(369)
  const count = { gone: 0, name: 0, freshInside: 0, freshDeep: 0, freshItself: 0, justUnder: 0, justOver: 0, notEmpty: 0 }
  const laid = new Map()
  for (let n = 0; n < 1000; n++) {
    const rule = of(rules)
    const [isRight, name] = of([
      ...Array(6).fill([true, rule.name + word(6)]),
      [true, rule.name + word(32, '0123456789abcdef')],
      [false, `${rule.name}${word(6)}-kept`],
      [false, `${rule.name}my-${word(6)}`],
      [false, `${rule.name}${word(6)}.bak`],
      [false, `${rule.name}${word(6)} (2)`],
      [false, `my ${rule.name}${word(6)}`],
      [false, `x${rule.name}${word(6)}`],
      [false, `${rule.name.toUpperCase()}${word(6)}`],
      [false, `${rule.name.slice(0, -1)}${word(6)}`],
    ])
    if (laid.has(name)) continue
    const age = () => of([0, rule.hours / 2, rule.hours - 6 * MINUTE, rule.hours + 3 * MINUTE, rule.hours * 2, 900])
    const holds = of(['file', 'folder', 'deep', 'deep', 'nothing'])
    const own = of([age(), 900])
    const kid = of([age(), 900])
    lay(temp, name, { own, kid, holds })
    const newest = holds === 'nothing' ? own : Math.min(own, kid)
    const isOld = newest > rule.hours
    const isAllowed = !rule.empty || holds === 'nothing'
    laid.set(name, { goes: isRight && isOld && isAllowed, holds })
    if (!isRight && isOld && isAllowed) count.name++
    if (!isRight || !isAllowed) {
      if (isRight && isOld) count.notEmpty++
      continue
    }
    if (isOld) count.gone++
    if (isOld && newest < rule.hours + 0.1) count.justOver++
    if (!isOld && newest > rule.hours - 0.2) count.justUnder++
    if (!isOld && own > rule.hours) count[holds === 'deep' ? 'freshDeep' : 'freshInside']++
    if (!isOld && kid > rule.hours) count.freshItself++
  }
  for (const [what, least] of Object.entries({ gone: 60, name: 60, freshInside: 15, freshDeep: 10, freshItself: 15, justUnder: 8, justOver: 8, notEmpty: 10 })) assert.ok(count[what] >= least, `${what} came only ${count[what]} times`)
  sweep()
  const there = new Set(readdirSync(temp))
  assert.deepEqual([...laid].filter(([name, { goes }]) => !goes && !there.has(name)).map(([name]) => name), [], 'taken, and had to stay')
  assert.deepEqual([...laid].filter(([name, { goes }]) => goes && there.has(name)).map(([name]) => name), [], 'left, and had to go')
  for (const [name, { goes, holds }] of laid) if (!goes && holds !== 'nothing') assert.ok(existsSync(join(temp, name, 'x.txt')), `${name} was emptied`)
})

test('a known name with nothing behind it, or with an ending too short to be random, is somebody\'s own folder and stays', (t) => {
  const { temp, sweep } = world(t, [{ name: 'miniflare-', hours: 6 }, { name: 'sepher', hours: 6 }])
  const names = ['miniflare-', 'miniflare-notes', 'sepher', 'sepher-app', 'sepher2']
  for (const name of names) lay(temp, name)
  lay(temp, 'miniflare-AbC123')
  sweep()
  assert.deepEqual(readdirSync(temp).filter((name) => /mini|seph/.test(name)).sort(), names.sort())
})

test('a file that carries the name of a temporary folder is no folder, and stays', (t) => {
  const { temp, sweep } = world(t, [{ name: 'sepher-headline-', hours: 6 }])
  const file = join(temp, 'sepher-headline-AbC123')
  writeFileSync(file, 'mine')
  setAge(file, 999)
  sweep()
  assert.equal(readFileSync(file, 'utf8'), 'mine')
})

test('the lists gut itself leaves as files go by the same age as its folders, and a file that only looks like one stays', (t) => {
  const { temp, sweep } = world(t)
  const file = (name, hours) => {
    writeFileSync(join(temp, name), 'x')
    setAge(join(temp, name), hours)
    return name
  }
  const goes = ['gut-index-4321-k3j9x2ab7q', 'gut-out-17-0a1b2c3d4e5'].map((name) => file(name, 30))
  const stays = ['gut-index-4321-freshk3j9x', 'gut-out-17-fresh0a1b2'].map((name) => file(name, 5))
  for (const name of ['gut-index-notes.txt', 'gut-out-4321-k3j9x2ab7q.txt', 'my gut-index-4321-k3j9x2ab7q', 'gut-index-']) stays.push(file(name, 999))
  sweep()
  const there = readdirSync(temp)
  assert.deepEqual(goes.filter((name) => there.includes(name)), [])
  assert.deepEqual(stays.filter((name) => !there.includes(name)), [])
})

test('without a word in the settings only what gut itself makes goes; what tests of a project make stays', (t) => {
  const { temp, sweep } = world(t)
  const own = ['gut-run-AbC123', 'gut-exam-AbC123', 'gut-give-AbC123', 'gut-toy-AbC123']
  const others = ['sepher-no-hooks-AbC123', 'sepher-headline-AbC123', 'board-pack-AbC123', `miniflare-${'a1'.repeat(16)}`, 'gut-slots', 'gut-notes-AbC123', 'my gut-run-AbC123', 'gut-run-of-mine-AbC123']
  for (const name of [...own, ...others]) lay(temp, name)
  for (const name of own) lay(temp, name.replace('AbC123', 'New456'), { own: 5 })
  sweep()
  const there = readdirSync(temp)
  assert.deepEqual(own.filter((name) => there.includes(name)), [])
  assert.deepEqual(others.filter((name) => !there.includes(name)), [])
  assert.deepEqual(own.filter((name) => !there.includes(name.replace('AbC123', 'New456'))), [], 'nothing is taken before six hours')
})

test('a folder of a known name goes only where temporary folders lie: not beside them, not inside another folder, not in the project', (t) => {
  const { temp, lead, sweep } = world(t, [{ name: 'sepher-headline-', hours: 6 }])
  mkdirSync(join(temp, 'my photos'))
  const kept = [NEST, join(temp, 'my photos'), lead.base, lead.clone.root].map((folder) => lay(folder, 'sepher-headline-AbC123'))
  const goes = lay(temp, 'sepher-headline-AbC123')
  sweep()
  assert.equal(existsSync(goes), false)
  for (const at of kept) assert.ok(existsSync(join(at, 'x.txt')), at)
  rmSync(kept[0], { recursive: true })
})

test('the temp folder of the test runner is swept by the same rules', (t) => {
  const { temp, sweep } = world(t, [{ name: 'sepher-headline-', hours: 6 }])
  const runner = mkdtempSync(join(NEST, 'runner-'))
  const goes = [lay(temp, 'sepher-headline-AbC123'), lay(runner, 'sepher-headline-AbC123')]
  const stays = [lay(runner, 'sepher-headline-New456', { kid: 1 }), lay(runner, 'my photos')]
  sweep({ GUT_RUNNER_TEMP: runner })
  assert.deepEqual(goes.map(existsSync), [false, false])
  assert.deepEqual(stays.map(existsSync), [true, true])
})

test('what stands behind a link is never touched, wherever the link lies', (t) => {
  const { temp, sweep } = world(t, [{ name: 'sepher-headline-', hours: 6 }, { name: 'sepher-no-hooks-', hours: 6, empty: true }])
  const mine = mkdtempSync(join(NEST, 'mine-'))
  mkdirSync(join(mine, 'deep'))
  for (const file of ['work.txt', join('deep', 'more.txt')]) writeFileSync(join(mine, file), 'mine')
  mkdirSync(join(mine, 'bare'))
  for (const path of [join(mine, 'deep'), join(mine, 'bare'), mine]) setAge(path, 999)
  // The known name itself is a link; a link lies in the folder; one lies deep in it.
  symlinkSync(mine, join(temp, 'sepher-headline-Link12'), 'junction')
  symlinkSync(join(mine, 'bare'), join(temp, 'sepher-no-hooks-Link12'), 'junction')
  const one = lay(temp, 'sepher-headline-OneAbC', { holds: 'nothing' })
  symlinkSync(mine, join(one, 'node_modules'), 'junction')
  const two = lay(temp, 'sepher-headline-TwoAbC', { holds: 'folder' })
  mkdirSync(join(two, 'x.txt', 'inner'))
  symlinkSync(mine, join(two, 'x.txt', 'inner', 'node_modules'), 'junction')
  for (const name of readdirSync(temp)) if (name.startsWith('sepher-')) setAges(join(temp, name), 999)
  sweep()
  assert.deepEqual([one, two].map(existsSync), [false, false], 'the folder around the link goes')
  assert.deepEqual(readdirSync(mine).sort(), ['bare', 'deep', 'work.txt'])
  for (const file of ['work.txt', join('deep', 'more.txt')]) assert.equal(readFileSync(join(mine, file), 'utf8'), 'mine')
})

nodeTest('a temporary folder that cannot be taken stays for the next sweep, and those behind it go all the same', { skip: !mayRun || process.getuid?.() === 0 ? 'not on Windows before GUT_RUNNER_TEMP is built, and not as root' : false }, async (t) => {
  const { temp, sweep } = world(t, [{ name: 'sepher-headline-', hours: 6 }])
  const held = lay(temp, 'sepher-headline-AAAAAA', { holds: 'folder' })
  const inner = join(held, 'x.txt')
  writeFileSync(join(inner, 'open.txt'), 'open')
  let free
  if (process.platform === 'win32') {
    const child = spawn(process.execPath, ['-e', 'console.log(1); setInterval(() => {}, 1000)'], { cwd: inner, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
    await new Promise((done) => child.stdout.once('data', done))
    // Asked for twice: a program ends only once, so that is listened for from the start.
    const ended = new Promise((done) => child.once('exit', done))
    free = () => (child.kill(), ended)
  } else {
    chmodSync(inner, 0o555)
    free = async () => existsSync(inner) && chmodSync(inner, 0o755)
  }
  const old = () => setAges(held, 999)
  try {
    old()
    const others = ['BBBBBB', 'ZZZZZZ', '000000'].map((end) => lay(temp, `sepher-headline-${end}`))
    sweep()
    assert.ok(existsSync(held))
    assert.deepEqual(others.map(existsSync), [false, false, false])
    await free()
    old()
    sweep()
    assert.equal(existsSync(held), false, 'taken once nobody holds it')
  } finally {
    await free()
  }
})

nodeTest('a temporary folder with a part that cannot be read stays whole, as nobody knows how old it is', { skip: process.platform === 'win32' || process.getuid() === 0 ? 'not on Windows, and not as root' : false }, (t) => {
  const { temp, sweep } = world(t, [{ name: 'sepher-headline-', hours: 6 }])
  const closed = lay(temp, 'sepher-headline-AAAAAA')
  const inner = join(closed, 'inner', 'closed')
  mkdirSync(inner, { recursive: true })
  const other = lay(temp, 'sepher-headline-BBBBBB')
  setAges(closed, 999)
  chmodSync(inner, 0)
  try {
    sweep()
    assert.deepEqual([join(closed, 'x.txt'), inner, other].map(existsSync), [true, true, false])
  } finally {
    chmodSync(inner, 0o755)
  }
})

test('old folders go by themselves beside an ordinary run, and never when somebody said no sweep', async (t) => {
  const { temp, sweep } = world(t, [{ name: 'sepher-headline-', hours: 6 }])
  const old = lay(temp, 'sepher-headline-AbC123')
  const fresh = lay(temp, 'sepher-headline-New456', { kid: 1 })
  sweep({ GUT_NO_SWEEP: '1' })
  assert.ok(existsSync(old))
  sweep({ GUT_SWEEP: '', GUT_SLOTS: join(temp, 'my slots') })
  for (let n = 0; n < 300 && existsSync(old); n++) await new Promise((done) => setTimeout(done, 100))
  assert.equal(existsSync(old), false)
  assert.ok(existsSync(fresh))
})

test('each set of rules has its own sweep within the hour, and the same rules do not sweep twice in it', async (t) => {
  const one = world(t, [{ name: 'sepher-one-', hours: 6 }])
  const two = world(t, [{ name: 'sepher-two-', hours: 6 }])
  // Two projects on one computer.
  const { temp } = one
  const shared = { GUT_SWEEP: '', GUT_SLOTS: join(one.lead.base, 'shared slots'), TMPDIR: temp, TEMP: temp, TMP: temp }
  const gone = async (at) => {
    for (let n = 0; n < 300 && existsSync(at); n++) await new Promise((done) => setTimeout(done, 100))
    return !existsSync(at)
  }
  const first = lay(temp, 'sepher-one-AbC123')
  one.sweep(shared)
  assert.ok(await gone(first))
  const again = lay(temp, 'sepher-one-DeF456')
  const other = lay(temp, 'sepher-two-AbC123')
  one.sweep(shared)
  two.sweep(shared)
  assert.ok(await gone(other), 'the second project waits for no hour of the first')
  await new Promise((done) => setTimeout(done, 3000))
  assert.ok(existsSync(again), 'the first has swept within the hour')
})

// ---- 2: what the settings may say

test('settings with a beginning that is too short or could mean more than one name, an age under six hours or a word nobody knows are refused, and those before them stay', (t) => {
  const lead = startedToy(t)
  const inForce = () => readFileSync(join(lead.clone.root, '.git', 'gut', 'gut.json'), 'utf8')
  const good = [[], [{ name: 'sepher', hours: 6 }], [{ name: 'sepher-no-hooks-', hours: 24, empty: true }], [{ name: 'licence promises ', hours: 48, empty: false }]]
  for (const leaves of good) {
    const run = settle(lead, { leaves })
    assert.ok(run.ok, `${JSON.stringify(leaves)}: ${run.out}`)
  }
  const before = inForce()
  const names = ['', 'a', 'board', 'gut-', '*', 'sepher-*', 'sepher-?-x', 'sepher/x-', '/sepher-', 'sepher\\x-', 'C:\\sepher-', '../sepher-', '..', '......', 'sepher..x-', 'sepher.x-', null, undefined, 1234567, ['sepher-x-']]
  const hours = [0, -24, 1, 5, 5.99, null, undefined, '24', 'long', true]
  const bad = [
    ...names.map((name) => [{ name, hours: 24 }]),
    ...hours.map((age) => [{ name: 'sepher-x-', hours: age }]),
    // The word that keeps full folders, mistyped, would let them go.
    [{ name: 'sepher-x-', hours: 24, emtpy: true }],
    [{ name: 'sepher-x-', hours: 24 }, { name: 'sep', hours: 24 }],
    { name: 'sepher-x-', hours: 24 },
    'sepher-x-',
    ['sepher-x-'],
    [null],
  ]
  for (const leaves of bad) {
    const run = settle(lead, { leaves })
    assert.equal(run.ok, false, `taken: ${JSON.stringify(leaves)}`)
    assert.match(run.out, /leaves/, `it says where: ${run.out}`)
    assert.equal(inForce(), before, `written all the same: ${JSON.stringify(leaves)}`)
  }
})

test('a day begins with good rules for temporary folders, and not with one that could take too much', (t) => {
  for (const [name, isGood] of [['gut', false], ['sepher-x-', true]]) {
    const clone = makeToy(t)
    const file = join(clone.base, 'gut.json')
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), leaves: [{ name, hours: 24 }] }))
    const begun = clone.begin()
    assert.equal(begun.ok, isGood, begun.out)
    if (!isGood) assert.match(begun.out, /leaves/)
  }
})

test('a rule written past the settings check takes nothing, neither every folder nor a fresh one', (t) => {
  const { temp, store, lead, gut } = world(t)
  const kept = ['AbC123', 'sAbC123', 'sepher-x-AbC123', 'my photos'].map((name) => lay(temp, name, { own: 7 }))
  kept.push(lay(temp, 'sepher-x-New456', { own: 1 }))
  const config = JSON.parse(readFileSync(join(lead.base, 'gut.json'), 'utf8'))
  for (const rule of [{ name: '', hours: 6 }, { name: 's', hours: 6 }, { name: 'sepher-*', hours: 6 }, { name: 'sepher-x-', hours: 0 }, { name: 'sepher-x-' }]) {
    writeFileSync(join(store, 'gut.json'), JSON.stringify({ ...config, leaves: [rule] }))
    gut(['try']) // whether it refuses to work at all is not asked here
    assert.deepEqual(kept.filter((at) => !existsSync(at)), [], JSON.stringify(rule))
  }
})

// ---- 4: the lists of what each test touches

const listsIn = (store) => new Set(readdirSync(join(store, 'uses')).map((name) => name.split('.')[0]))
/** `count` landings on the day branch, all with the same files, oldest first. */
function landings(lead, count) {
  const from = lead.clone.git('rev-parse', 'day')
  const lines = Array.from({ length: count }, (_, n) => `commit refs/heads/made\ncommitter toy <toy@example.test> ${1700000000 + n} +0000\ndata 1\nx\n${n === 0 ? `from ${from}\n` : ''}\n`)
  const run = spawnSync('git', ['fast-import', '--quiet'], { cwd: lead.clone.root, input: lines.join(''), encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  const all = lead.clone.git('rev-list', '--first-parent', '--reverse', `${from}..made`).split('\n')
  lead.clone.git('update-ref', 'refs/heads/day', 'made')
  lead.clone.git('update-ref', '-d', 'refs/heads/made')
  assert.equal(all.length, count)
  return all
}
const listOf = (store, commit, when, isPlain = false) => {
  const file = join(store, 'uses', `${commit}.json${isPlain ? '' : '.gz'}`)
  writeFileSync(file, `the list of ${commit}`)
  utimesSync(file, when, when)
}
/**
 * 130 lists: the newest fifty on four days, then five on each of sixteen days, at 20, 16, 12, 8 and 4 o'clock.
 * Every list belongs to a landing, and a landing without one follows it. swap: a list changes its time with the newest.
 */
function manyLists({ lead, store }, swap = null) {
  rmSync(join(store, 'uses'), { recursive: true, force: true })
  mkdirSync(join(store, 'uses'))
  const commits = landings(lead, 260)
  const midnight = Math.floor(Date.now() / DAY) * DAY
  const times = Array.from({ length: 130 }, (_, k) =>
    k < 50 ? midnight - DAY - k * 1.9 * HOUR : midnight - (7 + Math.floor((k - 50) / 5)) * DAY + (20 - 4 * ((k - 50) % 5)) * HOUR,
  )
  if (swap !== null) [times[0], times[swap]] = [times[swap], times[0]]
  // k 0 is the list of the last landing but one.
  const rows = times.map((time, k) => ({ k, time, commit: commits[258 - 2 * k], bare: commits[259 - 2 * k] }))
  for (const { k, time, commit } of rows) listOf(store, commit, new Date(time), k % 7 === 3)
  const sorted = [...rows].sort((a, b) => b.time - a.time)
  const stay = new Set(sorted.slice(0, 50).map((r) => r.commit))
  const days = new Set()
  for (const { time, commit } of sorted.slice(50)) {
    const day = Math.floor(time / DAY)
    if (!days.has(day)) stay.add(commit)
    days.add(day)
  }
  return { rows, stay }
}
const wholeStill = (store, rows) => {
  for (const name of readdirSync(join(store, 'uses'))) {
    const { commit } = rows.find((r) => name.startsWith(r.commit)) ?? {}
    // A plain list may be packed meanwhile; the made-up text of a packed one has to be as it was.
    if (commit) assert.equal(readFileSync(join(store, 'uses', name), 'utf8'), `the list of ${commit}`)
  }
}

test('of the lists of what each test touches the newest fifty stay, and of the older ones the newest of each day; nothing else in the record is touched', (t) => {
  const at = world(t)
  const { store, sweep } = at
  const { rows, stay } = manyLists(at)
  assert.equal(stay.size, 66)
  // Changed on the lead's word, 1 January 2027: the notes in `waiting` go by the rule of the lists now, and group-5a.test.mjs holds that.
  const others = ['times.json', 'harmless.json', 'locks.json']
  for (const name of others) {
    writeFileSync(join(store, name), '{}')
    setAge(join(store, name), 5000)
  }
  sweep()
  const there = listsIn(store)
  assert.deepEqual(rows.filter((r) => stay.has(r.commit) !== there.has(r.commit)).map((r) => `${r.k} ${there.has(r.commit) ? 'was left' : 'was taken'}`), [])
  wholeStill(store, rows)
  assert.deepEqual(others.filter((name) => !existsSync(join(store, name))), [])
  sweep()
  assert.deepEqual(listsIn(store), there, 'and a second sweep takes no more')
})

test('a list that a folder, the end of the branch, the last night or a running landing stands on stays, however old', async (t) => {
  const at = world(t)
  const { lead, store, sweep } = at
  const [one, two] = ['one', 'two'].map((name) => lead.place(name, 'reader', 'price'))
  // A folder that gut has no note of: only the running landing leads to it.
  const away = lead.place('far/away', 'builder', 'price')
  try {
    for (const name of readdirSync(join(store, 'places'))) if (readFileSync(join(store, 'places', name), 'utf8').includes('away')) rmSync(join(store, 'places', name))
    // At 12 or 8 o'clock of a day long ago: none of them would stay by its age.
    const [tip, own, other, night, landing, nobody] = [52, 58, 62, 68, 72, 77]
    const { rows, stay } = manyLists(at, tip)
    lead.clone.git('update-ref', 'refs/heads/day', rows[0].commit)
    const stand = (place, commit) => place.write('.gut/place.json', JSON.stringify({ ...JSON.parse(place.read('.gut/place.json')), base: commit }))
    stand(one, rows[own].commit)
    stand(two, rows[other].commit)
    stand(away, rows[landing].commit)
    writeFileSync(join(store, 'night.json'), JSON.stringify({ head: rows[night].commit, at: 0 }))
    const pid = await living(t)
    mkdirSync(join(store, 'landing'), { recursive: true })
    writeFileSync(join(store, 'landing', `${pid}.json`), JSON.stringify({ pid, since: Date.now(), root: away.root, files: ['src/name.ts'] }))
    const held = { 'the end of the branch': rows[0], 'a folder': rows[own], 'another folder': rows[other], 'the last night': rows[night], 'a running landing': rows[landing] }
    for (const [who, row] of Object.entries(held)) assert.equal(stay.has(row.commit), false, `${who} would stay anyway`)
    sweep()
    const there = listsIn(store)
    for (const [who, row] of Object.entries(held)) assert.ok(there.has(row.commit), `the list of ${who} was taken`)
    assert.deepEqual([...stay].filter((commit) => !there.has(commit)), [])
    assert.equal(there.has(rows[nobody].commit), false, 'what nobody stands on goes')
    wholeStill(store, rows)
  } finally {
    unlinkModules(away.root)
  }
})

test('fewer than fifty lists stay however old they are, and more than fifty stay for an hour after they were written', (t) => {
  const { store, lead, sweep } = world(t)
  const commits = landings(lead, 120)
  const clear = () => (rmSync(join(store, 'uses'), { recursive: true, force: true }), mkdirSync(join(store, 'uses')))
  clear()
  const noon = (Math.floor(Date.now() / DAY) - 200) * DAY + 12 * HOUR
  commits.slice(0, 49).forEach((commit, n) => listOf(store, commit, new Date(noon + n * 60_000)))
  sweep()
  assert.equal(listsIn(store).size, 49)
  clear()
  commits.forEach((commit, n) => listOf(store, commit, new Date(Date.now() - (n / 120) * 55 * 60_000)))
  sweep()
  assert.equal(listsIn(store).size, 120)
})

// ---- 5: notes of landings

test('the note of a landing goes when its process is gone and it is older than a day; one that lives never goes, and a broken note stops nothing', async (t) => {
  const { store, sweep } = world(t)
  const folder = join(store, 'landing')
  mkdirSync(folder, { recursive: true })
  const note = (pid, hours, text = JSON.stringify({ pid, since: Date.now() - hours * HOUR, root: join(NEST, 'nowhere'), files: ['src/price.ts'] })) => {
    writeFileSync(join(folder, `${pid}.json`), text)
    setAge(join(folder, `${pid}.json`), hours)
    return `${pid}.json`
  }
  const goes = []
  const stays = []
  for (let n = 0; n < 40; n++) {
    const hours = [0, 1, 12, 24 - 6 * MINUTE, 24 + 3 * MINUTE, 25, 100, 999][n % 8]
    ;(hours > 24 ? goes : stays).push(note(deadPid(n), hours))
  }
  for (const hours of [1, 25, 999]) stays.push(note(await living(t), hours))
  // Somebody else's process, which this user may not even ask.
  if (process.platform !== 'win32' && process.getuid() !== 0) stays.push(note(1, 999))
  stays.push(note(await living(t), 999, '')) // its name still says whose it is
  note(deadPid(900), 999, '{"pid": 10737')
  sweep()
  const there = readdirSync(folder)
  assert.deepEqual(stays.filter((name) => !there.includes(name)), [], 'taken, and had to stay')
  assert.deepEqual(goes.filter((name) => there.includes(name)), [], 'left, and had to go')
})

// ---- 6: what a run left

const LEFT = [{ name: 'toy-left-', hours: 6 }]
const leaver = (more = '', end = '') => `import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
it('makes folders', async () => {
  mkdtempSync(join(tmpdir(), 'toy-left-'))
  mkdtempSync(join(tmpdir(), 'toy-left-'))
  mkdtempSync(join(tmpdir(), 'other-kind-'))
  rmSync(mkdtempSync(join(tmpdir(), 'toy-left-')), { recursive: true })
  ${more}
  expect(existsSync(tmpdir())).toBe(true)
  ${end}
}, 60000)
`
const FILE = 'promises/price/makes.test.ts'
const leftIn = (temp) => readdirSync(temp).filter((name) => name.startsWith('toy-left-'))
/** Runs it and looks: exactly one line, with all that came during this run and nothing else. */
function namesWhatCame({ temp, gut }, args, isGreen = true) {
  const before = leftIn(temp)
  const { ok, out } = gut(args)
  assert.equal(ok, isGreen, out)
  const came = leftIn(temp).filter((name) => !before.includes(name))
  assert.ok(came.length >= 2, `${args[0]} left ${came.length}`)
  const lines = out.split('\n').filter((line) => line.includes('toy-left-'))
  assert.equal(lines.length, 1, out)
  for (const name of came) assert.ok(lines[0].includes(name), `${name} is not in: ${lines[0]}`)
  for (const name of before) assert.ok(!out.includes(name), `${name} was there before`)
  assert.doesNotMatch(out, /other-kind-/, 'a name nobody knows is not told')
  assert.deepEqual(before.filter((name) => !leftIn(temp).includes(name)), [], 'it deletes none')
}

test('after quick, try and land one line names the temporary folders that came during the run and are still there, green or red, and takes none', (t) => {
  const at = world(t, LEFT)
  lay(at.temp, 'toy-left-Before', { own: 1 })
  at.lead.write(FILE, leaver('', 'expect(1).toBe(2)'))
  namesWhatCame(at, ['quick', FILE], false)
  at.lead.write(FILE, leaver())
  namesWhatCame(at, ['quick', FILE])
  namesWhatCame(at, ['try'])
  namesWhatCame(at, ['land', 'a promise that leaves folders', '--again'])
  const clean = at.gut(['quick', 'promises/price/price.test.ts'])
  assert.ok(clean.ok, clean.out)
  assert.doesNotMatch(clean.out, /toy-left-/, 'a run that left nothing says nothing')
})

test('with another run at work, at the start, at the end or all the time, nothing is said of temporary folders', async (t) => {
  const { temp, lead, gut } = world(t, LEFT)
  const pid = await living(t)
  const slot = join(lead.base, 'slots', 'slot-1')
  const [take, give] = [`writeFileSync(${JSON.stringify(slot)}, '${pid}')`, `rmSync(${JSON.stringify(slot)}, { force: true })`]
  for (const [when, isThere, body] of [['start', true, give], ['end', false, take], ['all the time', true, '']]) {
    rmSync(slot, { force: true })
    if (isThere) writeFileSync(slot, String(pid))
    lead.write(FILE, leaver(body))
    const before = leftIn(temp).length
    const { ok, out } = gut(['quick', FILE])
    assert.ok(ok, out)
    assert.ok(leftIn(temp).length >= before + 2)
    assert.doesNotMatch(out, /toy-left-/, `another run at the ${when}`)
  }
  rmSync(slot, { force: true })
})

test('another run that came and went during this one also keeps it silent about temporary folders', async (t) => {
  const { temp, lead, gut, later } = world(t, LEFT)
  const [inside, go] = ['inside', 'go'].map((name) => join(lead.base, name))
  lead.write(FILE, leaver(`writeFileSync(${JSON.stringify(inside)}, '')
  for (let n = 0; n < 500 && !existsSync(${JSON.stringify(go)}); n++) await new Promise((done) => setTimeout(done, 100))`))
  const program = join(lead.base, 'short.mjs')
  writeFileSync(program, 'setTimeout(() => {}, 500)\n')
  const first = later(['quick', FILE])
  try {
    for (let n = 0; n < 600 && !existsSync(inside); n++) await new Promise((done) => setTimeout(done, 100))
    assert.ok(existsSync(inside), 'the first run is at work')
    const second = gut(['slot', '--', program])
    assert.ok(second.ok, second.out)
  } finally {
    writeFileSync(go, '')
  }
  const { ok, out } = await first
  assert.ok(ok, out)
  assert.ok(leftIn(temp).length >= 2)
  assert.doesNotMatch(out, /toy-left-/)
})

// ---- 9: no kind of its own without a rule

/** Every call that makes a temporary folder in gut's own code: [file, the beginning of its name or null]. */
function kinds() {
  const files = ['lib', 'bin'].flatMap((folder) => readdirSync(join(top, folder)).filter((name) => name.endsWith('.mjs')).map((name) => join(top, folder, name)))
  return files.flatMap((file) => {
    const text = readFileSync(file, 'utf8')
    const calls = [...text.matchAll(/\bmkdtemp(?:Sync)?\((.*)/g)].map(([, rest]) => [file, /^\s*join\(\s*(?:os\.)?tmpdir\(\),\s*['"`]([^'"`$]+)['"`]\s*\)/.exec(rest)?.[1] ?? null])
    const named = [...text.matchAll(/\bmkdirSync\(\s*join\(\s*(?:os\.)?tmpdir\(\),\s*['"`]([^'"`$]+)/g)].map(([, name]) => [file, name])
    return [...calls, ...named]
  })
}

test('every kind of temporary folder that gut itself makes is known to the sweep', async (t) => {
  const found = kinds()
  assert.ok(found.length >= 3, 'the search itself finds what gut makes')
  assert.deepEqual(found.filter(([, name]) => name === null).map(([file]) => file), [], 'a temporary folder whose name cannot be read here: write join(tmpdir(), \'gut-<word>-\')')
  const { temp, lead, sweep, later } = world(t)
  // And what really comes while it works, however its name was put together.
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  const seen = new Set()
  const look = setInterval(() => {
    for (const name of readdirSync(temp))
      try {
        if (name.startsWith('gut-') && name !== 'gut-slots' && lstatSync(join(temp, name)).isDirectory()) seen.add(name)
      } catch {
        // gone again already
      }
  }, 15)
  try {
    for (const args of [['quick', 'price/'], ['land', 'the same price']]) {
      const { ok, out } = await later(args)
      assert.ok(ok, out)
    }
  } finally {
    clearInterval(look)
  }
  assert.ok(seen.size >= 1, 'something came while it worked')
  const names = [...new Set([...seen, ...found.map(([, name]) => `${name}AbC123`)])]
  for (const name of names) {
    rmSync(join(temp, name), { recursive: true, force: true })
    lay(temp, name)
  }
  sweep()
  assert.deepEqual(names.filter((name) => existsSync(join(temp, name))), [], 'no rule names these')
})
