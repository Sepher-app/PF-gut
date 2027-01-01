// Found by the reader of group 5a (package 158), 1 January 2027: what its promises do not reach.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { openNotes } from '../lib/notes.mjs'
import { noteHeld } from '../lib/places.mjs'
import { markPlace, openStore } from '../lib/store.mjs'
import { bin, makeToy, startedToy } from './toy.mjs'

process.env.GUT_NO_SWEEP = '1'
for (const name of ['GUT_SWEEP', 'GUT_HELD', 'GUT_NOW', 'GUT_NIGHT_AIR', 'GUT_NIGHT_WAIT', 'AIR_EACH', 'AIR_SSH']) delete process.env[name]
const LIMIT = { timeout: 120_000 }
const WORDS = 'data/words.txt'
const MORE = 'data/more.txt'
const RATE = 'src/rate.ts'
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const storeAt = (lead, ...path) => join(lead.clone.root, '.git', 'gut', ...path)
const day = (lead) => lead.clone.git('rev-parse', 'day')
const skips = "import { expect, it } from 'vitest'\nit.skipIf(true)('not on this system', () => { expect(1).toBe(1) })\n"

/** A day whose clone has more files and settings than the toy. */
function dayWith(t, files, more = {}) {
  const clone = makeToy(t)
  for (const [file, text] of Object.entries(files)) clone.write(file, text)
  if (Object.keys(files).length > 0) {
    clone.git('add', '-A')
    clone.git('commit', '-qm', 'more')
  }
  const settings = join(clone.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...read(settings), ...more }))
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  return Object.assign(clone.lead, { clone })
}

/**
 * gut with `hook` in it, called around each write, move and program it starts, as in group-5a.test.mjs: before(name, args),
 * after(name, args). In it: real, at(name), text(file), die() and hold(), which waits until the test writes at('go').
 */
