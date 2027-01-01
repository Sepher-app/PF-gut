// What the promises of leaves.test.mjs and drop-held.test.mjs let through when they were attacked (BUILD-369): each test here
// was red on a believable wrong version that took somebody's work, and green on an honest one.
//
// Fixed names: those of leaves.test.mjs (GUT_SWEEP=now, GUT_RUNNER_TEMP, GUT_NO_SWEEP), none new.
// Two stand-ins look from outside at what cannot be met by chance:
//   - a module loaded into every node program gut starts writes files the moment before the first call of node:fs that could
//     take something away in the temp folder, whichever call that is;
//   - a program `git` in front of the real one writes a file right after gut asked git what stands in a folder.
// The second is a shell script, and "held" is a folder around it that may not be written to: neither on Windows.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import nodeTest, { after } from 'node:test'
import { pathToFileURL } from 'node:url'
import { unlinkModules } from '../lib/modules.mjs'
import { bin, startedToy } from './toy.mjs'

const isWindows = process.platform === 'win32'
const mayRun = !isWindows || readFileSync(join(import.meta.dirname, '..', 'lib', 'sweep.mjs'), 'utf8').includes('GUT_RUNNER_TEMP')
const test = (name, work) => nodeTest(name, { skip: mayRun ? false : 'GUT_RUNNER_TEMP is not built yet: the real temp folder of the runner would be swept' }, work)
const unixTest = (name, work) => nodeTest(name, { skip: isWindows || process.getuid() === 0 ? 'not on Windows, and not as root' : false }, work)

