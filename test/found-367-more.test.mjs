// What the mends of BUILD-367 have to keep besides what its reader found (found-367.test.mjs).
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, lstatSync, openSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { bin, startedToy } from './toy.mjs'

process.env.GUT_NO_SWEEP = '1'
const LIMIT = { timeout: 300_000 }
const LINUX = process.platform !== 'win32'
const timesOf = (lead) => join(lead.clone.root, '.git', 'gut', 'times.json')
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const HEAD = "import { expect, it } from 'vitest'\nconst sleep = (ms) => new Promise((done) => setTimeout(done, ms))\n"
/** As if nobody had been there for five hours. */
function rest(root) {
  const then = new Date(Date.now() - 5 * 3600e3)
  const walk = (folder) => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name)
      if (lstatSync(path).isDirectory()) walk(path)
      else if (!lstatSync(path).isSymbolicLink()) utimesSync(path, then, then)
    }
  }
  walk(root)
}
const canGo = (lead, { root }) => lead.fine('places').split(/\r?\n/).find((line) => line.endsWith(`  ${root}`)).startsWith('can go')

test('gut places and --clear read every file anew before they let a folder go, and it goes when nothing was changed', LIMIT, (t) => {
  const lead = startedToy(t)
  if (LINUX) lead.clone.git('config', 'core.trustctime', 'false')
  const [copied, untouched] = ['copied', 'untouched'].map((name) => lead.place(name, 'builder', 'price'))
  for (const place of [copied, untouched]) {
    rest(place.root)
    place.fine('diff') // git now knows its files with these times
  }
  const file = join(copied.root, 'src', 'name.ts')
  const then = lstatSync(file).mtime
  copied.change('src/name.ts', "'toy'", "'top'")
  utimesSync(file, then, then)
  for (const { root } of [copied, untouched]) for (const name of ['used', join('git', 'index')]) utimesSync(join(root, '.gut', name), then, then)
  assert.deepEqual([copied, untouched].map((place) => canGo(lead, place)), [false, true])
  lead.fine('places', '--clear')
  assert.deepEqual([copied, untouched].map(({ root }) => existsSync(root)), [true, false])
  assert.match(readFileSync(file, 'utf8'), /'top'/)
})

test('a folder with a wrong version left in it is not cleared, and goes once a command there has put the right code back', LIMIT, (t) => {
  const lead = startedToy(t)
  const place = lead.place('wronged', 'builder', 'price')
  const note = join(place.root, '.gut', 'wrong-in.json')
  writeFileSync(note, JSON.stringify({ tree: lead.clone.git('rev-parse', 'day^{tree}'), files: ['src/price.ts'] }))
  rest(place.root)
  assert.equal(canGo(lead, place), false)
  lead.fine('places', '--clear')
  const { ok, out } = lead.gut('drop', place.root)
  assert.equal(ok, false, out)
  assert.match(out, /wrong version[^\n]*gut diff/)
  place.fine('diff')
  assert.equal(existsSync(note), false)
  lead.fine('drop', place.root)
})

test('a hidden file is named without its lines also to the lead, when it lies in the folder of somebody who may not see it', LIMIT, (t) => {
  const lead = startedToy(t)
  const builder = lead.place('hands', 'builder', 'price')
  builder.write('test/hidden/price.test.ts', '// a secret\n')
  builder.write('data/mine.txt', 'a line of mine\n')
  const { ok, out } = lead.gut('drop', builder.root)
  assert.equal(ok, false, out)
  assert.match(out, /test\/hidden\/price\.test\.ts/)
  assert.doesNotMatch(out, /a secret/)
  assert.match(out, /a line of mine/)
})

