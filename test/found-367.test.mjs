// Found by reading BUILD-367. Each of these is red on the code that was read.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

process.env.GUT_NO_SWEEP = '1'
const LIMIT = { timeout: 300_000 }
const timesOf = (lead) => join(lead.clone.root, '.git', 'gut', 'times.json')
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))

test('a folder stays when a file in it was changed to another text of the same length and got its old time back', LIMIT, (t) => {
  const lead = startedToy(t)
  // Git on Windows compares the day a file was made where Linux compares its ctime, so there it is as with this setting.
  if (process.platform !== 'win32') lead.clone.git('config', 'core.trustctime', 'false')
  const place = lead.place('copied', 'builder', 'price')
  const file = join(place.root, 'src', 'name.ts')
  const then = new Date(Math.floor(Date.now() / 1000) * 1000 - 3600e3)
  utimesSync(file, then, then)
  place.fine('diff') // git now knows the file with this time
  place.change('src/name.ts', "'toy'", "'top'")
  utimesSync(file, then, then)
  const { ok, out } = lead.gut('drop', place.root)
  assert.ok(existsSync(file), `LOST: ${out}`)
  assert.equal(ok, false, out)
})

test('a folder stays when the right code waits behind a wrong version that a stopped command left in it', LIMIT, (t) => {
  const lead = startedToy(t)
  const place = lead.place('wronged', 'builder', 'price')
  const was = place.read('src/price.ts')
  place.change('src/price.ts', 'LEAST = 5', 'LEAST = 2 + 3')
  const env = { ...process.env, GIT_DIR: join(lead.clone.root, '.git'), GIT_WORK_TREE: place.root, GIT_INDEX_FILE: join(lead.base, 'an-index') }
  const git = (...args) => {
    const run = spawnSync('git', args, { cwd: place.root, env, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    return run.stdout.trim()
  }
  git('read-tree', 'day')
  git('add', 'src/price.ts')
  // As noticeOnDisk leaves it when it is killed: the wrong version, here the code without the change, lies in the folder.
  writeFileSync(join(place.root, '.gut', 'wrong-in.json'), JSON.stringify({ tree: git('write-tree'), files: ['src/price.ts'] }))
  place.write('src/price.ts', was)
  const { ok, out } = lead.gut('drop', place.root)
  assert.ok(existsSync(place.root), `LOST, and with it the only note of where the right code is: ${out}`)
  assert.equal(ok, false, out)
})

test('a builder who may not look into another folder is not shown the lines of a hidden test by a refused drop', LIMIT, (t) => {
  const lead = startedToy(t)
  const builder = lead.place('hands', 'builder', 'price')
  lead.change('test/hidden/price.test.ts', 'toBe(200)', 'toBe(200) // the secret of the exam')
  const looked = builder.gut('diff', lead.root, '--full')
  assert.equal(looked.ok, false, looked.out)
  const { ok, out } = builder.gut('drop', lead.root)
  assert.equal(ok, false, out)
  assert.ok(!out.includes('the secret of the exam'), out)
})

test('a file that was cut off in the middle keeps its known time, so the next long run is still announced', LIMIT, (t) => {
  const lead = startedToy(t)
  const head = "import { expect, it } from 'vitest'\nconst sleep = (ms) => new Promise((done) => setTimeout(done, ms))\n"
  const LONG = 'promises/price/long.test.ts'
  lead.write(LONG, `${head}for (let n = 0; n < 20; n++) it('step ' + n, async () => { await sleep(500) })\n`)
  lead.write('promises/price/reds.test.ts', `${head}it('first', async () => { await sleep(2000) })\nfor (let n = 0; n < 6; n++) it('red ' + n, () => { expect(1).toBe(2) })\n`)
  writeFileSync(timesOf(lead), JSON.stringify({ ...json(timesOf(lead)), [LONG]: { ms: 200_000 } }))
  const first = lead.gut('try')
  assert.match(first.out, /background/)
  assert.match(first.out, /stopped at the fifth red|stopped there/)
  const known = json(timesOf(lead))[LONG].ms
  lead.write('promises/price/reds.test.ts', `${head}it('first', () => { expect(1).toBe(1) })\n`)
  const second = lead.gut('try')
  assert.match(second.out, /background/, `after the cut ${LONG} is known with ${known} ms:\n${second.out}`)
})

test('asked for one part in which nothing waits, gut does not say that no promise waits while one of another part does', LIMIT, (t) => {
  const lead = startedToy(t)
  const place = lead.place('waits', 'promises', 'tax')
  place.write('promises/tax/none.test.ts', "import { expect, it } from 'vitest'\nimport { withTax } from '../../src/tax'\nit('no tax under ten', () => { expect(withTax(5)).toBe(5) })\n")
  place.fine('land', 'no tax', '--until-built', 'the office answers')
  assert.match(lead.fine('status', '--waiting'), /no tax under ten/)
  assert.doesNotMatch(lead.fine('status', 'price', '--waiting'), /^no promise waits until something is built$/m)
})

test('the line of every minute does not end a program whose output nobody reads any more', LIMIT, async () => {
  const says = new URL('../lib/says.mjs', import.meta.url).href
  const code = `import { keepTalking, print } from ${JSON.stringify(says)}
keepTalking()
print('one')
setTimeout(() => (process.exitCode = 7), 3000)`
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, GUT_MINUTE: '300' } })
  let said = ''
  child.stderr.on('data', (data) => (said += data))
  child.stdout.once('data', () => child.stdout.destroy()) // as `| head -1` does
  assert.equal(await new Promise((done) => child.on('close', done)), 7, said)
})
