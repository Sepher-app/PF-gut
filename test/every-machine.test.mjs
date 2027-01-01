// Group 2 of package 158: every machine on one record. What must be true stands in docs/package-158-rules.md, "Group 2".
//
// Names and words the builder takes from here:
//   gut far <file> ...       from any place: these promise files, asked on the other system (`far` in the settings) as this
//                            folder is now, open edits too. 0 only when all are green there. Without a name: what is owed
//   green there before       in the line "ok  <name of the system> ..." of a landing, for what it did not ask again
//   AIR_EACH=1               is set for every call of `far.run`, as gut night does. The answer is read as the night reads it:
//                            {"file": "...", "passed": 1, "failed": [{"name": "...", "error": "..."}]} for each file.
//                            Ended 0 and not one such line: a program that does not know how, and the whole call is green,
//                            as today (test/red.test.mjs). Lines for some files only: the others have no answer
//   gut pause "<why>"        from any folder, in a project or not. Who waits says:
//                            waiting: ... paused since <hh:mm> for <why> ... gut go
//   gut go                   ends the pause; with none it says "nothing is paused" and ends 0
//   gut night                after its own line, when old tests were to be asked, one of
//                            old tests: green, <n> files
//                            old tests: RED, <n> of <m> files      then a line for each: its file, its red, "broken by <version>"
//                            old tests: not finished, <n> of <m> files not asked: <why>
//                            Ends 1 for the second and the third. The night's own line and record do not change for them
//   gut --version            everybody runs <version>
//                            <n> commits are not given out:       then a line for each: short version and first line of its words
//                            or: nothing is missing in it
//   bin/give.mjs --away      as `npm run give` calls it from now on: gut's own tests on the MacBook, through
//                            sepher-tools/ci-runner/air.mjs. node bin/give.mjs without it stays as it is
// The stand-in for the MacBook in bin/give.mjs is AIR_SSH, as for air.mjs itself.
//
// gut night is on the branch build-370-build. Where that is not joined in, its two tests are red because nobody knows the
// setting nightOn; with it they are red because no old test is asked. All were seen red on 1 January 2027, on the MacBook.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { bin, makeToy } from './toy.mjs'

for (const name of ['GUT_HELD', 'GUT_NOW', 'GUT_NIGHT_AIR', 'GUT_NIGHT_WAIT', 'AIR_EACH', 'AIR_SSH']) delete process.env[name]
const own = dirname(import.meta.dirname)
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
async function until(what, isThere) {
  for (const end = Date.now() + 90e3; !(await isThere()); await rest(50)) assert.ok(Date.now() < end, `never came: ${what}`)
}
const linesOf = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : [])

const PRICE = 'promises/price/price.test.ts'
const TAX = 'promises/tax/tax.test.ts'
const FOUR = ['a', 'b', 'c', 'd'].map((name) => `promises/price/${name}.test.ts`)
const promise = (name) => `import { expect, it } from 'vitest'\nimport { price } from '../../src/price'\nit('ten hours are 20, ${name}', () => { expect(price(10)).toBe(20) })\n`

/**
 * The other system. how.json: off; red { file: name }; outside: an error that belongs to no file; silent [files]: green,
 * and no line for those; breaks <file>: the line is cut once that file was told.
 */
const MOON = `import { appendFileSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const at = (name) => join(dirname(fileURLToPath(import.meta.url)), name)
const how = JSON.parse(readFileSync(at('how.json'), 'utf8'))
const files = process.argv.slice(2)
appendFileSync(at('log'), JSON.stringify(files) + '\\n')
if (how.off) { console.log('the Moon is off'); process.exit(75) }
for (const file of files) {
  const red = how.red?.[file]
  if (!how.silent?.includes(file)) console.log(JSON.stringify({ file, passed: red ? 0 : 1, failed: red ? [{ name: red, error: 'expected 1 to be 2' }] : [] }))
  if (how.breaks === file) { console.log('the line was cut'); process.exit(255) }
}
if (how.outside) console.log('Vitest caught 1 unhandled error during the test run.\\nError: nobody caught this')
const isRed = how.outside || files.some((file) => how.red?.[file])
console.log(isRed ? 'MOON RED' : 'MOON green')
process.exit(isRed ? 1 : 0)
`

