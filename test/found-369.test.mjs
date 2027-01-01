// What a reader of BUILD-369 found: each test was red when it was written. See leaves.test.mjs and drop-held.test.mjs for the
// fixed names. A module loaded into every node program gut starts stands in for what happens at a bad moment.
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
function gutWith(lead, text, args, { cwd = lead.root, ...more } = {}) {
  const module = join(lead.base, `first-${Math.random().toString(36).slice(2)}.mjs`)
  writeFileSync(module, `import fs from 'node:fs'\nimport { syncBuiltinESMExports } from 'node:module'\n${text}\nsyncBuiltinESMExports()\n`)
  const env = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', NODE_OPTIONS: `--import=${pathToFileURL(module).href}`, ...more }
  const run = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8', env })
  return { code: run.status, signal: run.signal ?? (process.platform === 'win32' && run.status === 1 ? 'SIGKILL' : null), out: run.stdout + run.stderr }
}
const asides = (folder) => readdirSync(folder).filter((name) => name.includes('.gone-'))
/** What a failed test leaves: its links go before the rest. */
const tidy = (folder) => {
  if (!existsSync(folder)) return
  for (const name of readdirSync(folder)) if (existsSync(join(folder, name, '.gut'))) unlinkModules(join(folder, name))
}

test('a folder stays where it was when a file in it goes away by itself while gut looks at it the last time', (t) => {
  const lead = startedToy(t)
  const { root } = lead.place('far/one', 'reader', 'price')
  const far = dirname(root)
  t.after(() => tidy(far))
  // An editor's own short-lived file, listed and gone before it is looked at.
  const { out } = gutWith(lead, `
const { renameSync, readdirSync, lstatSync } = fs
let away = null
fs.renameSync = (from, to) => { renameSync(from, to); if (String(to).includes('.gone-')) { away = String(to); fs.writeFileSync(away + '/src/short.tmp', '') } }
fs.lstatSync = (path, ...more) => { if (away && String(path).replaceAll('\\\\', '/') === away.replaceAll('\\\\', '/') + '/src/short.tmp') fs.unlinkSync(path); return lstatSync(path, ...more) }
`, ['drop', root])
  assert.doesNotMatch(out, /is gone$/m)
  assert.deepEqual({ there: existsSync(join(root, 'src', 'price.ts')), asides: asides(far).length }, { there: true, asides: 0 }, out)
})

test('a folder set aside by a command that was stopped right then is put back or taken by the next one, and not left under a name nobody knows', (t) => {
  const lead = startedToy(t)
  const { root } = lead.place('far/one', 'reader', 'price')
  const far = dirname(root)
  t.after(() => tidy(far))
  const { signal, out } = gutWith(lead, `
const { renameSync } = fs
fs.renameSync = (from, to) => { renameSync(from, to); if (String(to).includes('.gone-')) process.kill(process.pid, 'SIGKILL') }
`, ['drop', root])
  assert.equal(signal, 'SIGKILL', out)
  assert.equal(asides(far).length, 1)
  lead.fine('log')
  lead.fine('places')
  lead.fine('log')
  assert.deepEqual(asides(far), [])
})

unixTest('a dropped folder that some program goes on holding is not looked through again by the next command', (t) => {
  const lead = startedToy(t)
  const { root } = lead.place('held/one', 'reader', 'price')
  mkdirSync(join(root, 'many'))
  for (let n = 0; n < 3000; n++) writeFileSync(join(root, 'many', `${n}.txt`), '')
  chmodSync(dirname(root), 0o555)
  assert.match(lead.gut('drop', root, '--anyway').out, /a program holds/)
  const note = join(lead.base, 'looks')
  // The first one after the drop looks; then ten minutes pass before another does.
  lead.gut('log')
  let out
  try {
    out = gutWith(lead, `
const { lstatSync } = fs
let looks = 0
fs.lstatSync = (...all) => { if (String(all[0]).includes('/many/')) looks++; return lstatSync(...all) }
process.on('exit', () => fs.writeFileSync(${JSON.stringify(note)}, String(looks)))
`, ['log']).out
  } finally {
    chmodSync(dirname(root), 0o755)
    tidy(dirname(root))
  }
  const looks = Number(readFileSync(note, 'utf8'))
  assert.ok(looks < 3000, `gut log looked ${looks} times at the 3000 files of a folder it has nothing to do with: ${out}`)
})