const NEST = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
for (const name of ['TMPDIR', 'TEMP', 'TMP']) process.env[name] = NEST
process.env.GUT_NO_SWEEP = '1'
process.env.GUT_RUNNER_TEMP = join(NEST, 'no-runner')
delete process.env.GUT_SWEEP
after(() => rmSync(NEST, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

const HOUR = 3600e3
const DAY = 24 * HOUR
const pause = (ms) => new Promise((done) => setTimeout(done, ms))
/** As if nobody had changed anything in there for so many hours; never through a link. */
function rest(path, hours) {
  const about = lstatSync(path)
  if (about.isSymbolicLink()) return
  if (about.isDirectory()) for (const name of readdirSync(path)) rest(join(path, name), hours)
  const then = new Date(Date.now() - hours * HOUR)
  utimesSync(path, then, then)
}
/** An old folder with a file in it and one further down. */
function lay(temp, name) {
  const at = join(temp, name)
  mkdirSync(join(at, 'deep', 'er'), { recursive: true })
  writeFileSync(join(at, 'x.txt'), name)
  writeFileSync(join(at, 'deep', 'er', 'y.txt'), name)
  rest(at, 999)
  return at
}
/** A project on its day branch with a temp folder of its own; `sweep` ends when the sweep has. */
function world(t, leaves = []) {
  const lead = startedToy(t)
  const temp = mkdtempSync(join(NEST, 'temp-'))
  const file = join(lead.base, 'more.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(join(lead.base, 'gut.json'), 'utf8')), leaves }))
  lead.fine('settings', file)
  const env = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', TMPDIR: temp, TEMP: temp, TMP: temp, TZ: 'UTC', GUT_SWEEP: 'now' }
  delete env.GUT_NO_SWEEP
  const sweep = (more = {}) => {
    const run = spawnSync(process.execPath, [bin, 'try'], { cwd: lead.root, encoding: 'utf8', env: { ...env, ...more } })
    assert.equal(run.status, 0, run.stdout + run.stderr)
  }
  return { lead, temp, sweep, store: join(lead.clone.root, '.git', 'gut') }
}

// ---- temporary folders

// One ending in a hundred that mkdtemp makes is such a word by chance. Such a folder of a project is left for good, but the line
// after a run has to name it all the same, and what gut itself makes has to go with any six: leaves.test.mjs asks both, with
// names that come by chance, and would be red now and then.
test('a known name with a plain word or a date behind it is somebody\'s own folder and stays, however long the word is', (t) => {
  const { temp, sweep } = world(t, [{ name: 'miniflare-', hours: 6 }, { name: 'sepher', hours: 6 }])
  const kept = ['miniflare-', 'sepher'].flatMap((name) => ['backup', 'Backup', 'photos', 'screenshots', 'Screenshots', 'documentation', '20261231'].map((word) => lay(temp, name + word)))
  const goes = ['miniflare-AbC123', 'sepherAbC123'].map((name) => lay(temp, name))
  sweep()
  assert.deepEqual(kept.filter((at) => !existsSync(join(at, 'x.txt'))), [])
  assert.deepEqual(goes.filter(existsSync), [])
})

test('one fresh file among thousands, or thirty folders deep, keeps its temporary folder', (t) => {
  const { temp, sweep } = world(t, [{ name: 'sepher-headline-', hours: 6 }])
  const [wide, deep, other] = ['WideAb1', 'DeepAb1', 'GoneAb1'].map((end) => lay(temp, `sepher-headline-${end.slice(0, 6)}`))
  const files = Array.from({ length: 12_000 }, (_, n) => join(wide, 'deep', `${String(n).padStart(5, '0')}.txt`))
  for (const file of files) writeFileSync(file, '')
  const down = join(deep, ...Array(30).fill('d'))
  mkdirSync(down, { recursive: true })
  writeFileSync(join(down, 'work.txt'), 'mine')
  for (const at of [wide, deep]) rest(at, 999)
  for (const file of [files[6000], files.at(-1), join(down, 'work.txt')]) utimesSync(file, new Date(), new Date())
  sweep()
  assert.deepEqual([files[0], files[6000], join(deep, 'x.txt'), join(down, 'work.txt'), other].map(existsSync), [true, true, true, true, false])
})

test('with settings that cannot be read no temporary folder of a project is taken, also none that an older gut knew', (t) => {
  const { temp, lead, store } = world(t, [{ name: 'sepher-headline-', hours: 6 }])
  const kept = ['sepher-headline-AbC123', 'board-pack-AbC123', `miniflare-${'a1'.repeat(16)}`].map((name) => lay(temp, name))
  const settings = readFileSync(join(store, 'gut.json'))
  const env = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_OWN: '1', TMPDIR: temp, TEMP: temp, TMP: temp, GUT_SWEEP: 'now' }
  delete env.GUT_NO_SWEEP
  for (const text of ['', '{"leaves": [{ "name"', '[]', 'null', '{"leaves": "sepher-headline-"}', '{"leaves": {}}']) {
    writeFileSync(join(store, 'gut.json'), text)
    spawnSync(process.execPath, [bin, 'try'], { cwd: lead.root, env }) // whether it works at all is not asked here
    assert.deepEqual(kept.filter((at) => !existsSync(join(at, 'x.txt'))), [], text)
  }
  writeFileSync(join(store, 'gut.json'), settings)
})

/** In each folder a file comes into the first of its `spots` that the call is not at. */
const LATE = `import fs from 'node:fs'
import { join } from 'node:path'
import { syncBuiltinESMExports } from 'node:module'
const { temp, folders, spots, done } = JSON.parse(process.env.TOY_LATE)
const write = fs.writeFileSync
const come = (path) => {
  if (!String(path).includes(temp) || fs.existsSync(done)) return
  const files = folders.map((folder) => join(folder, spots.find((spot) => !String(path).startsWith(join(folder, spot))) ?? spots[0], 'late.txt'))
  write(done, JSON.stringify(files))
  for (const file of files) write(file, 'mine')
}
for (const from of [fs, fs.promises])
  for (const name of ['unlink', 'rmdir', 'rm', 'rename', 'unlinkSync', 'rmdirSync', 'rmSync', 'renameSync']) {
    const real = from[name]
    if (real) from[name] = (path, ...more) => (come(path), real.call(from, path, ...more))
  }
syncBuiltinESMExports()
`
test('what somebody writes into an old temporary folder after the sweep has begun to take folders away stays, in the one it is at and in those behind it', (t) => {
  const { temp, lead, sweep } = world(t, [{ name: 'sepher-headline-', hours: 6 }, { name: 'sepher-no-hooks-', hours: 6, empty: true }])
  const module = join(lead.base, 'late.mjs')
  writeFileSync(module, LATE)
  const bare = (end) => {
    const at = join(temp, `sepher-no-hooks-${end}`)
    mkdirSync(at)
    rest(at, 999)
    return at
  }
  const full = (end) => {
    const at = lay(temp, `sepher-headline-${end}`)
    for (const spot of ['aa', 'zz']) {
      mkdirSync(join(at, spot))
      writeFileSync(join(at, spot, 'y.txt'), end)
    }
    rest(at, 999)
    return at
  }
  for (const [kind, make, spots] of [['empty', bare, ['.']], ['full', full, ['zz', 'aa']]]) {
    const folders = ['AAAAA1', 'BBBBB2', 'CCCCC3', 'DDDDD4'].map(make)
    const nobody = make('EEEEE5')
    const done = join(lead.base, `written-${kind}`)
    sweep({ NODE_OPTIONS: `--import=${pathToFileURL(module).href}`, TOY_LATE: JSON.stringify({ temp, folders, spots, done }) })
    assert.ok(existsSync(done), 'the sweep took something away by a call of node:fs')
    assert.deepEqual(JSON.parse(readFileSync(done, 'utf8')).filter((file) => !existsSync(file)), [], `${kind}: taken with what was just written`)
    assert.equal(existsSync(nobody), false, 'the one nobody wrote to goes')
  }
})

// ---- lists and notes

/** 90 landings with a list each, five a day long ago: [{ commit, goes }], oldest first; the fifty newest and one a day stay by themselves. */
function oldLists({ lead, store }) {
  const from = lead.clone.git('rev-parse', 'day')
  const lines = Array.from({ length: 90 }, (_, n) => `commit refs/heads/made\ncommitter toy <toy@example.test> ${1700000000 + n} +0000\ndata 1\nx\n${n === 0 ? `from ${from}\n` : ''}\n`)
  const run = spawnSync('git', ['fast-import', '--quiet'], { cwd: lead.clone.root, input: lines.join(''), encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  const commits = lead.clone.git('rev-list', '--first-parent', '--reverse', `${from}..made`).split('\n')
  lead.clone.git('update-ref', 'refs/heads/day', 'made')
  lead.clone.git('update-ref', '-d', 'refs/heads/made')
  rmSync(join(store, 'uses'), { recursive: true })
  mkdirSync(join(store, 'uses'))
  const first = (Math.floor(Date.now() / DAY) - 300) * DAY
  return commits.map((commit, n) => {
    const file = join(store, 'uses', `${commit}.json.gz`)
    writeFileSync(file, 'a list')
    const then = new Date(first + Math.floor(n / 5) * DAY + (n % 5) * 4 * HOUR)
    utimesSync(file, then, then)
    return { commit, file, goes: n < 40 && n % 5 !== 4 }
  })
}

test('when the record of the night or of one folder is broken or names a version git does not know, the lists that the others stand on stay', (t) => {
  const at = world(t)
  const { lead, store, sweep } = at
  const [one, two, lost] = ['aa', 'mm', 'zz'].map((name) => lead.place(name, 'reader', 'price'))
  const about = lost.read('.gut/place.json')
  const stand = (place, base) => place.write('.gut/place.json', JSON.stringify({ ...JSON.parse(place.read('.gut/place.json')), base }))
  const nowhere = '0123456789'.repeat(4)
  try {
    for (const [night, folder] of [
      [JSON.stringify({ head: nowhere, reds: [] }), about],
      ['{"head": "01', about],
      ['{}', JSON.stringify({ ...JSON.parse(about), base: nowhere })],
      ['{}', ''],
    ]) {
      lost.write('.gut/place.json', about)
      for (const place of [one, two]) stand(place, lead.clone.git('rev-parse', 'day'))
      const rows = oldLists(at)
      for (const [place, n] of [[one, 6], [two, 22]]) {
        assert.ok(rows[n].goes)
        stand(place, rows[n].commit)
      }
      writeFileSync(join(store, 'night.json'), night)
      lost.write('.gut/place.json', folder)
      sweep()
      assert.deepEqual([6, 22, 89].map((n) => existsSync(rows[n].file)), [true, true, true], `the night: ${night.slice(0, 20)}, the folder: ${folder.slice(0, 20)}`)
    }
  } finally {
    lost.write('.gut/place.json', about)
    for (const name of ['train.json', 'night.json']) rmSync(join(store, name), { force: true })
  }
})

test('the lists and notes of a second day branch with the same settings do not wait for the hour of the first', async (t) => {
  const [one, two] = [world(t), world(t)]
  const shared = { GUT_SWEEP: '', GUT_SLOTS: join(one.lead.base, 'shared slots'), TMPDIR: one.temp, TEMP: one.temp, TMP: one.temp }
  for (const { store, sweep } of [one, two]) {
    mkdirSync(join(store, 'landing'), { recursive: true })
    const note = join(store, 'landing', `${2 ** 30 + 7}.json`)
    writeFileSync(note, '{}')
    rest(note, 99)
    sweep(shared)
    for (let n = 0; n < 200 && existsSync(note); n++) await pause(100)
    assert.equal(existsSync(note), false)
  }
})

// ---- folders of a day branch

/** A `git` that writes TOY_LATE right after the TOY_NTH time that it told what stands in the folder TOY_ROOT. */
function lateGit(lead) {
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim()
  const folder = join(lead.base, 'programs')
  mkdirSync(folder, { recursive: true })
  const program = join(folder, 'git')
  writeFileSync(program, `#!/bin/sh
"${real}" "$@"
code=$?
case " $* " in *" write-tree "*)
  if [ "$GIT_WORK_TREE" = "$TOY_ROOT" ]; then
    echo >> "$TOY_COUNT"
    [ "$(wc -l < "$TOY_COUNT")" -eq "$TOY_NTH" ] && printf mine > "$TOY_LATE"
  fi
esac
exit $code
`)
  chmodSync(program, 0o755)
  return (args, root, nth) => {
    const late = join(root, 'src', 'late.ts')
    const count = join(lead.base, `count-${Math.random().toString(36).slice(2)}`)
    spawnSync(process.execPath, [bin, ...args], {
      cwd: lead.root,
      encoding: 'utf8',
      env: { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_OWN: '1', PATH: `${folder}${delimiter}${process.env.PATH}`, TOY_ROOT: root, TOY_NTH: String(nth), TOY_COUNT: count, TOY_LATE: late },
    })
    const asked = existsSync(count) ? readFileSync(count, 'utf8').length : 0
    return { late, isWritten: asked >= nth }
  }
}

unixTest('a file somebody writes into a folder while gut looks whether it may go is never lost, neither by drop nor by clearing nor by a later command', async (t) => {
  const lead = startedToy(t)
  const asked = lateGit(lead)
  const count = { drop: 0, clear: 0, held: 0 }
  const lost = []
  const look = (how, nth, { late, isWritten }) => {
    if (isWritten) count[how]++
    if (isWritten && !existsSync(late)) lost.push(`${how}, after look ${nth}`)
  }
  for (const nth of [1, 2, 3]) {
    const { root } = lead.place(`drop${nth}`, 'reader', 'price')
    look('drop', nth, asked(['drop', root], root, nth))
  }
  for (const nth of [1, 2, 3, 4, 5, 6]) {
    const { root } = lead.place(`clear${nth}`, 'reader', 'price')
    rest(root, 5)
    look('clear', nth, asked(['places', '--clear'], root, nth))
    if (existsSync(root)) lead.fine('drop', root, '--anyway')
  }
  for (const nth of [1, 2]) {
    const { root } = lead.place(`held/late${nth}`, 'reader', 'price')
    chmodSync(dirname(root), 0o555)
    let seen
    try {
      seen = asked(['drop', root], root, nth)
    } finally {
      chmodSync(dirname(root), 0o755)
    }
    lead.fine('log')
    lead.fine('log')
    look('held', nth, seen)
    if (existsSync(root)) unlinkModules(root)
  }
  assert.ok(count.drop >= 1 && count.clear >= 2 && count.held >= 1, JSON.stringify(count))
  assert.deepEqual(lost, [])
})

nodeTest('a folder in which somebody made another repository holds work that has not landed: it cannot go and is not dropped', (t) => {
  const lead = startedToy(t)
  const [one, empty] = ['one', 'empty'].map((name) => lead.place(name, 'reader', 'price'))
  const inner = join(one.root, 'tried', 'inner')
  mkdirSync(inner, { recursive: true })
  writeFileSync(join(inner, 'work.txt'), 'mine')
  for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=toy', '-c', 'user.email=toy@example.test', 'commit', '-qm', 'mine']]) {
    const run = spawnSync('git', args, { cwd: inner, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
  }
  for (const { root } of [one, empty]) rest(root, 2000)
  lead.fine('places', '--clear')
  assert.deepEqual([join(inner, 'work.txt'), empty.root].map(existsSync), [true, false])
  assert.equal(lead.gut('drop', one.root).ok, false)
  assert.ok(existsSync(join(inner, 'work.txt')))
})

unixTest('what git would not tell of a noted folder keeps it all the same: a file hidden from its helper, an edit of the same length with the old time, work in a repository inside', async (t) => {
  const lead = startedToy(t)
  const places = Object.fromEntries(['hidden', 'dated', 'inner', 'untouched'].map((name) => [name, lead.place(`held/${name}`, 'builder', 'price')]))
  const inner = join(places.inner.root, 'tried', 'inner')
  mkdirSync(inner, { recursive: true })
  writeFileSync(join(inner, 'work.txt'), 'old')
  for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=toy', '-c', 'user.email=toy@example.test', 'commit', '-qm', 'old']]) spawnSync('git', args, { cwd: inner })
  const held = join(lead.base, 'held')
  const dated = join(places.dated.root, 'src', 'rate.ts')
  // A whole second, so that exactly this time can be given back to it.
  const then = new Date(Math.floor(Date.now() / 1000) * 1000 - HOUR)
  utimesSync(dated, then, then)
  try {
    chmodSync(held, 0o555)
    for (const { root } of Object.values(places)) lead.gut('drop', root, '--anyway')
    await pause(50)
    places.hidden.write('test/hidden/price.test.ts', 'mine')
    writeFileSync(dated, readFileSync(dated, 'utf8').replace('2', '3'))
    utimesSync(dated, then, then)
    writeFileSync(join(inner, 'work.txt'), 'new')
  } finally {
    chmodSync(held, 0o755)
  }
  try {
    lead.fine('log')
    lead.fine('log')
    assert.equal(existsSync(places.untouched.root), false, 'the one nobody wrote to goes')
    const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : 'gone')
    assert.deepEqual([read(join(places.hidden.root, 'test', 'hidden', 'price.test.ts')), read(dated), read(join(inner, 'work.txt'))], ['mine', 'export const RATE = 3\n', 'new'])
  } finally {
    for (const { root } of Object.values(places)) if (existsSync(root)) unlinkModules(root)
  }
})

unixTest('a command given further down in a noted folder does not take that folder away from under itself', (t) => {
  const lead = startedToy(t)
  const { root } = lead.place('held/one', 'reader', 'price')
  chmodSync(dirname(root), 0o555)
  lead.gut('drop', root)
  chmodSync(dirname(root), 0o755)
  try {
    const run = spawnSync(process.execPath, [bin, 'log'], { cwd: join(root, 'src'), encoding: 'utf8', env: { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_OWN: '1' } })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    assert.ok(existsSync(join(root, 'src', 'price.ts')))
  } finally {
    if (existsSync(root)) unlinkModules(root)
  }
})