/** A project begun green, whose part price is asked on the Moon too. asked(work): the calls that came meanwhile. */
function toy(t, { far = {}, files = {}, ...settings } = {}) {
  const clone = makeToy(t)
  const at = (name) => join(clone.base, name)
  writeFileSync(at('moon.mjs'), MOON)
  const how = (one = {}) => writeFileSync(at('how.json'), JSON.stringify(one))
  how()
  const first = JSON.parse(readFileSync(at('gut.json'), 'utf8'))
  const moon = { name: 'Moon', run: [at('moon.mjs')], parts: ['price'], red: 'MOON RED', ...far }
  const write = (more = {}) => writeFileSync(at('gut.json'), JSON.stringify({ ...first, ...settings, far: { ...moon, ...more } }))
  write()
  for (const [file, text] of Object.entries(files)) clone.write(file, text)
  if (Object.keys(files).length > 0) {
    clone.git('add', '-A')
    clone.git('commit', '-qm', 'more files')
  }
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  const calls = () => linesOf(at('log')).map((line) => JSON.parse(line))
  const asked = (work) => {
    const before = calls().length
    const result = work()
    return { result, calls: calls().slice(before), files: calls().slice(before).flat().sort() }
  }
  const setFar = (more) => {
    write(more)
    clone.lead.fine('settings', at('gut.json'))
  }
  return { clone, lead: clone.lead, at, how, asked, setFar, store: (name) => join(clone.root, '.git', 'gut', name) }
}

/** The same, and the Moon was off when four promise files landed. */
function owing(t, far) {
  const one = toy(t, { far })
  one.how({ off: true })
  for (const file of FOUR) one.lead.write(file, promise(file))
  one.lead.fine('land', 'four more')
  one.how()
  return { ...one, owed: () => Number(/(\d+) promise files were never asked on Moon/.exec(one.lead.gut('status').out)?.[1] ?? 0) }
}

// ---- BUILD-375: the MacBook's answers on record

test('what one whole call answered is paid back and stays so, and a call that was cut short pays nothing of what it had said', (t) => {
  const { lead, how, asked, owed } = owing(t, { most: 2 })
  assert.equal(owed(), 4)
  how({ breaks: FOUR[2] })
  const cut = asked(() => lead.gut('far'))
  assert.equal(cut.result.ok, false)
  assert.match(cut.result.out, /the line was cut/)
  assert.ok(cut.calls.length > 1 && cut.calls.at(-1).includes(FOUR[2]), 'it ends at the call that was cut')
  const paid = cut.calls.slice(0, -1).flat()
  assert.equal(owed(), 4 - paid.length)
  how()
  const next = asked(() => lead.fine('far'))
  assert.deepEqual(next.files, FOUR.filter((file) => !paid.includes(file)), 'only the rest is asked, and the told half of the cut call again')
  assert.match(lead.fine('far'), /nothing is owed/)
})

test('a red there keeps only its own file owed, and an error that names no file keeps the whole call owed', (t) => {
  const { lead, how, asked, owed } = owing(t)
  how({ outside: true })
  const loose = lead.gut('far')
  assert.equal(loose.ok, false)
  assert.match(loose.out, /nobody caught this/)
  assert.equal(owed(), 4)
  how({ red: { [FOUR[1]]: 'ten hours are 20' } })
  const red = lead.gut('far')
  assert.equal(red.ok, false)
  assert.ok(red.out.includes(FOUR[1]), red.out)
  assert.equal(owed(), 1)
  how()
  assert.deepEqual(asked(() => lead.fine('far')).files, [FOUR[1]])
})