let runs = 0
function hooked(place, hook, args) {
  const folder = join(place.base, `found-${runs++}`)
  mkdirSync(folder)
  const at = (name) => join(folder, name)
  writeFileSync(at('first.mjs'), `import fs from 'node:fs'
import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { join, resolve } from 'node:path'
const real = { ...fs }
const at = (name) => join(${JSON.stringify(folder)}, name)
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const die = () => { real.writeFileSync(at('came'), ''); process.kill(process.pid, 'SIGKILL'); sleep(60_000) }
const hold = () => { if (real.existsSync(at('came'))) return; real.writeFileSync(at('came'), ''); for (const end = Date.now() + 60_000; !real.existsSync(at('go')) && Date.now() < end; ) sleep(25) }
const text = (file) => { try { return real.readFileSync(file, 'utf8') } catch { return '' } }
let before = () => {}
let after = () => {}
${hook}
if (/gut\\.mjs$/.test(process.argv[1] ?? '')) {
  let isInside = false
  for (const [from, names] of [[fs, ['writeFileSync', 'renameSync', 'rmSync']], [cp, ['spawnSync']]])
    for (const name of names) {
      const call = from[name]
      from[name] = (...args) => {
        if (isInside) return call(...args)
        isInside = true
        try { before(name, args) } finally { isInside = false }
        const result = call(...args)
        isInside = true
        try { after(name, args) } finally { isInside = false }
        return result
      }
    }
  syncBuiltinESMExports()
}
`)
  const env = { ...process.env, GUT_SLOTS: join(place.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', GUT_HELD_AGAIN: '0', NODE_OPTIONS: `--import=${pathToFileURL(at('first.mjs')).href}` }
  let isOver = false
  const over = new Promise((done) => {
    const child = spawn(process.execPath, [bin, ...args], { cwd: place.root, env, windowsHide: true })
    let out = ''
    for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (piece) => (out += piece))
    child.on('close', (code) => ((isOver = true), done({ ok: code === 0, out })))
  })
  const came = async () => {
    while (!existsSync(at('came')) && !isOver) await new Promise((done) => setTimeout(done, 25))
    assert.ok(existsSync(at('came')), `the moment never came:\n${isOver ? (await over).out : ''}`)
  }
  return { over, came, go: () => writeFileSync(at('go'), '') }
}

// ---- two commands at once, and a stop

test('two folders brought into one at the same time leave the marks of both known, so that neither can land', LIMIT, async (t) => {
  const lead = dayWith(t, { [MORE]: 'hello\n' })
  const [one, two] = ['one', 'two'].map((name) => lead.place(name, 'builder', 'price'))
  for (const file of [WORDS, MORE]) lead.write(file, 'hello lead\n')
  one.write(WORDS, 'hello one\n')
  two.write(MORE, 'hello two\n')
  const first = hooked(lead, `before = (name, [program, args]) => { if (program === 'git' && args.includes('add')) hold() }`, ['bring', two.root])
  await first.came()
  const other = lead.gut('bring', one.root)
  first.go()
  await first.over
  assert.match(lead.read(WORDS), /^<{7} /m, other.out)
  assert.match(lead.read(MORE), /^<{7} /m)
  lead.write(MORE, 'hello both\n')
  const before = day(lead)
  const { out } = lead.gut('land', 'the words')
  assert.equal(day(lead), before, `the marks in ${WORDS} landed:\n${out}`)
})

test('a gut join that is killed once the files are there lands as that branch or not at all, never as work of this folder', LIMIT, async (t) => {
  const lead = startedToy(t)
  lead.clone.git('checkout', '-q', '-b', 'side')
  lead.clone.write(RATE, 'export const RATE = 1 + 1\n')
  lead.clone.git('commit', '-qam', 'side')
  const { came, over } = hooked(lead, `after = (name) => { if (name === 'spawnSync' && text(${JSON.stringify(join(lead.root, RATE))}).includes('1 + 1')) die() }`, ['join', 'side'])
  await came()
  await over
  const before = day(lead)
  const { out } = lead.gut('land', 'whatever lies here')
  if (day(lead) === before) return
  const bases = lead.clone.git('merge-base', 'side', 'day')
  assert.equal(bases, lead.clone.git('rev-parse', 'side'), `it landed, and the day branch does not know that side is in it:\n${out}`)
})

test('what a gut hand that was killed had written there is known as handed once it is typed again', LIMIT, async (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  lead.write(RATE, 'export const RATE = 1 + 1\n')
  const { came, over } = hooked(lead, `after = (name) => { if (name === 'spawnSync' && text(${JSON.stringify(join(helper.root, RATE))}).includes('1 + 1')) die() }`, ['hand', helper.root])
  await came()
  await over
  lead.gut('hand', helper.root)
  const before = day(lead)
  const { out } = helper.gut('land', 'my own work', '--no-guesses')
  assert.equal(day(lead), before, `the helper landed what the lead has not:\n${out}`)
})

// ---- what waits

const THREE = "import { expect, it } from 'vitest'\nimport { RATE } from '../../src/rate'\nit('the rate is three', () => { expect(RATE).toBe(3) })\n"
/** A promise that waits though it has been built: with trains the landing of another part does not ask it. */
function builtByOthers(t) {
  const lead = dayWith(t, {}, { trains: true, nightOn: 'here' })
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/three.test.ts', THREE)
  writer.fine('land', 'three', '--until-built', 'the rate goes up')
  const tax = lead.place('tax', 'builder', 'tax')
  tax.change(RATE, 'RATE = 2', 'RATE = 3')
  tax.fine('land', 'the rate', '--no-guesses')
  assert.match(lead.fine('status', '--waiting'), /the rate is three/)
  return lead
}

test('what the night found built while a landing ran waits no longer after that landing', LIMIT, async (t) => {
  const lead = builtByOthers(t)
  const second = lead.place('second', 'lead')
  lead.fine('take')
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  const landing = hooked(lead, `before = (name, [program, args]) => { if (program === 'git' && args.includes('update-ref')) hold() }`, ['land', 'the same name'])
  await landing.came()
  const night = second.gut('night')
  assert.doesNotMatch(second.fine('status', '--waiting'), /the rate is three/, night.out)
  landing.go()
  const { ok, out } = await landing.over
  assert.ok(ok, out)
  assert.doesNotMatch(lead.fine('status', '--waiting'), /the rate is three/, 'whoever breaks it now is excused')
})

test('what the night found built waits no longer, also when others landed since the version it asked', LIMIT, async (t) => {
  const lead = builtByOthers(t)
  const second = lead.place('second', 'lead')
  lead.fine('take')
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  const night = hooked(second, `before = (name, [file]) => { if (name === 'writeFileSync' && /night-open/.test(String(file))) hold() }`, ['night'])
  await night.came()
  lead.fine('land', 'the same name')
  night.go()
  const { out } = await night.over
  assert.doesNotMatch(lead.fine('status', '--waiting'), /the rate is three/, out)
})

test('the sweep leaves the note of what waits that a folder goes by, also when its own version has none, as one that came from GitHub', LIMIT, (t) => {
  const HOUR = 3600e3
  const lead = startedToy(t)
  const one = lead.place('one', 'reader', 'price')
  const commits = [day(lead)]
  const next = () => lead.clone.git('-c', 'user.name=toy', '-c', 'user.email=toy@example.test', 'commit-tree', `${commits[0]}^{tree}`, '-p', commits[0], '-m', `${commits.length}`)
  while (commits.length < 60) commits.unshift(next())
  lead.clone.git('update-ref', 'refs/heads/day', commits[0])
  const midnight = Math.floor(Date.now() / (24 * HOUR)) * 24 * HOUR
  // The newest fifty in one day, the rest in the day before: only the first of those stays by itself.
  const at = (k) => midnight - (k < 50 ? 1 : 26) * HOUR - k * 60_000
  rmSync(storeAt(lead, 'waiting'), { recursive: true, force: true })
  mkdirSync(storeAt(lead, 'waiting'))
  commits.forEach((commit, k) => {
    writeFileSync(storeAt(lead, 'waiting', `${commit}.json`), '{}')
    utimesSync(storeAt(lead, 'waiting', `${commit}.json`), new Date(at(k)), new Date(at(k)))
  })
  const from = lead.clone.git('commit-tree', `${commits[55]}^{tree}`, '-p', commits[55], '-m', 'from GitHub')
  one.write('.gut/place.json', JSON.stringify({ ...JSON.parse(one.read('.gut/place.json')), base: from }))
  const env = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', GUT_NO_SWEEP: '', GUT_SWEEP: 'now' }
  const swept = spawnSync(process.execPath, [bin, 'try'], { cwd: lead.root, encoding: 'utf8', env })
  assert.equal(swept.status, 0, swept.stdout + swept.stderr)
  const left = readdirSync(storeAt(lead, 'waiting'))
  assert.ok(left.length < 60, 'nothing was swept')
  assert.ok(left.includes(`${commits[55]}.json`), 'the folder goes by an older note now, or by none')
})
// ---- notes of an older gut

test('a red that an older gut noted after this one counts: who went back to it and came again is told no green of before', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'notes-test-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const store = { at: (...path) => join(folder, ...path) }
  const now = { code: 'c1', promises: 'p1' }
  const how = () => openNotes(store, 'price').lines(now).find(({ step }) => step === 'promises').how
  const older = (ok, at) => {
    mkdirSync(store.at('notes'), { recursive: true })
    writeFileSync(store.at('notes', 'price.json'), JSON.stringify({ promises: { ...now, ok, text: '', at: new Date(at).toISOString() } }))
  }
  older(false, Date.now() - 60_000)
  assert.equal(how(), 'red')
  openNotes(store, 'price').write('promises', now, true, 'green')
  assert.equal(how(), 'done')
  older(false, Date.now() + 60_000)
  assert.equal(how(), 'red')
})