test('the sweep that goes on beside a command does not stand in the folder the command was given in', (t) => {
  const lead = startedToy(t)
  const { root } = lead.place('one', 'reader', 'price')
  const note = join(lead.base, 'stands')
  // On Windows a program holds the folder it stands in, so gut itself would keep this one from being dropped.
  gutWith(lead, `if (process.argv[1]?.endsWith('sweep.mjs')) fs.writeFileSync(${JSON.stringify(note)}, process.cwd())`, ['try'], { cwd: root, GUT_NO_SWEEP: '', GUT_SWEEP: 'now' })
  const stands = readFileSync(note, 'utf8')
  assert.equal(stands === root || stands.startsWith(`${root}/`) || stands.startsWith(`${root}\\`), false, `it stands in ${stands}`)
})

test('a folder in the temp folder that a person named by a quarter, a version or two words stays', (t) => {
  const lead = startedToy(t)
  const temp = mkdtempSync(join(NEST, 'temp-'))
  const { leaves } = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'projects', 'engine.json'), 'utf8'))
  const file = join(lead.base, 'more.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(join(lead.base, 'gut.json'), 'utf8')), leaves }))
  lead.fine('settings', file)
  const names = ['project report 2027Q1', 'project report v2JAN1', 'usage of apps 2026Q4', 'sepher store MyCopy']
  for (const name of names) {
    mkdirSync(join(temp, name))
    writeFileSync(join(temp, name, 'work.txt'), 'mine')
    rest(join(temp, name), 99)
  }
  gutWith(lead, '', ['try'], { GUT_NO_SWEEP: '', GUT_SWEEP: 'now', TMPDIR: temp, TEMP: temp, TMP: temp })
  assert.deepEqual(names.filter((name) => !existsSync(join(temp, name, 'work.txt'))), [], 'taken')
})

test('a folder that was out of its place for a moment while somebody asked for all folders still asks every test its change reaches', (t) => {
  const lead = startedToy(t)
  // From this landing on the test of the words needs the name too: only the list of this landing knows.
  lead.write('test/words.test.ts', `import { expect, it } from 'vitest'\nimport { name } from '../src/name'\nit('says the name', () => { expect(name()).toBe('toy') })\n`)
  lead.write('test/name.test.ts', `import { expect, it } from 'vitest'\nit('asks nothing', () => { expect(1).toBe(1) })\n`)
  lead.fine('land', 'the words need the name')
  const store = join(lead.clone.root, '.git', 'gut')
  const stood = lead.clone.git('rev-parse', 'day')
  const list = join(store, 'uses', `${stood}.json.gz`)
  assert.ok(existsSync(list))
  const away = lead.place('far/away', 'lead')
  t.after(() => tidy(dirname(away.root)))

  // As gut drop itself does when it finds that somebody wrote meanwhile: aside, and back.
  renameSync(away.root, `${away.root}.aside`)
  renameSync(dirname(away.root), `${dirname(away.root)}-moved`)
  lead.fine('places')
  renameSync(`${dirname(away.root)}-moved`, dirname(away.root))
  renameSync(`${away.root}.aside`, away.root)

  // Sixty landings later, all with newer lists.
  const lines = Array.from({ length: 60 }, (_, n) => `commit refs/heads/made\ncommitter toy <toy@example.test> ${1900000000 + n} +0000\ndata 1\nx\n${n === 0 ? `from ${stood}\n` : ''}\n`)
  const made = spawnSync('git', ['fast-import', '--quiet'], { cwd: lead.clone.root, input: lines.join(''), encoding: 'utf8' })
  assert.equal(made.status, 0, made.stderr)
  const commits = lead.clone.git('rev-list', '--first-parent', '--reverse', `${stood}..made`).split('\n')
  lead.clone.git('update-ref', 'refs/heads/day', 'made')
  const noon = (Math.floor(Date.now() / DAY) - 20) * DAY + 12 * HOUR
  const at = (file, ms) => utimesSync(file, new Date(ms), new Date(ms))
  at(list, noon)
  commits.forEach((commit, n) => {
    const file = join(store, 'uses', `${commit}.json.gz`)
    writeFileSync(file, readFileSync(list))
    at(file, noon + (n + 1) * 60_000)
  })
  // Before the landing another day, so that an older list is there to fall back to.
  for (const name of readdirSync(join(store, 'uses'))) if (!name.startsWith(stood) && !commits.some((c) => name.startsWith(c))) at(join(store, 'uses', name), noon - 3 * DAY)
  lead.write('.gut/place.json', JSON.stringify({ ...JSON.parse(lead.read('.gut/place.json')), base: commits.at(-1) }))
  for (const name of ['train.json', 'night.json']) rmSync(join(store, name), { force: true })
  gutWith(lead, '', ['try'], { GUT_NO_SWEEP: '', GUT_SWEEP: 'now' })

  away.change('src/name.ts', "'toy'", "'boy'")
  const { ok, out } = away.gut('try')
  assert.equal(ok, false, `green, and the test of the words was never asked (its list is ${existsSync(list) ? 'there' : 'gone'}):\n${out}`)
})
