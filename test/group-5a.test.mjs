// Group 5a of package 158, 1 January 2027: nothing is lost and nothing false is green. What must be true stands in
// docs/package-158-rules.md, "Group 5", points 1 to 6.
//
// How a moment is met without luck: gut runs with a module loaded first that looks before and after each call that writes
// or starts a program, and ends gut, or holds it, there. Nothing here hangs on the names of gut's own functions, but on these:
//   .gone-                    the name of a folder that was set aside, as drop-held.test.mjs has it
//   <store>/notes/            where the notes of the parts lie
//   <store>/waiting, asked    the notes of point 6, <version>.json
//   update-ref                the git command that moves the day branch
// Words looked for: "nothing ran", on one line with the name of the file.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { bin, makeToy, startedToy } from './toy.mjs'

process.env.GUT_NO_SWEEP = '1'
for (const name of ['GUT_SWEEP', 'GUT_HELD', 'GUT_NOW', 'GUT_NIGHT_AIR', 'GUT_NIGHT_WAIT', 'AIR_EACH', 'AIR_SSH']) delete process.env[name]

const LIMIT = { timeout: 120_000 }
const RATE = 'src/rate.ts'
const WORDS = 'data/words.txt'
const MORE = 'data/more.txt'
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const storeAt = (lead, ...path) => join(lead.clone.root, '.git', 'gut', ...path)
const rest = (ms) => new Promise((done) => setTimeout(done, ms))

/** A day that began with more files and settings than the toy has. */
function dayWith(t, files, more = {}) {
  const clone = makeToy(t)
  for (const [file, text] of Object.entries(files)) clone.write(file, text)
  clone.git('add', '-A')
  clone.git('commit', '-qm', 'more')
  const settings = join(clone.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...read(settings), ...more }))
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  return Object.assign(clone.lead, { clone })
}

/**
 * Runs gut in a folder with `hook` in it: the text of before(name, args) and after(name, args), which are called around
 * every call that writes, moves or starts something. In it: real (the calls as they are), at(name) (a file both sides
 * know), die() and hold(until, ms). Gives { ok, out, has }.
 */