test('no call to the other system holds more than three minutes of known work, unless one file alone is longer', (t) => {
  const { lead, asked, store } = owing(t)
  const known = JSON.parse(readFileSync(store('times.json'), 'utf8'))
  const ms = Object.fromEntries(FOUR.map((file, n) => [file, [100e3, 90e3, 400e3, 20e3][n]]))
  writeFileSync(store('times.json'), JSON.stringify({ ...known, ...Object.fromEntries(FOUR.map((file) => [file, { ...known[file], ms: ms[file] }])) }))
  const { calls, files } = asked(() => lead.fine('far'))
  assert.deepEqual(files, FOUR, 'each once')
  for (const call of calls) assert.ok(call.length === 1 || call.reduce((sum, file) => sum + ms[file], 0) <= 180e3, JSON.stringify(calls))
  assert.match(lead.fine('far'), /nothing is owed/)
})

test('what gut far found green there for exactly these files is not asked there again by their landing', (t) => {
  const { clone, lead, asked } = toy(t)
  lead.write('src/rate.ts', 'export const RATE = 1 + 1\n')
  lead.write(FOUR[0], promise('one more'))
  const far = asked(() => lead.fine('far', PRICE))
  assert.deepEqual(far.files, [PRICE], 'with its open edits, and nothing but what was named')
  const landing = asked(() => lead.fine('land', 'the same rate'))
  assert.deepEqual(landing.files, [FOUR[0]])
  assert.match(landing.result, /ok {2}Moon.*green there before/)
  assert.doesNotMatch(landing.result + clone.git('log', '-1', '--format=%B', 'day'), /never asked|Not asked/)
})

test('a green of the other system counts for no other content, no other system, no later red, no half answer and not for this computer', (t) => {
  const { lead, how, asked, setFar } = toy(t)
  let n = 3
  const edit = () => lead.write('src/rate.ts', `export const RATE = ${++n} - ${n - 2}\n`)
  const ask = (files, isOk = true) => {
    const { result, files: were } = asked(() => lead.gut('far', ...files))
    assert.deepEqual(were, [...files].sort(), result.out)
    assert.equal(result.ok, isOk, result.out)
  }
  const cases = {
    'other content': () => (ask([PRICE]), edit()),
    'a red since then': () => {
      ask([PRICE])
      how({ red: { [PRICE]: 'dust' } })
      ask([PRICE], false)
    },
    'a file that nothing was said of': () => (how({ silent: [PRICE] }), ask([PRICE, TAX], false)),
    'a call that was cut short after it had said green': () => (how({ breaks: PRICE }), ask([PRICE], false)),
    'another system': () => {
      setFar({ name: 'macOS' })
      ask([PRICE])
      setFar()
    },
  }
  for (const [name, before] of Object.entries(cases)) {
    edit()
    before()
    how()
    const landing = asked(() => lead.fine('land', name))
    assert.deepEqual(landing.files, [PRICE], `${name}: asked again`)
  }
  lead.write('src/rate.ts', 'export const RATE = 3\n')
  ask([PRICE])
  const here = lead.gut('try')
  assert.equal(here.ok, false, 'green there and red here')
  assert.match(here.out, /a price is two for each hour/)
})

// ---- BUILD-374: a pause

test('after gut pause what runs comes to its end, the next run waits and says why, and gut go lets it begin', async (t) => {
  const clone = makeToy(t)
  const at = (name) => join(clone.base, name)
  const gate = (name) => `import { appendFileSync, existsSync } from 'node:fs'
import { it } from 'vitest'
it('${name} goes through', async () => {
  appendFileSync(${JSON.stringify(at('marks'))}, '${name}\\n')
  while (!existsSync(${JSON.stringify(at(`${name}-may-end`))})) await new Promise((done) => setTimeout(done, 25))
}, 120_000)
`
  // The start of the day asks everything once.
  for (const name of ['first', 'second']) {
    clone.write(`promises/price/${name}.test.ts`, gate(name))
    writeFileSync(at(`${name}-may-end`), '')
  }
  clone.git('add', '-A')
  clone.git('commit', '-qm', 'two gates')
  assert.ok(clone.begin().ok)
  const { lead } = clone
  rmSync(at('first-may-end'))
  rmSync(at('marks'))
  const marks = () => linesOf(at('marks'))

  const first = lead.later('quick', 'first.test')
  await until('the first run', () => marks().includes('first'))
  lead.fine('pause', 'a film is rendered')
  let said = ''
  const second = lead.heard((text) => (said = text), 'quick', 'second.test')
  await until('why it waits', () => /waiting: .*paused since \d\d:\d\d for a film is rendered.*gut go/.test(said))
  writeFileSync(at('first-may-end'), '')
  const ended = await first
  assert.ok(ended.ok, ended.out)
  assert.deepEqual(marks(), ['first'], 'there is a place for two, and the second has not begun')
  lead.fine('go')
  const after = await second
  assert.ok(after.ok, after.out)
  assert.deepEqual(marks(), ['first', 'second'])
})

