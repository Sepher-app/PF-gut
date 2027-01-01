// What was settled for BUILD-369 after its reading and had no test yet, by who mended it. See found-369.test.mjs for the
// stand-ins. GUT_HELD_AGAIN: milliseconds between two tries at a folder that a program holds.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import nodeTest, { after } from 'node:test'
import { pathToFileURL } from 'node:url'
import { unlinkModules } from '../lib/modules.mjs'
import { bin, startedToy } from './toy.mjs'

const isRoot = process.getuid?.() === 0
const test = (name, work) => nodeTest(name, { skip: isRoot && 'not as root' }, work)
// A folder that may not be written to stands for "held": Windows knows no such rights.
const unixTest = (name, work) => nodeTest(name, { skip: (isRoot || process.platform === 'win32') && 'not on Windows, and not as root' }, work)

const NEST = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
for (const name of ['TMPDIR', 'TEMP', 'TMP']) process.env[name] = NEST
process.env.GUT_NO_SWEEP = '1'
process.env.GUT_RUNNER_TEMP = join(NEST, 'no-runner')
delete process.env.GUT_SWEEP
after(() => rmSync(NEST, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

const HOUR = 3600e3
const DAY = 24 * HOUR
function rest(path, hours) {
  const about = lstatSync(path)
  if (about.isSymbolicLink()) return
  if (about.isDirectory()) for (const name of readdirSync(path)) rest(join(path, name), hours)
  const then = new Date(Date.now() - hours * HOUR)
  utimesSync(path, then, then)
}
/** Runs gut with a module of this text loaded first; `fs` can be changed in it. Windows tells of a killed program only that it ended 1. */
function gutWith(lead, text, args, more = {}) {
  const module = join(lead.base, `first-${Math.random().toString(36).slice(2)}.mjs`)
  writeFileSync(module, `import fs from 'node:fs'\nimport { syncBuiltinESMExports } from 'node:module'\n${text}\nsyncBuiltinESMExports()\n`)
  const env = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', NODE_OPTIONS: `--import=${pathToFileURL(module).href}`, ...more }
  const run = spawnSync(process.execPath, [bin, ...args], { cwd: lead.root, encoding: 'utf8', env })
  return { ok: run.status === 0, signal: run.signal ?? (process.platform === 'win32' && run.status === 1 ? 'SIGKILL' : null), out: run.stdout + run.stderr }
}
const asides = (folder) => readdirSync(folder).filter((name) => name.includes('.gone-'))
const tidy = (folder) => {
  for (const name of existsSync(folder) ? readdirSync(folder) : []) if (existsSync(join(folder, name, '.gut'))) unlinkModules(join(folder, name))
}
const settle = (lead, more) => {
  const file = join(lead.base, 'more.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(join(lead.base, 'gut.json'), 'utf8')), ...more }))
  lead.fine('settings', file)
}
/** Higher than any system gives. */
const DEAD = 2 ** 30 + 7
const long = (Date.now() - HOUR).toString(36)

// ---- a list that is gone

/** From its landing on the test of the words needs the name too: only the list of this landing knows. */
function wordsNeedName(lead) {
  lead.write('test/words.test.ts', `import { expect, it } from 'vitest'\nimport { name } from '../src/name'\nit('says the name', () => { expect(name()).toBe('toy') })\n`)
  lead.write('test/name.test.ts', `import { expect, it } from 'vitest'\nit('asks nothing', () => { expect(1).toBe(1) })\n`)
  lead.fine('land', 'the words need the name')
  const uses = join(lead.clone.root, '.git', 'gut', 'uses')
  return { uses, list: join(uses, `${lead.clone.git('rev-parse', 'day')}.json.gz`) }
}

test('a version without a list of its own asks every test, also with older lists there, and one line says so', (t) => {
  const lead = startedToy(t)
  const { uses, list } = wordsNeedName(lead)
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  const whole = lead.fine('try')
  assert.doesNotMatch(whole, /is gone for/, 'with its list nothing is said')
  assert.match(whole, /asked: 1 promise files and/)
  rmSync(list)
  assert.ok(readdirSync(uses).length > 0, 'an older list is there')
  const out = lead.fine('try', '--again')
  assert.match(out, /asked: 2 promise files and 3 of tests/)
  assert.equal(out.split('\n').filter((line) => /the list of what each test touches is gone/.test(line)).length, 1, out)
})

test('where trains run too a version without a list leaves no test to the night, and what lands on it has a whole list again', (t) => {
  const lead = startedToy(t)
  const { list } = wordsNeedName(lead)
  settle(lead, { trains: true })
  rmSync(list)
  const one = lead.place('one', 'builder', 'price')
  one.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  const landed = one.fine('land', 'the same price', '--no-guesses')
  assert.match(landed, /asked: 2 promise files and/)
  lead.fine('take')
  lead.change('src/name.ts', "'toy'", "'boy'")
  const { ok, out } = lead.gut('try', '--reach')
  assert.equal(ok, false, `the test of the words was never asked:\n${out}`)
  assert.doesNotMatch(out, /is gone for/)
})

// Changed on the lead's word, 1 January 2027: what waits is written before the branch moves now, so the moment is found by
// looking at the branch: the first write into the store after it has moved.
test('a landing that is stopped right after the branch moved has its list all the same', (t) => {
  const lead = startedToy(t)
  const before = lead.clone.git('rev-parse', 'day')
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  const { signal, out } = gutWith(lead, `
const { writeFileSync, readFileSync } = fs
const hasMoved = () => readFileSync(${JSON.stringify(join(lead.clone.root, '.git', 'refs', 'heads', 'day'))}, 'utf8').trim() !== '${before}'
fs.writeFileSync = (path, ...more) => { if (String(path).replaceAll('\\\\', '/').includes('/.git/gut/') && hasMoved()) process.kill(process.pid, 'SIGKILL'); return writeFileSync(path, ...more) }
`, ['land', 'the same price'])
  assert.equal(signal, 'SIGKILL', out)
  const now = lead.clone.git('rev-parse', 'day')
  assert.notEqual(now, before)
  assert.ok(existsSync(join(lead.clone.root, '.git', 'gut', 'uses', `${now}.json.gz`)))
})

/** Sixty landings with a list each, all of one day long ago, so that by its age `list` would go. */
function sixtyLater(lead, uses, list, stood) {
  const lines = Array.from({ length: 60 }, (_, n) => `commit refs/heads/day\ncommitter toy <toy@example.test> ${1900000000 + n} +0000\ndata 1\nx\n${n === 0 ? `from ${stood}\n` : ''}\n`)
  assert.equal(spawnSync('git', ['fast-import', '--quiet'], { cwd: lead.clone.root, input: lines.join('') }).status, 0)
  const noon = (Math.floor(Date.now() / DAY) - 20) * DAY + 12 * HOUR
  const commits = lead.clone.git('rev-list', '--first-parent', '--reverse', `${stood}..day`).split('\n')
  const text = readFileSync(list)
  const date = (file, ms) => utimesSync(file, new Date(ms), new Date(ms))
  date(list, noon)
  commits.forEach((commit, n) => (writeFileSync(join(uses, `${commit}.json.gz`), text), date(join(uses, `${commit}.json.gz`), noon + (n + 1) * 60_000)))
  for (const name of ['train.json', 'night.json']) rmSync(join(lead.clone.root, '.git', 'gut', name), { force: true })
  lead.write('.gut/place.json', JSON.stringify({ ...JSON.parse(lead.read('.gut/place.json')), base: commits.at(-1) }))
}

test('the note of a missing folder that names no version holds up no sweep', (t) => {
  const lead = startedToy(t)
  const { uses, list } = wordsNeedName(lead)
  sixtyLater(lead, uses, list, lead.clone.git('rev-parse', 'day'))
  const note = join(lead.clone.root, '.git', 'gut', 'places', 'older.json')
  writeFileSync(note, JSON.stringify({ root: join(lead.base, 'nowhere', 'one'), since: new Date().toISOString() }))
  gutWith(lead, '', ['try'], { GUT_NO_SWEEP: '', GUT_SWEEP: 'now' })
  assert.deepEqual([existsSync(list), existsSync(note)], [false, true])
})

test('the note of a folder that is away stays for seven days and holds its list as long', (t) => {
  const lead = startedToy(t)
  const { uses, list } = wordsNeedName(lead)
  const stood = lead.clone.git('rev-parse', 'day')
  const away = lead.place('far/away', 'lead')
  t.after(() => tidy(dirname(away.root)))
  const places = join(lead.clone.root, '.git', 'gut', 'places')
  const noteOf = () => readdirSync(places).map((name) => join(places, name)).find((file) => readFileSync(file, 'utf8').includes('away'))
  renameSync(dirname(away.root), `${dirname(away.root)}-moved`)
  lead.fine('places')
  sixtyLater(lead, uses, list, stood)
  const sweep = () => gutWith(lead, '', ['try'], { GUT_NO_SWEEP: '', GUT_SWEEP: 'now' })
  const ago = (days) => writeFileSync(noteOf(), JSON.stringify({ ...JSON.parse(readFileSync(noteOf(), 'utf8')), gone: Date.now() - days * DAY }))
  ago(6.9)
  sweep()
  assert.ok(existsSync(list), 'held for seven days')
  // Back for a moment: the seven days begin again.
  renameSync(`${dirname(away.root)}-moved`, dirname(away.root))
  lead.fine('places')
  assert.equal(JSON.parse(readFileSync(noteOf(), 'utf8')).gone, undefined)
  renameSync(dirname(away.root), `${dirname(away.root)}-moved`)
  lead.fine('places')
  ago(7.1)
  sweep()
  assert.deepEqual([noteOf(), existsSync(list)], [undefined, false])
  renameSync(`${dirname(away.root)}-moved`, dirname(away.root))
})

// ---- aside and back

const HEADLINE = [{ name: 'sepher-headline-', hours: 6 }]
function temporary(t, leaves = HEADLINE) {
  const lead = startedToy(t)
  settle(lead, { leaves })
  const temp = mkdtempSync(join(NEST, 'temp-'))
  const lay = (name, hours = 99) => {
    mkdirSync(join(temp, name, 'deep'), { recursive: true })
    for (const file of ['a.txt', 'b.txt', join('deep', 'c.txt')]) writeFileSync(join(temp, name, file), name)
    rest(join(temp, name), hours)
    return join(temp, name)
  }
  const sweep = (text = '') => gutWith(lead, text, ['try'], { GUT_NO_SWEEP: '', GUT_SWEEP: 'now', TMPDIR: temp, TEMP: temp, TMP: temp })
  return { lead, temp, lay, sweep }
}
const isWhole = (at) => ['a.txt', 'b.txt', join('deep', 'c.txt')].every((file) => existsSync(join(at, file)))

test('a temporary folder that a stopped sweep left aside comes back whole; one that somebody is just taking, or whose place is taken, is left alone', (t) => {
  const { temp, lay, sweep } = temporary(t)
  lay(`sepher-headline-AbC123.gone-${DEAD}-${long}`, 1)
  const atWork = lay(`sepher-headline-DeF456.gone-${process.pid}-${Date.now().toString(36)}`)
  const second = lay(`sepher-headline-GhI789.gone-${DEAD}-${long}`)
  const mine = lay('sepher-headline-GhI789', 1)
  const unknown = lay(`my photos.gone-${DEAD}-${long}`)
  sweep()
  assert.ok(isWhole(join(temp, 'sepher-headline-AbC123')))
  assert.deepEqual([atWork, second, mine, unknown].map(isWhole), [true, true, true, true])
  const { out } = sweep()
  assert.ok(out.includes(second) && out.includes(mine), `both paths are told: ${out}`)
})

test('a sweep that is stopped right after it set a folder aside loses nothing of it, and the next one takes it whole', (t) => {
  const { temp, lay, sweep } = temporary(t)
  const at = lay('sepher-headline-AbC123')
  sweep(`
const { renameSync } = fs
fs.renameSync = (from, to) => { renameSync(from, to); if (String(to).includes('.gone-')) process.kill(process.pid, 'SIGKILL') }
`)
  assert.equal(asides(temp).length, 1)
  assert.ok(isWhole(join(temp, asides(temp)[0])))
  sweep()
  assert.deepEqual([existsSync(at), asides(temp)], [false, []])
})

unixTest('a temporary folder that cannot be emptied stays whole, and not by half', (t) => {
  const { temp, lay, sweep } = temporary(t)
  const at = lay('sepher-headline-AbC123')
  chmodSync(join(at, 'deep'), 0o555)
  try {
    sweep()
    assert.ok(isWhole(at))
    assert.deepEqual(asides(temp), [])
  } finally {
    chmodSync(join(at, 'deep'), 0o755)
  }
})

test('a folder that cannot be moved back is told with both paths, and is back with the next command', (t) => {
  const lead = startedToy(t)
  const { root } = lead.place('far/one', 'reader', 'price')
  const far = dirname(root)
  t.after(() => tidy(far))
  const { ok, out } = gutWith(lead, `
const { renameSync } = fs
fs.renameSync = (from, to) => {
  if (String(from).includes('.gone-')) throw Object.assign(new Error('EBUSY: made up'), { code: 'EBUSY' })
  renameSync(from, to)
  if (String(to).includes('.gone-')) fs.writeFileSync(to + '/src/late.ts', 'mine')
}
`, ['drop', root])
  assert.equal(ok, false)
  const [name] = asides(far)
  assert.ok(out.includes(root) && out.includes(join(far, name)), out)
  assert.ok(existsSync(join(far, name, 'src', 'price.ts')))
  lead.fine('log')
  assert.deepEqual(asides(far), [])
  assert.equal(readFileSync(join(root, 'src', 'late.ts'), 'utf8'), 'mine')
})

test('what is left of a folder whose taking was stopped half way is told by the next command, never put in its place, and can be dropped', (t) => {
  const lead = startedToy(t)
  const { root } = lead.place('far/one', 'reader', 'price')
  const far = dirname(root)
  t.after(() => tidy(far))
  gutWith(lead, `
const { unlinkSync } = fs
let count = 0
fs.unlinkSync = (path) => { unlinkSync(path); if (String(path).includes('.gone-') && ++count === 5) process.kill(process.pid, 'SIGKILL') }
`, ['drop', root])
  const left = join(far, asides(far)[0])
  for (let n = 0; n < 2; n++) assert.ok(lead.fine('log').includes(left))
  assert.equal(existsSync(root), false)
  lead.fine('drop', left, '--anyway')
  assert.doesNotMatch(lead.fine('log'), /gone-/)
  assert.deepEqual(readdirSync(far), [])
})

// ---- held

unixTest('a held folder is tried again after ten minutes and not before; with GUT_HELD_AGAIN=0 at every command, and then it goes at the first after the program let go', (t) => {
  const lead = startedToy(t)
  const [slow, quick] = ['slow', 'quick'].map((name) => lead.place(`${name}/one`, 'reader', 'price'))
  const all = [slow, quick].map(({ root }) => dirname(root))
  const tries = (more) => {
    const note = join(lead.base, 'tries')
    gutWith(lead, `
const { renameSync } = fs
let count = 0
fs.renameSync = (from, to) => { if (String(to).includes('.gone-')) count++; return renameSync(from, to) }
process.on('exit', () => fs.writeFileSync(${JSON.stringify(note)}, String(count)))
`, ['log'], more)
    return Number(readFileSync(note, 'utf8'))
  }
  const open = () => all.forEach((folder) => chmodSync(folder, 0o755))
  for (const folder of all) chmodSync(folder, 0o555)
  try {
    assert.match(lead.gut('drop', slow.root).out, /a program holds/)
    assert.deepEqual([tries(), tries(), tries()], [1, 0, 0])
    const held = join(lead.clone.root, '.git', 'gut', 'held')
    const [note] = readdirSync(held)
    const aged = new Date(Date.now() - 11 * 60_000)
    utimesSync(join(held, note), aged, aged)
    assert.deepEqual([tries(), tries()], [1, 0])
    assert.match(lead.gut('drop', quick.root).out, /a program holds/)
    assert.deepEqual([tries({ GUT_HELD_AGAIN: '0' }), tries({ GUT_HELD_AGAIN: '0' })], [2, 2])
    open()
    assert.equal(tries({ GUT_HELD_AGAIN: '0' }), 2)
    assert.deepEqual([slow, quick].map(({ root }) => existsSync(root)), [false, false])
  } finally {
    open()
    all.forEach(tidy)
  }
})

// ---- gut places

test('gut places looks at every file only in folders that could go, and there not into installed packages nor the copy of a landing', (t) => {
  const lead = startedToy(t)
  const [free, work, used] = ['free', 'work', 'used'].map((name) => lead.place(name, 'reader', 'price'))
  // No change for git in any of them, but for one file in `work`.
  for (const { root } of [free, work, used])
    for (const folder of ['.wrangler', join('node_modules', 'real'), join('.gut', 'copy', 'src')]) {
      mkdirSync(join(root, folder), { recursive: true })
      for (let n = 0; n < 50; n++) writeFileSync(join(root, folder, `many-${n}.txt`), '')
    }
  work.write('src/more.ts', 'export const more = 1\n')
  for (const { root } of [free, work]) rest(root, 9)
  const later = new Date(Date.now() - 3 * HOUR)
  utimesSync(join(free.root, '.wrangler', 'many-7.txt'), later, later)
  const note = join(lead.base, 'looks')
  const { out } = gutWith(lead, `
const looks = {}
for (const name of ['lstatSync', 'statSync']) {
  const real = fs[name]
  fs[name] = (path, ...more) => { if (String(path).includes('many-')) { const where = String(path).slice(${lead.base.length + 1}).split(/[\\\\/]/).slice(0, 2).join('/'); looks[where] = (looks[where] ?? 0) + 1 } return real(path, ...more) }
}
process.on('exit', () => fs.writeFileSync(${JSON.stringify(note)}, JSON.stringify(looks)))
`, ['places'])
  assert.deepEqual(JSON.parse(readFileSync(note, 'utf8')), { 'free/.wrangler': 50 })
  assert.match(out, /can go {2}.*free\n.*last used 3 h ago/, 'a file git leaves out is a last use too')
  assert.match(out, / {8}.*work\n.*last used 9 h ago: 1 files/)
})

// ---- after the second reading

test('a folder set aside is left alone as long as its process lives, for a day at most', (t) => {
  const { temp, lay, sweep } = temporary(t)
  const name = (end, hours) => `sepher-headline-${end}.gone-${process.pid}-${(Date.now() - hours * HOUR).toString(36)}`
  const atWork = lay(name('AbC123', 23), 1)
  lay(name('DeF456', 25), 1)
  sweep()
  assert.ok(isWhole(atWork))
  assert.ok(isWhole(join(temp, 'sepher-headline-DeF456')))
})

test('an exam, a try and a landing stay green when what they clear away afterwards cannot go', (t) => {
  const lead = startedToy(t)
  const one = lead.place('one', 'builder', 'price')
  const stuck = `
const no = () => { throw Object.assign(new Error('EBUSY: made up'), { code: 'EBUSY' }) }
for (const name of ['rmSync', 'rmdirSync']) {
  const real = fs[name]
  fs[name] = (path, ...more) => (/gut-(exam|run)-[^/]+$|slots.(slot|small)-|landing[^/]*.[0-9]*.json$/.test(String(path).replaceAll("\\\\", "/")) ? no() : real(path, ...more))
}
`
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  for (const args of [['exam', one.root], ['try'], ['land', 'the same price']]) {
    const { ok, out } = gutWith(lead, stuck, args)
    assert.ok(ok, `${args[0]}: ${out}`)
    assert.doesNotMatch(out, /EBUSY/)
  }
})

test('a dropped folder goes whole with a read-only file and a very long path in it, and what its links lead to stays', (t) => {
  const lead = startedToy(t)
  const { root } = lead.place('one', 'reader', 'price')
  const count = (folder) => readdirSync(folder, { recursive: true }).length
  const packages = join(lead.clone.root, 'node_modules')
  const before = count(packages)
  assert.ok(before > 0 && existsSync(join(root, 'node_modules')))
  const deep = join(root, ...Array(12).fill('a-folder-with-a-rather-long-name'))
  assert.ok(deep.length > 300)
  mkdirSync(deep, { recursive: true })
  writeFileSync(join(deep, 'x.txt'), 'x')
  writeFileSync(join(root, 'locked.txt'), 'x', { mode: 0o444 })
  const { ok, out } = lead.gut('drop', root, '--anyway')
  assert.ok(ok, out)
  assert.equal(existsSync(root), false, out)
  assert.deepEqual(asides(dirname(root)), [])
  assert.equal(count(packages), before)
  for (const name of ['typescript', 'vitest']) assert.ok(existsSync(join(packages, name, 'package.json')), `${name} of the clone is gone`)
})