// ---- green when they were written: a wrong version of each got past the promises of group 5a

test('the hidden tests of a part of which none ran are not noted as green', LIMIT, (t) => {
  const lead = dayWith(t, { 'test/hidden/price.test.ts': skips })
  lead.gut('exam', lead.root, 'price')
  assert.doesNotMatch(lead.gut('status', 'price').out, /\[x\] the hidden/i)
  assert.match(lead.gut('status', 'price').out, /hidden/i)
})

test('the marks of a bring stay known after the next one from another folder', LIMIT, (t) => {
  const lead = dayWith(t, { [MORE]: 'hello\n' })
  for (const file of [WORDS, MORE]) lead.write(file, 'hello lead\n')
  for (const file of [WORDS, MORE]) {
    const helper = lead.place(file === WORDS ? 'one' : 'two', 'builder', 'price')
    helper.write(file, 'hello helper\n')
    lead.gut('bring', helper.root)
    assert.match(lead.read(file), /^<{7} /m)
  }
  lead.write(MORE, 'hello both\n')
  const { ok, out } = lead.gut('land', 'the words')
  assert.equal(ok, false, out)
  assert.ok(out.includes(WORDS), out)
})

test('a file in which nothing ran stands in no count of files on this computer', LIMIT, (t) => {
  const lead = startedToy(t)
  lead.write('promises/price/left.test.ts', skips)
  const out = lead.fine('try', 'price')
  assert.match(out, /^ok {2}promises [^\n]*: 1 promises in 1 files/m)
})