test('a pause needs a reason and one person ends it; who holds the computer goes on, and a lock asked for meanwhile waits', async (t) => {
  const base = mkdtempSync(join(tmpdir(), 'gut-toy-'))
  const children = []
  t.after(async () => {
    for (const child of children) child.kill()
    await rest(300)
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })
  const env = { ...process.env, GUT_SLOTS: join(base, 'slots'), GUT_MOST: '0', GUT_OWN: '1' }
  mkdirSync(env.GUT_SLOTS)
  // From a folder that belongs to no project.
  const gut = (...args) => {
    const run = spawnSync(process.execPath, [bin, ...args], { cwd: base, env, encoding: 'utf8' })
    return { ok: run.status === 0, out: run.stdout + run.stderr }
  }
  const start = (name, code, more = {}) => {
    const log = join(base, name)
    const lib = (file) => JSON.stringify(pathToFileURL(join(own, 'lib', file)).href)
    const head = `import { appendFileSync } from 'node:fs'\nimport { hold } from ${lib('hold.mjs')}\nimport { withSlot } from ${lib('slots.mjs')}\nconst log = (words) => appendFileSync(${JSON.stringify(log)}, words + '\\n')\n`
    children.push(spawn(process.execPath, ['--input-type=module', '-e', head + code], { env: { ...env, ...more }, stdio: ['ignore', 'inherit', 'inherit'] }))
    return () => linesOf(log)
  }
  const idle = gut('go')
  assert.ok(idle.ok, idle.out)
  assert.match(idle.out, /nothing is paused/)
  const bare = gut('pause')
  assert.equal(bare.ok, false)
  assert.match(bare.out, /gut pause "<why>"/)

  const holder = start('holder', "const { token } = await hold('a Check', { say: log })\nlog(token)\nsetInterval(() => {}, 1000)")
  await until('the lock', () => holder().length > 0)
  const paused = gut('pause', 'a film is rendered')
  assert.ok(paused.ok, paused.out)
  const again = gut('pause', 'something else')
  assert.equal(again.ok, false)
  assert.match(again.out, /a film is rendered/, 'the second is told of the first, and does not take its place')
  const forHolder = start('run', "await withSlot(2, async () => log('ran'), { say: log })\nprocess.exit()", { GUT_HELD: holder().at(-1) })
  await until('the run of the holder', () => forHolder().includes('ran'))

  children[0].kill()
  const later = start('later', "await hold('a second Check', { say: log })\nlog('held')\nsetInterval(() => {}, 1000)")
  await until('a word of the second lock', () => later().some((line) => line === 'held' || /a film is rendered/.test(line)))
  assert.ok(!later().includes('held'), later().join('\n'))
  assert.ok(gut('go').ok)
  await until('the second lock', () => later().includes('held'))
})

// ---- BUILD-371: old tests behind landings

const OLD = 'test/hidden/price.test.ts'
const night = (t) => toy(t, {
  nightOn: 'away',
  far: { parts: [] },
  files: { 'test/hidden/name.test.ts': "import { expect, it } from 'vitest'\nimport { name } from '../../src/name'\nit('is called toy', () => { expect(name()).toBe('toy') })\n" },
})