let runs = 0
function hooked(place, hook, args, cwd = place.root) {
  const folder = join(place.base, `hook-${runs++}`)
  mkdirSync(folder)
  const at = (name) => join(folder, name)
  writeFileSync(at('first.mjs'), `import fs from 'node:fs'
import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { join, resolve } from 'node:path'
const real = { ...fs }
const at = (name) => join(${JSON.stringify(folder)}, name)
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const die = () => { real.writeFileSync(at('died'), ''); process.kill(process.pid, 'SIGKILL'); sleep(60_000) }
const hold = (until, ms) => { real.writeFileSync(at('held'), ''); for (const end = Date.now() + ms; !until() && Date.now() < end; ) sleep(25) }
const text = (file) => { try { return real.readFileSync(file, 'utf8') } catch { return '' } }
const plain = (path) => String(path).replaceAll('\\\\', '/')
let before = () => {}
let after = () => {}
${hook}
// Not in what gut starts: that has the same module loaded first.
if (/gut\\.mjs$/.test(process.argv[1] ?? '')) {
  let isInside = false
  const around = (from, names) => {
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
  }
  around(fs, ['writeFileSync', 'appendFileSync', 'renameSync', 'copyFileSync', 'rmSync', 'closeSync'])
  around(cp, ['spawnSync', 'execFileSync'])
  syncBuiltinESMExports()
}
`)
  const env = { ...process.env, GUT_SLOTS: join(place.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', NODE_OPTIONS: `--import=${pathToFileURL(at('first.mjs')).href}` }
  const over = new Promise((done) => {
    const child = spawn(process.execPath, [bin, ...args], { cwd, env, windowsHide: true })
    let out = ''
    for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (piece) => (out += piece))
    child.on('close', (code) => done({ ok: code === 0, out }))
  })
  return { at, over }
}
/** The same, and the moment has to have come: gut was killed there. */
async function killed(place, hook, args) {
  const { at, over } = hooked(place, hook, args)
  const { out } = await over
  assert.ok(existsSync(at('died')), `the moment never came:\n${out}`)
}
/** Two commands, the second while the first is held at its moment, until the second has ended or four seconds have passed. */
async function atOnce(place, hook, one, two, cwd) {
  const { at, over } = hooked(place, hook.replace('HOLD', "hold(() => real.existsSync(at('second')), 4000)"), one.args, cwd ?? one.place.root)
  let isOver = false
  const first = over.then((end) => ((isOver = true), end))
  while (!existsSync(at('held')) && !isOver) await rest(25)
  assert.ok(existsSync(at('held')), `the moment never came:\n${isOver ? (await first).out : ''}`)
  const second = await hooked(place, '', two.args, cwd ?? two.place.root).over
  writeFileSync(at('second'), '')
  return [await first, second]
}

// ---- 1: what was written with marks is known to be marked

const isMarked = (place, file) => /^<{7} /m.test(place.read(file))
/** Killed as soon as one of these files holds marks. */
const ATMARKS = (place, files) => `after = () => { if (${JSON.stringify(files.map((file) => join(place.root, file)))}.some((file) => /^<{7} /m.test(text(file)))) die() }`

test('a gut bring that is killed right after it wrote the first file with marks leaves no folder that can land them, and a file it never came to holds up no landing', LIMIT, async (t) => {
  const lead = dayWith(t, { [MORE]: 'hello\n' })
  const helper = lead.place('helper', 'builder', 'price')
  for (const [place, name] of [[lead, 'lead'], [helper, 'helper']]) for (const file of [WORDS, MORE]) place.write(file, `hello ${name}\n`)
  await killed(lead, ATMARKS(lead, [WORDS, MORE]), ['bring', helper.root])
  const marked = [WORDS, MORE].filter((file) => isMarked(lead, file))
  assert.equal(marked.length, 1)
  const before = lead.clone.git('rev-parse', 'day')
  const { ok, out } = lead.gut('land', 'both words')
  assert.equal(lead.clone.git('rev-parse', 'day'), before, `the marks landed:\n${out}`)
  assert.equal(ok, false)
  assert.ok(out.includes(marked[0]), out)
  lead.write(marked[0], 'hello both\n')
  lead.fine('land', 'both words')
})

test('a gut take --marked that is killed right after it wrote marks leaves no folder from which they are handed to a helper', LIMIT, async (t) => {
  const lead = startedToy(t)
  const other = lead.place('other', 'lead')
  other.write(WORDS, 'hello other\n')
  other.fine('land', 'another word')
  lead.write(WORDS, 'hello lead\n')
  await killed(lead, ATMARKS(lead, [WORDS]), ['take', '--marked'])
  const { ok, out } = lead.gut('place', join(lead.base, 'helper'), 'reader', 'price', '--with-mine')
  assert.equal(ok, false, out)
  assert.ok(out.includes(WORDS), out)
})

// ---- 2: what waits, and the branch

const HALF = `import { expect, it } from 'vitest'
import * as all from '../../src/price'
it('half of ten hours is ten', () => { expect((all as any).half(10)).toBe(10) })
`
const waits = (lead) => /half of ten hours is ten/.test(lead.fine('status', '--waiting'))

test('a landing that is killed at the moment the branch has moved has noted what waits: nobody is red for it, also not after the next landing', LIMIT, async (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/half.test.ts', HALF)
  const ref = join(lead.clone.root, '.git', 'refs', 'heads', 'day')
  const was = readFileSync(ref, 'utf8')
  await killed(writer, `after = () => { if (![${JSON.stringify(was)}, ''].includes(text(${JSON.stringify(ref)}))) die() }`, ['land', 'half', '--until-built', 'half is new'])
  assert.notEqual(readFileSync(ref, 'utf8'), was)
  lead.fine('take')
  const first = lead.gut('try', 'price')
  assert.ok(first.ok, first.out)
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  lead.fine('land', 'the same name')
  const then = lead.gut('try', 'price', '--again')
  assert.ok(then.ok, then.out)
})

test('a landing that is killed before the branch moves changes nothing of what waits', LIMIT, async (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/half.test.ts', HALF)
  writer.fine('land', 'half', '--until-built', 'half is new')
  const builder = lead.place('builder', 'builder', 'price')
  builder.write('src/price.ts', `${builder.read('src/price.ts')}export const half = (hours: number): number => price(hours) / 2\n`)
  const before = lead.clone.git('rev-parse', 'day')
  await killed(builder, `before = (name, [program, args]) => { if (program === 'git' && args.includes('update-ref')) die() }`, ['land', 'half is built', '--no-guesses'])
  assert.equal(lead.clone.git('rev-parse', 'day'), before)
  assert.ok(waits(lead), 'it is not built in any version, so it waits')
  lead.fine('take')
  const { ok, out } = lead.gut('try', 'price')
  assert.ok(ok, out)
  builder.fine('land', 'half is built', '--no-guesses')
  assert.ok(!waits(lead), 'and now it is')
})

// ---- 3: two notes about one part

const BESIDE = /\[x\] old and new do the same/
const READ = /\[x\] somebody who wrote none of it has read it/
const ATNOTE = (work) => `before = (name, [, to]) => { if (name === 'renameSync' && plain(to).includes('/gut/notes/')) ${work} }`
const byHand = ['beside', 'price', '--by-hand', 'forty bills']

test('two commands that note something about one part at the same time both keep their note', LIMIT, async (t) => {
  const lead = startedToy(t)
  const reader = lead.place('reader', 'reader', 'price')
  const ends = await atOnce(lead, `let isFirst = true\n${ATNOTE('if (isFirst) { isFirst = false; HOLD }')}`, { place: lead, args: byHand }, { place: reader, args: ['read', 'all of it'] })
  for (const { ok, out } of ends) assert.ok(ok, out)
  const { out } = lead.gut('status', 'price')
  assert.match(out, BESIDE)
  assert.match(out, READ)
})

test('a command that is killed while it notes something about a part holds up no other note', LIMIT, async (t) => {
  const lead = startedToy(t)
  const reader = lead.place('reader', 'reader', 'price')
  await killed(lead, ATNOTE('die()'), byHand)
  const since = Date.now()
  reader.fine('read', 'all of it')
  assert.ok(Date.now() - since < 30_000, 'it did not wait for who is gone')
  assert.match(lead.gut('status', 'price').out, READ)
})

// ---- 4: gut drop

const isMoved = (place) => `name === 'renameSync' && resolve(String(args[0])) === resolve(${JSON.stringify(place.root)})`

test('a helper\'s folder whose handed file the lead changes at the moment it is set aside is not dropped and stands whole where it stood', LIMIT, async (t) => {
  const lead = startedToy(t)
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  const helper = lead.place('helper', 'reader', 'price', '--with-mine')
  const files = () => readdirSync(helper.root).sort()
  const before = files()
  const mine = JSON.stringify(join(lead.root, RATE))
  const { at, over } = hooked(lead, `after = (name, args) => { if (${isMoved(helper)}) { real.writeFileSync(${mine}, 'export const RATE = 4 / 2\\n'); real.writeFileSync(at('changed'), '') } }`, ['drop', helper.root])
  const { ok, out } = await over
  assert.ok(existsSync(at('changed')), `it was never set aside:\n${out}`)
  assert.ok(existsSync(join(helper.root, RATE)), `the last copy is gone:\n${out}`)
  assert.equal(ok, false, out)
  assert.match(helper.read(RATE), /1 \+ 1/)
  assert.deepEqual(files(), before)
  assert.deepEqual(readdirSync(lead.base).filter((name) => name.includes('.gone-')), [])
})

test('of two folders that handed each other the same file and are dropped at the same moment one stays with it', LIMIT, async (t) => {
  const lead = startedToy(t)
  const second = lead.place('second', 'lead')
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  lead.fine('hand', second.root)
  lead.write(RATE, 'export const RATE = 2\n')
  second.fine('hand', lead.root)
  assert.match(lead.read(RATE), /1 \+ 1/)
  // From outside: Windows keeps a folder that somebody stands in.
  const ends = await atOnce(lead, `before = (name, args) => { if (${isMoved(lead)}) HOLD }`, { args: ['drop', lead.root] }, { args: ['drop', second.root] }, lead.clone.root)
  const left = [lead, second].filter((place) => existsSync(join(place.root, RATE)) && /1 \+ 1/.test(place.read(RATE)))
  assert.equal(left.length, 1, ends.map(({ out }) => out).join('\n---\n'))
})

// ---- 5: where nothing ran, nothing is green

const LEFT = 'promises/price/left.test.ts'
const RUNS = 'promises/price/runs.test.ts'
const leftOut = "import { expect, it } from 'vitest'\nit.skipIf(true)('not on this system', () => { expect(1).toBe(1) })\n"
const runsHere = "import { expect, it } from 'vitest'\nit('is one', () => { expect(1).toBe(1) })\n"
const named = (out, file) => out.split('\n').filter((line) => /nothing ran/.test(line) && line.includes(file)).length

test('a promise file that is left out on this system is named once as one in which nothing ran, and refuses no landing, beside others and alone', LIMIT, (t) => {
  const lead = startedToy(t)
  lead.write(LEFT, leftOut)
  lead.write(RUNS, runsHere)
  const beside = lead.fine('land', 'one that runs and one that does not')
  assert.equal(named(beside, LEFT), 1, beside)
  assert.equal(named(beside, RUNS), 0, beside)
  lead.write(LEFT, `// again\n${leftOut}`)
  const alone = lead.gut('land', 'the one that does not')
  assert.ok(alone.ok, alone.out)
  assert.equal(named(alone.out, LEFT), 1, alone.out)
})

test('gut each names a file in which nothing ran, and a part of which nothing ran is not noted as green', LIMIT, (t) => {
  const lead = startedToy(t)
  lead.write(LEFT, leftOut)
  lead.write('promises/tax/tax.test.ts', leftOut)
  const { out } = lead.gut('each')
  assert.ok(named(out, LEFT) > 0, out)
  assert.ok(named(out, 'promises/tax/tax.test.ts') > 0, out)
  assert.doesNotMatch(lead.gut('status', 'tax').out, /\[x\] its promises are green/)
})

/** The other system: each file is green there, but how.json says in which nothing ran (left), which it does not tell of (silent), or that it is off. */
const MOON = `import { readFileSync } from 'node:fs'
const how = JSON.parse(readFileSync(new URL('how.json', import.meta.url), 'utf8'))
if (how.off) { console.log('the Moon is off'); process.exit(75) }
for (const file of process.argv.slice(2)) if (!how.silent?.includes(file)) console.log(JSON.stringify({ file, passed: how.left?.includes(file) ? 0 : 1, failed: [] }))
console.log('MOON green')
`
function withMoon(t, more = {}) {
  const clone = makeToy(t)
  const at = (name) => join(clone.base, name)
  const how = (one) => writeFileSync(at('how.json'), JSON.stringify(one))
  writeFileSync(at('moon.mjs'), MOON)
  how({})
  writeFileSync(at('gut.json'), JSON.stringify({ ...read(at('gut.json')), far: { name: 'Moon', run: [at('moon.mjs')], parts: ['price'], red: 'MOON RED' }, ...more }))
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  const lead = Object.assign(clone.lead, { clone })
  const owed = () => Number(/(\d+) promise files were never asked on Moon/.exec(lead.gut('status').out)?.[1] ?? 0)
  return { lead, how, owed }
}

// The lead's word, 1 January 2027: what is left out there is left out for good, so it is named and owed no longer.
test('a file in which nothing ran on the other system is named, is in no count of green ones, refuses no landing and is owed no longer; one without an answer stays owed', LIMIT, (t) => {
  const { lead, how, owed } = withMoon(t)
  how({ left: [LEFT] })
  for (const file of [LEFT, RUNS]) lead.write(file, runsHere)
  const landed = lead.fine('land', 'two more')
  assert.ok(named(landed, LEFT) > 0, landed)
  assert.doesNotMatch(landed, /^ok {2}Moon[^\n]*: 2 files/m)
  assert.equal(owed(), 0)
  how({ off: true })
  for (const file of [LEFT, RUNS]) lead.write(file, `// again\n${runsHere}`)
  lead.fine('land', 'both again')
  assert.equal(owed(), 2)
  how({ silent: [LEFT] })
  const silent = lead.gut('far')
  assert.equal(silent.ok, false, silent.out)
  assert.equal(owed(), 1, 'no answer is not the same as nothing ran')
  how({ left: [LEFT] })
  const { out } = lead.gut('far')
  assert.ok(named(out, LEFT) > 0, out)
  assert.equal(owed(), 0)
})

test('a night in which nothing ran in a file of the other system names it, does not count it as green and lets it be owed no longer', LIMIT, (t) => {
  const { lead, how, owed } = withMoon(t, { nightOn: 'away' })
  how({ off: true })
  for (const file of [LEFT, RUNS]) lead.write(file, runsHere)
  lead.fine('land', 'two more')
  assert.equal(owed(), 2)
  how({ left: [LEFT] })
  const { out } = lead.gut('night')
  assert.ok(named(out, LEFT) > 0, out)
  assert.doesNotMatch(out, /green, 4 files/)
  assert.equal(owed(), 0, out)
})

// ---- 6: the notes in waiting and asked

const HOUR = 3600e3
const DAY = 24 * HOUR
const KINDS = ['waiting', 'asked']

test('of the notes of landings in waiting and asked the newest fifty stay, of the older ones the newest of each day, and each that the branch, a folder, a landing or the night stands on', LIMIT, (t) => {
  const lead = startedToy(t)
  const [one, two] = ['one', 'two'].map((name) => lead.place(name, 'reader', 'price'))
  // A folder that gut has no note of: only the running landing leads to it.
  for (const name of readdirSync(storeAt(lead, 'places'))) if (/[\\/]two"/.test(readFileSync(storeAt(lead, 'places', name), 'utf8'))) rmSync(storeAt(lead, 'places', name))
  const from = lead.clone.git('rev-parse', 'day')
  const lines = Array.from({ length: 100 }, (_, n) => `commit refs/heads/made\ncommitter toy <toy@example.test> ${1700000000 + n} +0000\ndata 1\nx\n${n === 0 ? `from ${from}\n` : ''}\n`)
  const made = spawnSync('git', ['fast-import', '--quiet'], { cwd: lead.clone.root, input: lines.join(''), encoding: 'utf8' })
  assert.equal(made.status, 0, made.stderr)
  const commits = lead.clone.git('rev-list', '--first-parent', `${from}..made`).split('\n')
  lead.clone.git('update-ref', 'refs/heads/day', commits[0])
  // The fifty newest in two days, then five a day for ten days. The end of the branch has an old note: row 52.
  ;[commits[0], commits[52]] = [commits[52], commits[0]]
  const midnight = Math.floor(Date.now() / DAY) * DAY
  const times = commits.map((_, k) => (k < 50 ? midnight - DAY - k * HOUR : midnight - (7 + Math.floor((k - 50) / 5)) * DAY + (20 - 4 * ((k - 50) % 5)) * HOUR))
  const stay = new Set(commits.filter((_, k) => k < 50 || k % 5 === 0))
  const held = { branch: 52, folder: 58, landing: 63, night: 69 }
  const stand = (place, commit) => place.write('.gut/place.json', JSON.stringify({ ...JSON.parse(place.read('.gut/place.json')), base: commit }))
  stand(one, commits[held.folder])
  stand(two, commits[held.landing])
  writeFileSync(storeAt(lead, 'night.json'), JSON.stringify({ head: commits[held.night], at: 0, reds: [] }))
  mkdirSync(storeAt(lead, 'landing'), { recursive: true })
  writeFileSync(storeAt(lead, 'landing', `${process.pid}.json`), JSON.stringify({ pid: process.pid, since: Date.now(), root: two.root, files: [RATE] }))
  for (const k of Object.values(held)) {
    assert.ok(!stay.has(commits[k]), `row ${k} would stay anyway`)
    stay.add(commits[k])
  }
  const sweep = () => {
    const env = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', GUT_NO_SWEEP: '', GUT_SWEEP: 'now' }
    const run = spawnSync(process.execPath, [bin, 'try'], { cwd: lead.root, encoding: 'utf8', env })
    assert.equal(run.status, 0, run.stdout + run.stderr)
  }
  const there = (kind) => new Set(readdirSync(storeAt(lead, kind)).map((name) => name.split('.')[0]))
  const lay = (kind, rows, timeOf) => {
    rmSync(storeAt(lead, kind), { recursive: true, force: true })
    mkdirSync(storeAt(lead, kind))
    for (const k of rows) {
      const file = storeAt(lead, kind, `${commits[k]}.json`)
      writeFileSync(file, '{}')
      utimesSync(file, new Date(timeOf(k)), new Date(timeOf(k)))
    }
  }
  const all = commits.map((_, k) => k)
  for (const kind of KINDS) lay(kind, all, (k) => times[k])
  sweep()
  for (const kind of KINDS) {
    const left = there(kind)
    assert.deepEqual(all.filter((k) => stay.has(commits[k]) !== left.has(commits[k])).map((k) => `${kind} ${k} ${left.has(commits[k]) ? 'was left' : 'was taken'}`), [])
  }
  // Fewer than fifty stay however old they are.
  for (const kind of KINDS) lay(kind, all.slice(0, 49), (k) => midnight - 200 * DAY + k * 60_000)
  sweep()
  for (const kind of KINDS) assert.equal(there(kind).size, 49, kind)
})