test('a promise that waits is not taken for built by a landing after a green try in which nothing ran in its file', LIMIT, (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  const half = (it) => `import { expect, it } from 'vitest'\n${it}('half of ten hours is ten', () => { expect(0).toBe(10) })\n`
  writer.write('promises/price/half.test.ts', half('it'))
  writer.fine('land', 'half', '--until-built', 'half is new')
  writer.write('promises/price/half.test.ts', half('it.skipIf(true)'))
  writer.fine('try', 'price')
  // Somebody else lands, so the landing asks again only what that reaches.
  lead.fine('take')
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  lead.fine('land', 'the same name')
  assert.match(writer.fine('land', 'not on this system'), /files again/)
  assert.match(lead.fine('status', '--waiting'), /half of ten hours is ten/)
})

/** Nobody has touched a folder for two hours, as far as its files say. */
function rest(path) {
  const about = lstatSync(path)
  if (about.isSymbolicLink()) return
  if (about.isDirectory()) for (const name of readdirSync(path)) rest(join(path, name))
  else utimesSync(path, new Date(Date.now() - 7_200_000), new Date(Date.now() - 7_200_000))
}

for (const [how, args] of [['gut places --clear', ['places', '--clear']], ['the command after one that found it held', ['log']]])
  test(`a folder whose handed file the lead changes at the moment ${how} sets it aside stays whole`, LIMIT, async (t) => {
    const lead = startedToy(t)
    lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
    const helper = lead.place('helper', 'reader', 'price', '--with-mine')
    rest(helper.root)
    if (args[0] === 'log') noteHeld(openStore(join(lead.clone.root, '.git')), helper.root, markPlace(helper.root), false)
    const mine = JSON.stringify(join(lead.root, RATE))
    const { came, over } = hooked(lead, `after = (name, args) => { if (name === 'renameSync' && resolve(String(args[0])) === resolve(${JSON.stringify(helper.root)})) { real.writeFileSync(${mine}, 'export const RATE = 4 / 2\\n'); real.writeFileSync(at('came'), '') } }`, args)
    await came()
    const { out } = await over
    assert.ok(existsSync(join(helper.root, RATE)), `the last copy is gone:\n${out}`)
    assert.match(helper.read(RATE), /1 \+ 1/)
  })