test('the night also asks the old tests that the landings since the last one touch, and tells a red one once with what broke it', (t) => {
  const { clone, lead, how, asked } = night(t)
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  lead.fine('land', 'the same price')
  const broke = clone.git('rev-parse', 'day')
  how({ red: { [OLD]: 'a hundred hours are 200' } })
  const first = asked(() => lead.gut('night'))
  assert.match(first.result.out, /^night \w+: green, 2 files/m, 'the promises have an answer of their own')
  assert.deepEqual(first.files, [PRICE, TAX, OLD].sort(), 'not the old test that nothing touched')
  const told = /^old tests: RED, 1 of 1 files[^]*/m.exec(first.result.out)?.[0] ?? ''
  assert.ok(told.includes(OLD) && told.includes('a hundred hours are 200'), first.result.out)
  assert.equal(clone.git('rev-parse', /broken by (\w+)/.exec(told)[1]), broke)
  assert.equal(first.result.ok, false)
  const second = asked(() => lead.fine('night'))
  assert.deepEqual(second.files, [PRICE, TAX])
  assert.doesNotMatch(second.result, /old tests/)
})

test('old tests that got no answer are told as not asked, and the next night asks them', (t) => {
  const { lead, how, asked } = night(t)
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  lead.fine('land', 'the same price')
  how({ breaks: OLD })
  const cut = lead.gut('night')
  assert.match(cut.out, /^night \w+: green, 2 files/m)
  assert.match(cut.out, /^old tests: not finished, 1 of 1 files not asked: .*the line was cut/m)
  assert.equal(cut.ok, false)
  how()
  const next = asked(() => lead.fine('night'))
  assert.ok(next.files.includes(OLD))
  assert.match(next.result, /^old tests: green, 1 files/m)
})

// ---- giving gut out

const EMPTY = "import test from 'node:test'\ntest('one', () => {})\n"
/** A clone of gut with other tests. tests: { name: text }. */
function gutClone(t, tests) {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
  const root = join(base, 'gut')
  const links = join(root, 'node_modules')
  t.after(() => {
    rmSync(links, { force: true })
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })
  for (const name of ['bin', 'lib', 'briefs', 'sepher-tools', 'package.json', 'pnpm-lock.yaml', '.node-version']) cpSync(join(own, name), join(root, name), { recursive: true })
  symlinkSync(realpathSync(join(own, 'node_modules')), links, 'junction')
  const write = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
  write('.gitignore', 'node_modules\n.given/\n')
  for (const [name, text] of Object.entries(tests)) write(`test/${name}`, text)
  const git = (...args) => {
    const run = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    return run.stdout.trim()
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'toy')
  git('config', 'user.email', 'toy@example.test')
  const commit = (words) => {
    git('add', '-A')
    git('commit', '-qm', words)
    return git('rev-parse', '--short=10', 'HEAD')
  }
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:GUT_|GIT_|AIR_|NODE_TEST_CONTEXT|NODE_OPTIONS)/.test(name)))
  Object.assign(env, { GUT_SLOTS: join(base, 'slots'), LANDING_GH: JSON.stringify([process.execPath, '-e', 'process.exit(1)']), AIR_SSH: JSON.stringify([process.execPath, join(base, 'macbook.mjs')]) })
  const node = (...args) => {
    const run = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', env })
    return { ok: run.status === 0, out: run.stdout + run.stderr }
  }
  const given = () => (existsSync(join(root, '.given', 'now')) ? readFileSync(join(root, '.given', 'now'), 'utf8').trim() : '')
  return { base, root, write, git, commit, node, given }
}

/** In place of the MacBook: unpacks what was sent beside itself, and answers the call that holds z.test.mjs as `last` says. */
const MACBOOK = `import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const at = (name) => join(dirname(fileURLToPath(import.meta.url)), name)
const [what, ...files] = process.argv.at(-1).split(' ')
const pieces = []
for await (const piece of process.stdin) pieces.push(piece)
let n = 0
while (existsSync(at('sent-' + n))) n++
mkdirSync(at('sent-' + n))
spawnSync('tar', ['-xzf', '-'], { cwd: at('sent-' + n), input: Buffer.concat(pieces) })
appendFileSync(at('calls'), JSON.stringify({ what, files }) + '\\n')
const last = JSON.parse(readFileSync(at('last.json'), 'utf8'))
const [code, words] = files.includes('test/z.test.mjs') && last ? last : [0, 'MacBook: green, ' + files.length + ' files']
console.log(words)
process.exit(code)
`