test('a landing whose output nobody reads any more lands all the same and ends well', { ...LIMIT, skip: !LINUX && 'a pipe tells of its end later there' }, async (t) => {
  const lead = startedToy(t)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  const before = lead.clone.git('rev-parse', 'day')
  const child = spawn(process.execPath, [bin, 'land', 'the rate'], { cwd: lead.root, env: { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', GUT_MINUTE: '200' } })
  child.stdout.once('data', () => child.stdout.destroy())
  child.stderr.destroy()
  assert.equal(await new Promise((done) => child.on('close', done)), 0)
  assert.notEqual(lead.clone.git('rev-parse', 'day'), before)
})

test('a file that could not load keeps its known time, and one that ran to its end with a red or a skipped promise gets a new one', LIMIT, (t) => {
  const lead = startedToy(t)
  const files = Object.fromEntries(['broken', 'red', 'skips', 'hook'].map((name) => [name, `promises/price/${name}.test.ts`]))
  lead.write(files.broken, `${HEAD}import '../../src/nowhere'\nit('never begins', () => {})\n`)
  lead.write(files.red, `${HEAD}it('one is two', () => { expect(1).toBe(2) })\n`)
  lead.write(files.skips, `${HEAD}it('is one', () => { expect(1).toBe(1) })\nit('not here', (test) => { test.skip() })\nit.skip('never', () => {})\n`)
  lead.write(files.hook, `${HEAD}import { beforeAll, describe } from 'vitest'\nit('is one', () => { expect(1).toBe(1) })\ndescribe('a group', () => { beforeAll(() => { throw new Error('no oven') }); it('bakes', async () => { await sleep(1000) }) })\n`)
  writeFileSync(timesOf(lead), JSON.stringify({ ...json(timesOf(lead)), ...Object.fromEntries(Object.values(files).map((file) => [file, { ms: 90_000 }])) }))
  lead.gut('try')
  const known = json(timesOf(lead))
  assert.deepEqual(Object.fromEntries(Object.entries(files).map(([name, file]) => [name, known[file].ms === 90_000])), { broken: true, red: false, skips: false, hook: true })
})

test('status of one part tells what waits there and how many wait in others', LIMIT, (t) => {
  const lead = startedToy(t)
  for (const [part, code, name] of [['tax', 'withTax(5)', 'no tax under ten'], ['price', 'price(90)', 'never over a hundred']]) {
    const place = lead.place(part, 'promises', part)
    const what = code.split('(')[0]
    place.write(`promises/${part}/none.test.ts`, `import { expect, it } from 'vitest'\nimport { ${what} } from '../../src/${part}'\nit('${name}', () => { expect(${code}).toBe(7) })\n`)
    place.fine('land', name, '--until-built', 'somebody builds it')
  }
  const out = lead.fine('status', 'price', '--waiting')
  assert.match(out, /never over a hundred/)
  assert.doesNotMatch(out, /no tax under ten/)
  assert.match(out, /\b1 of other parts/)
  assert.doesNotMatch(lead.fine('status', '--waiting'), /other parts/)
})

test('the slowest files are told when one of them took a second, and not when all were quicker', LIMIT, (t) => {
  const lead = startedToy(t)
  lead.write('promises/price/quick.test.ts', `${HEAD}it('is one', () => { expect(1).toBe(1) })\n`)
  assert.doesNotMatch(lead.fine('try'), /\bslowest\b/)
  lead.write('promises/price/slow.test.ts', `${HEAD}it('sleeps', async () => { await sleep(1200) })\n`)
  assert.match(lead.fine('try'), /\bslowest: price\/slow\.test\.ts 1\.\d s/)
})

// ---- after the second reading (found-367-again.test.mjs)

/** As a gut wrongs leaves it that was killed five minutes ago. */
function stopWrongs(lead, place) {
  place.change('src/price.ts', 'LEAST = 5', 'LEAST = 6')
  const index = { ...process.env, GIT_INDEX_FILE: join(lead.base, 'made'), GIT_DIR: join(lead.clone.root, '.git'), GIT_WORK_TREE: place.root }
  const git = (...args) => spawnSync('git', args, { cwd: place.root, env: index, encoding: 'utf8' }).stdout.trim()
  git('read-tree', 'day')
  git('add', 'src/price.ts')
  const note = join(place.root, '.gut', 'wrong-in.json')
  writeFileSync(note, JSON.stringify({ tree: git('rev-parse', 'day^{tree}'), files: ['src/price.ts'], made: git('write-tree') }))
  const then = new Date(Date.now() - 5 * 60e3)
  utimesSync(note, then, then)
}

test('in a folder of an earlier day gut diff puts the right code back, and then the folder goes', LIMIT, (t) => {
  const lead = startedToy(t)
  const place = lead.place('wronged', 'builder', 'price')
  stopWrongs(lead, place)
  lead.clone.fine('begin', 'next', join(lead.base, 'next'))
  assert.match(lead.clone.gut('drop', place.root).out, /gut diff, typed in that folder/)
  assert.match(place.fine('diff'), /the right code is back/)
  assert.match(place.read('src/price.ts'), /LEAST = 5/)
  lead.clone.fine('drop', place.root)
})

test('where somebody wrote since, their file stays, the right code is told beside it, and nothing there is written over', LIMIT, (t) => {
  const lead = startedToy(t)
  const place = lead.place('wronged', 'builder', 'price')
  const right = place.read('src/price.ts')
  stopWrongs(lead, place)
  const mine = `${place.read('src/price.ts')}export const mine = 1\n`
  place.write('src/price.ts', mine)
  place.write('src/price.ts.right', 'of somebody\n')
  const { ok, out } = place.gut('land', 'mine')
  assert.equal(ok, false, out)
  assert.match(out, /src\/price\.ts\.right2/)
  assert.deepEqual(['src/price.ts', 'src/price.ts.right', 'src/price.ts.right2'].map(place.read), [mine, 'of somebody\n', right])
  assert.match(place.fine('diff'), /M {2}src\/price\.ts/)
})

test('what is written into a wrong version while gut wrongs looks at it is not lost', LIMIT, (t) => {
  const lead = startedToy(t)
  const settings = join(lead.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...json(settings), fromDisk: ['src/name.ts'], parts: { name: { code: ['src/name.ts'], promises: 'name' } } }))
  lead.fine('settings', settings)
  lead.write('promises/name/name.test.ts', `import { appendFileSync, readFileSync } from 'node:fs'\nimport { expect, it } from 'vitest'\nit('has a name', () => {\n  const text = readFileSync('src/name.ts', 'utf8')\n  if (text.includes('top')) appendFileSync('src/name.ts', '// mine\\n')\n  expect(text).toContain('toy')\n})\n`)
  lead.fine('land', 'its name')
  const attacker = lead.place('attack', 'attacker', 'name')
  attacker.change('src/name.ts', "'toy'", "'top'")
  attacker.fine('wrong', 'another name')
  const { ok, out } = attacker.gut('wrongs')
  assert.equal(ok, false, out)
  assert.match(attacker.read('src/name.ts'), /'top'[^]*\/\/ mine/)
  assert.match(attacker.read('src/name.ts.right'), /'toy'/)
  assert.match(out, /src\/name\.ts\.right/)
})

test('gut show keeps a hidden test from every role that does not see it, however it is spelled, and gives it to the others', LIMIT, (t) => {
  const lead = startedToy(t)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  lead.fine('land', 'the rate')
  const SECRET = /a hundred hours are 200/
  for (const role of ['builder', 'promises', 'attacker']) {
    const place = lead.place(role, role, 'price')
    for (const file of ['test/hidden/price.test.ts', './test/hidden/price.test.ts', 'src/../test/hidden/price.test.ts', 'test\\hidden\\price.test.ts']) {
      const { ok, out } = place.gut('show', 'day', file)
      assert.equal(ok, false, `${role} ${file}: ${out}`)
      assert.doesNotMatch(out, SECRET)
    }
    assert.match(place.fine('show', 'day', 'src/rate.ts'), /1 \+ 1/)
  }
  for (const who of [lead, lead.clone, lead.place('eyes', 'reader')]) assert.match(who.fine('show', 'day', 'test/hidden/price.test.ts'), SECRET)
})

test('a refused drop names what lies in the folder of another, with its lines for the lead only, and shows the notes of a helper to nobody else', LIMIT, (t) => {
  const lead = startedToy(t)
  const [builder, other, noted] = ['one', 'two', 'three'].map((name) => lead.place(name, 'builder', 'price'))
  other.write('data/mine.txt', 'a line of mine\n')
  noted.write('.gut/own/found.md', 'what I found\n')
  const drop = (who, { root }) => {
    const { ok, out } = who.gut('drop', root)
    assert.equal(ok, false, out)
    return out
  }
  assert.match(drop(lead, other), /a line of mine/)
  assert.match(drop(other, other), /a line of mine/)
  assert.match(drop(builder, other), /data\/mine\.txt: [^\n]*only the lead/)
  assert.doesNotMatch(drop(builder, other), /a line of mine/)
  for (const who of [lead, builder]) {
    assert.match(drop(who, noted), /found\.md/)
    assert.doesNotMatch(drop(who, noted), /what I found/)
  }
  assert.match(drop(noted, noted), /what I found/)
})

test('a full disk ends gut slot and a refusal red, and not where it could be written', { ...LIMIT, skip: !LINUX && '/dev/full' }, (t) => {
  const lead = startedToy(t)
  lead.write('.gut/own/talks.mjs', "console.log('much')\n")
  const run = (to, ...args) => {
    const out = openSync(to, 'w')
    const { status } = spawnSync(process.execPath, [bin, ...args], { cwd: lead.root, stdio: ['ignore', out, 'pipe'], env: { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1' } })
    closeSync(out)
    return status
  }
  const all = [['slot', '--', '.gut/own/talks.mjs'], ['log'], ['diff']]
  assert.deepEqual(all.map((args) => run('/dev/full', ...args)), [1, 1, 1])
  assert.deepEqual(all.map((args) => run('/dev/null', ...args)), [0, 0, 0])
})
