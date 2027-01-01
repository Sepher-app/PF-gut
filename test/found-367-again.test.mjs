// Found by reading the mends of BUILD-367. Each of these is red on the code that was read.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, openSync, closeSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { bin, startedToy } from './toy.mjs'

process.env.GUT_NO_SWEEP = '1'
const LIMIT = { timeout: 300_000 }
const LINUX = process.platform !== 'win32'
const SECRET = 'a hundred hours are 200'
/**
 * As a gut wrongs leaves it that was killed five minutes ago: the right code is that of the day branch, and the note names
 * the wrong one too. Without that, as an older gut wrote it, nobody can tell a wrong version from somebody's own words.
 */
function stopWrongs(lead, place) {
  const note = join(place.root, '.gut', 'wrong-in.json')
  place.change('src/price.ts', 'LEAST = 5', 'LEAST = 6')
  const env = { ...process.env, GIT_INDEX_FILE: join(lead.base, 'made'), GIT_DIR: join(lead.clone.root, '.git'), GIT_WORK_TREE: place.root }
  const git = (...args) => execFileSync('git', args, { cwd: place.root, encoding: 'utf8', env }).trim()
  git('read-tree', 'day')
  git('add', 'src/price.ts')
  writeFileSync(note, JSON.stringify({ tree: git('rev-parse', 'day^{tree}'), files: ['src/price.ts'], made: git('write-tree') }))
  const then = new Date(Date.now() - 5 * 60e3)
  utimesSync(note, then, then)
}

test('what somebody wrote after a gut wrongs was stopped is still there after the command that the refused drop advises', LIMIT, (t) => {
  const lead = startedToy(t)
  const place = lead.place('wronged', 'builder', 'price')
  stopWrongs(lead, place)
  place.write('src/price.ts', `${place.read('src/price.ts')}export const mine = 'an hour of work'\n`)
  const { ok, out } = lead.gut('drop', place.root)
  assert.equal(ok, false, out)
  assert.match(out, /gut diff, typed in that folder/)
  const said = place.gut('diff').out
  assert.ok(place.read('src/price.ts').includes('an hour of work'), `LOST: ${said}`)
})

test('the command that a refused drop advises for a stopped gut wrongs also works in a folder of an earlier day', LIMIT, (t) => {
  const lead = startedToy(t)
  const place = lead.place('wronged', 'builder', 'price')
  stopWrongs(lead, place)
  lead.clone.fine('begin', 'next', join(lead.base, 'next'))
  const { ok, out } = lead.clone.gut('drop', place.root)
  assert.equal(ok, false, out)
  assert.match(out, /gut diff, typed in that folder/)
  const advised = place.gut('diff')
  assert.ok(advised.ok, advised.out)
  lead.clone.fine('drop', place.root)
})

test('gut show gives a builder no lines of a hidden test', LIMIT, (t) => {
  const lead = startedToy(t)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  lead.fine('land', 'the rate')
  const builder = lead.place('hands', 'builder', 'price')
  assert.equal(existsSync(join(builder.root, 'test', 'hidden', 'price.test.ts')), false)
  const { out } = builder.gut('show', 'day', 'test/hidden/price.test.ts')
  assert.ok(!out.includes(SECRET), out)
})

test('a refused drop shows a builder no lines of a hidden test out of the notes of a reader', LIMIT, (t) => {
  const lead = startedToy(t)
  const builder = lead.place('hands', 'builder', 'price')
  const reader = lead.place('eyes', 'reader')
  reader.write('.gut/own/notes.md', `the hidden test asks: ${SECRET}\n`)
  const { ok, out } = builder.gut('drop', reader.root)
  assert.equal(ok, false, out)
  assert.ok(!out.includes(SECRET), out)
})

test('gut show does not end well when what it was asked for could not be written', { ...LIMIT, skip: !LINUX && '/dev/full' }, (t) => {
  const lead = startedToy(t)
  const full = openSync('/dev/full', 'w')
  const run = spawnSync(process.execPath, [bin, 'show', 'day', 'src/price.ts'], { cwd: lead.root, stdio: ['ignore', full, 'pipe'], encoding: 'utf8' })
  closeSync(full)
  assert.notEqual(run.status, 0)
})

test('a file whose promises are all skipped now does not keep the long time it took before', LIMIT, (t) => {
  const lead = startedToy(t)
  const file = 'promises/price/skipped.test.ts'
  const times = join(lead.clone.root, '.git', 'gut', 'times.json')
  const json = () => JSON.parse(readFileSync(times, 'utf8'))
  lead.write(file, "import { it } from 'vitest'\nit.skip('not on this system', () => {})\n")
  // One that runs beside it, or nothing ran at all.
  lead.write('promises/price/runs.test.ts', "import { expect, it } from 'vitest'\nit('is one', () => { expect(1).toBe(1) })\n")
  writeFileSync(times, JSON.stringify({ ...json(), [file]: { ms: 200_000 } }))
  lead.fine('try')
  assert.notEqual(json()[file]?.ms, 200_000)
  assert.doesNotMatch(lead.fine('try', '--again'), /background/)
})

test('the lead is not told that lines are hidden from their role', LIMIT, (t) => {
  const lead = startedToy(t)
  const builder = lead.place('hands', 'builder', 'price')
  builder.write('test/hidden/price.test.ts', '// written over\n')
  const { ok, out } = lead.gut('drop', builder.root)
  assert.equal(ok, false, out)
  assert.doesNotMatch(out, /hidden from your role/)
})