test('npm run give asks every test of exactly the last commit on the MacBook, starts none here, and gives out only when every call was wholly green', (t) => {
  const names = [...Array.from({ length: 24 }, (_, n) => `t${n + 10}.test.mjs`), 'z.test.mjs']
  const { base, root, write, commit, node, given } = gutClone(t, Object.fromEntries(names.map((name) => [name, EMPTY])))
  // A mark by its full path, as the tests run from a copy.
  write('test/z.test.mjs', `import { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(join(base, 'ran'))}, 'ran')\n${EMPTY}`)
  const version = commit('the first')
  const landed = readFileSync(join(root, 'lib', 'commands.mjs'), 'utf8')
  write('lib/commands.mjs', `${landed}// an open edit\n`)
  write('test/open.test.mjs', EMPTY)
  writeFileSync(join(base, 'macbook.mjs'), MACBOOK)
  const script = JSON.parse(readFileSync(join(own, 'package.json'), 'utf8')).scripts.give.split(' ')
  assert.equal(script[0], 'node')
  const give = (last = null) => {
    rmSync(join(base, 'calls'), { force: true })
    writeFileSync(join(base, 'last.json'), JSON.stringify(last))
    return { ...node(...script.slice(1)), calls: linesOf(join(base, 'calls')).map((line) => JSON.parse(line)) }
  }
  const no = {
    red: [1, 'MacBook: RED'],
    busy: [75, 'MacBook: both places stayed taken for 120 s; use the PC'],
    'the line was cut': [255, 'half a word'],
    'an end without a word': [0, ''],
    'green for fewer than were asked': [0, 'MacBook: green, 1 files'],
  }
  for (const [name, last] of Object.entries(no)) {
    const { ok, out } = give(last)
    assert.equal(ok, false, `${name}: ${out}`)
    assert.match(out, /nothing was given out/, name)
    assert.equal(given(), '', name)
  }
  const { ok, out, calls } = give()
  assert.ok(ok, out)
  assert.equal(given(), version)
  assert.match(out, /Windows was not asked/)
  assert.deepEqual(calls.flatMap(({ files }) => files).sort(), names.map((name) => `test/${name}`).sort(), 'each once, and no open one')
  assert.ok(calls.every(({ what, files }) => what === 'gut' && files.length <= 20), JSON.stringify(calls))
  for (const sent of readdirSync(base).filter((name) => name.startsWith('sent-'))) {
    assert.equal(readFileSync(join(base, sent, 'lib', 'commands.mjs'), 'utf8'), landed, 'what was sent is the commit')
    for (const name of ['package.json', 'pnpm-lock.yaml', '.node-version']) assert.ok(existsSync(join(base, sent, name)), name)
  }
  assert.ok(!existsSync(join(base, 'ran')), 'no test ran here')
  assert.ok(readFileSync(join(root, 'lib', 'commands.mjs'), 'utf8').endsWith('// an open edit\n'), 'open edits stay')
})

test('gut --version says what everybody runs and names each commit that is not in it', (t) => {
  const { write, commit, node, given } = gutClone(t, { 'one.test.mjs': EMPTY })
  const first = commit('the first')
  const gave = node('bin/give.mjs')
  assert.ok(gave.ok, gave.out)
  assert.equal(given(), first)
  const version = () => {
    const { ok, out } = node('bin/gut.mjs', '--version')
    assert.ok(ok, out)
    assert.ok(out.startsWith(`everybody runs ${first}\n`), out)
    return out
  }
  assert.match(version(), /nothing is missing in it/)
  write('docs/a.md', 'a\n')
  const second = commit('rules over all files after a landing')
  write('docs/b.md', 'b\n')
  const third = commit('the night')
  const out = version()
  assert.match(out, /2 commits are not given out/)
  for (const [commitOf, words] of [[second, 'rules over all files after a landing'], [third, 'the night']])
    assert.ok(out.split('\n').some((line) => line.includes(commitOf.slice(0, 7)) && line.includes(words)), out)
})
