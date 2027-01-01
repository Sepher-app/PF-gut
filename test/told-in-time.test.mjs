// Group 1 of package 158: told and refused in time. What must be true stands in docs/package-158-rules.md, "Group 1".
//
// Names and words the builder takes from here:
//   gut part <file or folder> <part> [--new]   the lead's; --new makes a part that is not there yet
//   SETTINGS DIFFER: <file> ... gut settings   one line of try, land and status; <file> is the one last given with
//                                              gut begin --with or gut settings, in full
//   this gut does not know "<word>"            one line of begin, settings, try, land and status for each such word
//   not tried: <files>                         one line of gut faults, with "gut wrong" in it as the way for them
//   <n> red on purpose                         in a line of gut wrongs and gut faults
//   gut wrong "<words>" --instead-of <n>       says "<n> is made again as <m>"; gut wrongs counts "<k> made again"
//   hold(why, { mac: true })                   the MacBook too; without it this computer only, and heldWords names no
//                                              MacBook. In the file `held` the field is  here: true  for this computer
//                                              only; a file without it, as an older gut writes it, means both
//   landing/hold.mjs run "<why>" --mac -- <command>   the same from the command line
//   landing/rehearse.mjs: tellCheck({ jobs, left }) -> { words, minutes }   jobs as jobsOf gives them, left as leftOut
//                         tellTook(minutes, jobs) -> words or null          jobs as GitHub gives them
// All were seen red on 1 January 2027, on the MacBook, but for the one that says it is green today.
// Links are tried on Linux only: nobody may make one on Windows without asking.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { lives } from '../lib/hold.mjs'
import { openProject } from '../lib/project.mjs'
import { bin, makeToy, startedToy } from './toy.mjs'

const top = join(import.meta.dirname, '..')
const url = (...path) => JSON.stringify(pathToFileURL(join(top, ...path)).href)
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
const until = async (is, what) => {
  for (let n = 0; n < 600; n++) {
    if (is()) return
    await rest(50)
  }
  assert.fail(`never: ${what}`)
}
const settingsOf = (toy) => join(toy.base, 'gut.json')
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const set = (toy, more) => writeFileSync(settingsOf(toy), JSON.stringify({ ...read(settingsOf(toy)), ...more }, null, 2))
/** What every folder of the day works by. */
const live = (lead) => read(join(lead.clone.root, '.git', 'gut', 'gut.json'))

// ---- BUILD-373: a new file is told once

test('the lead gives a new file or folder its part with one command, in the settings at work and in the file they came from', (t) => {
  const clone = makeToy(t)
  set(clone, { partless: [] })
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  const lead = Object.assign(clone.lead, { clone })
  lead.write('src/new.ts', 'export const one = 1\n')
  assert.match(lead.gut('try').out, /in no part[^]*gut part src\/new\.ts/, 'the red names the command')
  const before = read(settingsOf(lead))

  const builder = lead.place('builder', 'builder', 'price')
  assert.equal(builder.gut('part', 'src/new.ts', 'price').ok, false, 'only the lead')
  const slip = lead.gut('part', 'src/new.ts', 'prise')
  assert.equal(slip.ok, false)
  assert.match(slip.out, /price/, 'a part that is not there is a slip until --new is said, and the parts are named')
  assert.deepEqual([read(settingsOf(lead)), live(lead)], [before, before], 'nothing was written by either')

  lead.fine('part', 'src/new.ts', 'price')
  lead.fine('part', 'src/shop', 'shop', '--new')
  const parts = { ...before.parts, price: { ...before.parts.price, code: [...before.parts.price.code, 'src/new.ts'] } }
  for (const now of [read(settingsOf(lead)), live(lead)]) {
    const { shop, ...others } = now.parts
    assert.deepEqual(shop.code, ['src/shop'])
    assert.deepEqual({ ...now, parts: others }, { ...before, parts }, 'and nothing else changed')
  }
  lead.write('src/shop/open.ts', 'export const open = true\n')
  assert.doesNotMatch(lead.gut('try').out, /in no part/)
})

test('settings that were changed in their file and never given out are told at every try, landing and status until they are', (t) => {
  const lead = startedToy(t)
  const said = () => ['try', 'status', 'land'].map((word) => lead.gut(word, ...(word === 'land' ? ['why'] : [])).out.split('\n').filter((line) => line.includes('SETTINGS DIFFER')))
  assert.deepEqual(said(), [[], [], []])
  set(lead, { slots: 1 })
  for (const lines of said()) {
    assert.equal(lines.length, 1)
    assert.ok(lines[0].includes(settingsOf(lead)) && lines[0].includes('gut settings'), lines[0])
  }
  lead.fine('settings', settingsOf(lead))
  assert.deepEqual(said(), [[], [], []])
  rmSync(settingsOf(lead))
  assert.deepEqual(said(), [[], [], []], 'a file that is gone says nothing and stops nothing')
  assert.ok(lead.gut('status').ok)
})

test('a word of the settings that this gut does not know is named each time and takes no other setting down', (t) => {
  const clone = makeToy(t)
  set(clone, { partless: [], later: { much: 'more' } })
  const named = /this gut does not know "later"/
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  assert.match(begun.out, named)
  const lead = Object.assign(clone.lead, { clone })
  assert.match(lead.fine('settings', settingsOf(lead)), named)
  assert.match(lead.fine('status'), named)
  lead.write('src/new.ts', 'export const one = 1\n')
  const tried = lead.gut('try')
  assert.match(tried.out, named)
  assert.match(tried.out, /in no part/, 'the settings beside it hold')
  assert.match(lead.gut('land', 'why').out, named)
  lead.fine('part', 'src/new.ts', 'price')
  assert.deepEqual([read(settingsOf(lead)).later, live(lead).later], [{ much: 'more' }, { much: 'more' }], 'and nobody throws it away')
  // What it does know is looked at as before: a rule for deleting that could mean too much is still refused.
  const was = live(lead)
  set(lead, { leaves: [{ name: 'a', hours: 1 }] })
  assert.equal(lead.gut('settings', settingsOf(lead)).ok, false)
  assert.deepEqual(live(lead), was)
})

test('a new prompt file of the engine has its part without anybody adding its name', () => {
  const paths = ['packages/engine/prompts/ask/never-seen-before.md', 'packages/engine/prompts/a-new-folder/one.md']
  const project = openProject('/x', read(join(top, 'projects', 'engine.json')), Object.fromEntries(paths.map((path) => [path, '1'])))
  assert.deepEqual(project.homeless(paths), [])
  assert.deepEqual(project.partsWith(paths), ['prompts'])
})

// ---- BUILD-376: the next whole Check is told

const rehearsal = () => import('../sepher-tools/landing/rehearse.mjs')

test('before a whole Check one line says how many test files run on each system, in about how many minutes, and how many are known green', async () => {
  const { tellCheck } = await rehearsal()
  assert.equal(typeof tellCheck, 'function')
  const shard = (name, seconds, ...files) => ({ name: `test ${name}`, kind: 'shard', shard: { shard: name, count: files.length, seconds, files: { engine: files } } })
  const jobs = {
    linux: [{ name: 'static', kind: 'static' }, shard('shuffled-1', 60, 'a'), shard(1, 600, 'a', 'b'), shard(2, 300, 'c')],
    windows: [shard('w1', 120, 'a'), { name: 'windows, changed tests shuffled', kind: 'shuffled' }],
  }
  // Two jobs at a time on Linux, one on Windows: ten minutes. A file that runs twice is one file.
  assert.deepEqual(tellCheck({ jobs, left: { linux: 7, windows: 4 } }), {
    words: 'a whole Check runs 3 of 10 test files on Linux and 1 of 5 on Windows, in about 10 minutes; the other 11 are known green',
    minutes: 10,
  })
  // Windows is the longest, and what nobody counted is not guessed.
  const slow = { ...jobs, windows: [shard('w1', 700, 'a'), shard('w2', 190, 'b')] }
  assert.deepEqual(tellCheck({ jobs: slow, left: null }), {
    words: 'a whole Check runs 3 test files on Linux and 2 on Windows, in about 15 minutes; how many are known green is not known',
    minutes: 15,
  })
})

test('after a whole Check one line holds the minutes it took against those that were told', async () => {
  const { tellTook } = await rehearsal()
  assert.equal(typeof tellTook, 'function')
  const job = (from, to) => ({ name: 'test 1', started_at: from && `2027-01-01T${from}:00Z`, completed_at: to && `2027-01-01T${to}:00Z` })
  assert.equal(tellTook(10, [job('10:05', '10:12'), job('10:01', '10:09'), job('10:02', null), job(null, null)]), 'the whole Check took 11 minutes; about 10 were told')
  assert.equal(tellTook(10, [job(null, null)]), null)
  assert.equal(tellTook(10, []), null)
})

// ---- BUILD-379: planted faults tell the truth

test('a file in which a planted fault could never be noticed is named as not tried, and a part with nothing planted is not done', (t) => {
  const clone = makeToy(t)
  clone.write('src/say.mjs', "console.log(1 > 0 ? 'hello' : 'bye')\n")
  clone.write('src/told.ts', "export const told = (n: number) => (n > 3 ? 'much' : 'little')\n")
  clone.write('promises/say/say.test.ts', `import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'
it('says hello', () => { expect(execFileSync(process.execPath, ['src/say.mjs'], { encoding: 'utf8' })).toContain('hello') })
`)
  clone.git('add', '-A')
  clone.git('commit', '-qm', 'programs')
  const { parts } = read(settingsOf(clone))
  parts.say = { code: ['src/say.mjs', 'src/told.ts'], promises: 'say' }
  parts.price.code.push('src/say.mjs')
  set(clone, { parts, fromDisk: ['src/say.mjs', 'src/told.ts'] })
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  const { out } = clone.lead.gut('faults', 'say')
  const line = out.split('\n').find((one) => one.includes('not tried: ')) ?? ''
  assert.ok(['src/say.mjs', 'src/told.ts', 'gut wrong'].every((word) => line.includes(word)), out)
  assert.doesNotMatch(out, /told\.ts:\d/, 'and no fault in them is told as not noticed')
  assert.match(clone.lead.gut('status', 'say').out, /\[[^x]\] planted faults/)
  assert.match(clone.lead.gut('faults', 'price', '--some', '1').out, /not tried: [^\n]*src\/say\.mjs/, 'beside files that are tried too')
})

test('a part with a promise that is red on purpose can be attacked, and that promise notices nothing', (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/most.test.ts', `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('never over a hundred', () => { expect(price(90)).toBe(100) })
it('seventy hours are 140', () => { expect(price(70)).toBe(140) })
`)
  writer.fine('land', 'a most', '--until-built', 'the most is new')
  const attacker = lead.place('attack', 'attacker', 'price')
  for (const [hours, costs] of [[70, 0], [80, 0], [90, 100]]) {
    attacker.change('src/price.ts', 'return sum\n', `return hours === ${hours} ? ${costs} : sum\n`)
    attacker.fine('wrong', `${hours} hours cost ${costs}`)
  }
  const { out } = attacker.gut('wrongs')
  // The first is seen by the promise beside the red one, in the same file. The last even turns the red one green.
  assert.match(out, /3 wrong versions: 1 noticed, 2 got through[^]*80 hours cost 0[^]*90 hours cost 100/)
  assert.match(out, /1 [^\n]*red on purpose/)
  const faults = attacker.gut('faults', 'price', '--some', '3').out
  assert.match(faults, /^3 faults planted/m)
  assert.match(faults, /1 [^\n]*red on purpose/)
})

test('planted faults that were stopped keep what was answered, and --missed goes on from there', { timeout: 120_000 }, async (t) => {
  const lead = startedToy(t)
  const diary = join(lead.base, 'diary')
  writeFileSync(diary, '')
  lead.change('src/price.ts', '  const sum', `${[11, 12, 13, 14, 15, 16].map((h) => `  if (hours === ${h}) return ${h * 2}\n`).join('')}  const sum`)
  lead.change('promises/price/price.test.ts', "it('a price", `import { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(diary)}, 'x')\nit('a price`)
  const start = (...more) => {
    const child = spawn(process.execPath, [bin, 'faults', 'price', ...more], { cwd: lead.root, env: { ...process.env, GUT_OWN: '1', GUT_MOST: '0', GUT_SLOTS: join(lead.base, 'slots') } })
    const run = { child, out: '', over: new Promise((done) => child.once('close', done)) }
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (run.out += data))
    t.after(() => child.kill())
    return run
  }
  // Two at a time, each asked three times at most: after twenty runs several have their answer.
  const first = start()
  await until(() => readFileSync(diary, 'utf8').length >= 20 || first.child.exitCode !== null, 'twenty runs')
  assert.equal(first.child.exitCode, null, `it ended before it could be stopped:\n${first.out}`)
  first.child.kill()
  await first.over
  const second = start('--missed')
  const words = /(\d+) of the (\d+) faults that can be planted/
  await until(() => words.test(second.out) || second.child.exitCode !== null, 'how many are left')
  second.child.kill()
  await second.over
  const [, left, all] = (words.exec(second.out) ?? []).map(Number)
  assert.ok(left < all && left > 0, `${left} of ${all} left\n${second.out}`)
})

test('a wrong version that no longer fits and is made again closes under its old number, and is not called harmless', (t) => {
  const lead = startedToy(t)
  const attacker = lead.place('attack', 'attacker', 'price')
  attacker.change('src/price.ts', 'LEAST = 5', 'LEAST = 4')
  attacker.fine('wrong', 'the least is four')
  lead.change('src/price.ts', 'const LEAST = 5', 'const LEAST: number = Number(5)')
  lead.fine('land', 'the same least')
  attacker.fine('take')
  attacker.change('src/price.ts', 'Number(5)', 'Number(4)')
  const slip = attacker.gut('wrong', 'the least is four', '--instead-of', '7')
  assert.equal(slip.ok, false, 'there is no 7')
  assert.match(attacker.read('src/price.ts'), /Number\(4\)/, 'and the work is still there')
  assert.match(attacker.fine('wrong', 'the least is four', '--instead-of', '1'), /1 is made again as 2/)
  const { ok, out } = attacker.gut('wrongs')
  assert.ok(ok, out)
  assert.match(out, /2 wrong versions: 1 noticed, 0 got through, 0 no longer fit[^\n]*1 made again/)
  assert.match(out, /0 harmless/)
})

// ---- BUILD-372: work handed over safely

// Changed on the lead's word, 1 January 2027: it refuses and answers nothing, but need not name gut diff. Newer gits (2.56)
// no longer print the words of a .git file.
test('git in the folder of a helper inside another clone refuses and answers nothing; who sees everything has it as before', (t) => {
  const lead = startedToy(t)
  const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' })
  for (const role of ['promises', 'attacker', 'builder']) {
    // Inside another clone it is silent today: git goes up to that one and finds nothing changed.
    const root = join(lead.clone.root, 'helpers', role)
    lead.fine('place', root, role, 'price')
    writeFileSync(join(root, 'src', 'more.ts'), 'export const more = 1\n')
    for (const words of [['diff'], ['status', '--short'], ['diff', '--name-only', 'HEAD']]) {
      const { status, stdout, stderr } = git(root, ...words)
      assert.ok(status > 0 && stdout === '' && stderr !== '', `${role}: git ${words.join(' ')} ended ${status}: ${stdout}${stderr}`)
    }
    const own = spawnSync(process.execPath, [bin, 'diff'], { cwd: root, encoding: 'utf8', env: { ...process.env, GUT_OWN: '1' } }).stdout
    assert.match(own, /^A {2}src\/more\.ts\n1 files changed/)
  }
  const reader = lead.place('reader', 'reader', 'price')
  for (const { root } of [lead, reader]) assert.equal(git(root, 'status', '--short').status, 0)
})

/** What stands in for the MacBook: it takes what is sent and says how much that was. */
const MAC = JSON.stringify([process.execPath, '-e', "let n=0;process.stdin.on('data',(d)=>n+=d.length).on('end',()=>console.log('got '+n))"])
/** What stands in for GitHub: no Check runs. */
const QUIET = JSON.stringify([process.execPath, '-e', "console.log('{\"workflow_runs\":[]}')"])
const air = (cwd, slots, file) =>
  spawnSync(process.execPath, [join(top, 'sepher-tools', 'ci-runner', 'air.mjs'), '--no-wait', file], { cwd, encoding: 'utf8', env: { ...process.env, GUT_HELD: '', GUT_SLOTS: slots, AIR_SSH: MAC, LANDING_GH: QUIET } })

// Green today; it must stay so when git refuses there.
test('the folder of a helper can still be sent to the MacBook', (t) => {
  const lead = startedToy(t)
  const { status, stdout, stderr } = air(lead.place('builder', 'builder', 'price').root, join(lead.base, 'slots'), 'promises/price/price.test.ts')
  assert.equal(status, 0, stderr)
  assert.match(stdout, /got [1-9]\d\d/)
})

test('NOT IN THIS LANDING names work that was left behind once, and no older draft of what lands or has landed', (t) => {
  const lead = startedToy(t)
  const file = 'promises/price/price.test.ts'
  const hours = (place, n) => place.change(file, /h < \d+/.exec(place.read(file))[0], `h < ${n}`)
  const ago = (place, minutes) => utimesSync(join(place.root, file), new Date(Date.now() - minutes * 60_000), new Date(Date.now() - minutes * 60_000))
  const left = (why) => lead.fine('land', why).split('\n').filter((line) => line.includes('NOT IN THIS LANDING'))
  const [older, landed] = ['older', 'landed'].map((name) => lead.place(name, 'promises', 'price'))
  hours(older, 60)
  ago(older, 120)
  hours(landed, 70)
  ago(landed, 60)
  hours(lead, 70)
  assert.deepEqual(left('more hours'), [], 'the lead has it in a newer form')
  hours(lead, 80)
  ago(lead, 90) // so that only its own landing can say that the 70 are old
  assert.deepEqual(left('still more'), [], 'it landed as it was, and went further since')

  // Known by two names, as C:\Elsewhere and C:\Sepher are.
  symlinkSync(lead.base, join(lead.base, 'door'), 'junction')
  lead.fine('place', join(lead.base, 'door', 'fresh'), 'promises', 'price')
  const fresh = join(lead.base, 'fresh')
  writeFileSync(join(fresh, 'promises', 'price', 'more.test.ts'), "import { it } from 'vitest'\nit('more', () => {})\n")
  assert.equal(spawnSync(process.execPath, [bin, 'diff'], { cwd: fresh, env: { ...process.env, GUT_OWN: '1' } }).status, 0)
  const later = lead.place('later', 'attacker', 'price')
  hours(later, 75)
  hours(lead, 90)
  ago(lead, 30)
  const said = left('the last hours')
  assert.equal(said.length, 2, said.join('\n'))
  assert.equal(said.filter((line) => /fresh.*more\.test\.ts/.test(line)).length, 1)
  assert.equal(said.filter((line) => /later.*price\.test\.ts/.test(line)).length, 1, 'changed after the lead did is no older draft')
})

/** A day whose version holds a link, data/link.txt to words.txt. */
function linked(t) {
  const clone = makeToy(t)
  for (const name of ['one', 'two']) clone.write(`data/${name}.txt`, `${name}\n`)
  symlinkSync('words.txt', join(clone.root, 'data', 'link.txt'))
  clone.git('add', '-A')
  clone.git('commit', '-qm', 'a link')
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  return Object.assign(clone.lead, { clone, landed: () => `${clone.git('ls-tree', 'day', 'data/link.txt').slice(0, 6)} ${clone.git('cat-file', 'blob', 'day:data/link.txt')}` })
}
const linkOf = (place) => join(place.root, 'data', 'link.txt')
function turn(place, to) {
  unlinkSync(linkOf(place))
  symlinkSync(to, linkOf(place))
}
const noLinks = { skip: process.platform === 'win32' && 'a link needs a right here' }

test('two folders that turn one link to different files: the second does not land over the first, and is told', noLinks, (t) => {
  const lead = linked(t)
  const [first, second, same] = ['first', 'second', 'same'].map((name) => lead.place(name, 'lead'))
  turn(first, 'one.txt')
  turn(second, 'two.txt')
  turn(same, 'one.txt')
  first.fine('land', 'to one')
  for (const words of [['land', 'to two'], ['take'], ['take', '--marked'], ['land', 'to two']]) {
    const { ok, out } = second.gut(...words)
    assert.equal(ok, false, `gut ${words.join(' ')}:\n${out}`)
    assert.match(out, /data\/link\.txt/)
    assert.deepEqual([lead.landed(), readlinkSync(linkOf(second))], ['120000 one.txt', 'two.txt'])
  }
  // Both the same: nothing to put together.
  same.write('data/words.txt', 'hello again\n')
  assert.match(same.fine('land', 'to one as well'), /landed as/)
  assert.equal(lead.landed(), '120000 one.txt')
})

test('a link that somebody else landed comes into a folder as a link, and the next landing from there keeps it', noLinks, (t) => {
  const lead = linked(t)
  const [first, second] = ['first', 'second'].map((name) => lead.place(name, 'lead'))
  turn(first, 'one.txt')
  symlinkSync('two.txt', join(first.root, 'data', 'new.txt'))
  first.fine('land', 'links')
  second.write('data/words.txt', 'hello again\n')
  second.fine('land', 'something else')
  assert.equal(lead.landed(), '120000 one.txt')
  assert.match(lead.clone.git('ls-tree', 'day', 'data/new.txt'), /^120000 /)
  assert.equal(readlinkSync(linkOf(second)), 'one.txt')
  assert.equal(readlinkSync(join(second.root, 'data', 'new.txt')), 'two.txt')
  assert.deepEqual(['words', 'one', 'two'].map((name) => second.read(`data/${name}.txt`)), ['hello again\n', 'one\n', 'two\n'])
})

test('bringing a folder in which a link was turned writes through no link: the link comes as one, or is named for the hand', noLinks, (t) => {
  const lead = linked(t)
  for (const [name, mine] of [['plain', null], ['both', 'two.txt']]) {
    const helper = lead.place(name, 'builder', 'price')
    turn(helper, 'one.txt')
    if (mine) turn(lead, mine)
    const was = readlinkSync(linkOf(lead))
    const { ok, out } = lead.gut('bring', helper.root)
    assert.ok(lstatSync(linkOf(lead)).isSymbolicLink(), 'it is still a link')
    if (ok && !mine) assert.equal(readlinkSync(linkOf(lead)), 'one.txt', out)
    else {
      assert.equal(ok, false, `both turned it:\n${out}`)
      assert.match(out, /data\/link\.txt/)
      assert.equal(readlinkSync(linkOf(lead)), was)
    }
    assert.deepEqual(['words', 'one', 'two'].map((one) => lead.read(`data/${one}.txt`)), ['hello\n', 'one\n', 'two\n'], 'what the links lead to is as it was')
  }
})

/** A folder for the lock, with one run on the MacBook, and holders that stay until they are killed. */
function locks(t) {
  const slots = mkdtempSync(join(tmpdir(), 'gut-hold-'))
  const log = join(slots, 'log')
  writeFileSync(log, '')
  writeFileSync(join(slots, `away-${process.pid}`), `${process.pid}\n`)
  const children = []
  t.after(async () => {
    for (const child of children) child.kill()
    await rest(300)
    rmSync(slots, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })
  const start = (words) => {
    const child = spawn(process.execPath, words, { env: { ...process.env, GUT_HELD: '', GUT_SLOTS: slots, GUT_MOST: '0', GUT_BEAT: '100' }, stdio: ['ignore', 'pipe', 'inherit'] })
    children.push(child)
    const run = { child, out: '', over: new Promise((done) => child.once('close', done)) }
    child.stdout.on('data', (data) => (run.out += data))
    return run
  }
  const code = (text) => start(['--input-type=module', '-e', text])
  return {
    slots,
    start,
    away: join(slots, `away-${process.pid}`),
    holds: (how) => code(`import { hold } from ${url('lib', 'hold.mjs')}\nawait hold('a Check', { say: console.log, ...${JSON.stringify(how)} })\nconsole.log('HELD')\nsetInterval(() => {}, 1000)`),
    /** It ends when somebody writes the file `go`. */
    runs: () => code(`import { existsSync } from 'node:fs'\nimport { withSlot } from ${url('lib', 'slots.mjs')}\nawait withSlot(1, async () => { console.log('IN'); while (!existsSync(${JSON.stringify(join(slots, 'go'))})) await new Promise((done) => setTimeout(done, 50)) }, { say: console.log })\nprocess.exit()`),
  }
}

test('who takes the lock of this computer waits for its runs and not for those on the MacBook, which go on', async (t) => {
  const w = locks(t)
  const run = w.runs()
  await until(() => run.out.includes('IN'), 'a run here')
  const holder = w.holds({})
  await until(() => /HELD|waiting/.test(holder.out), 'the holder')
  assert.match(holder.out, /waiting for 1 runs/, 'the one here, and not the one there')
  writeFileSync(join(w.slots, 'go'), '')
  await run.over
  await until(() => holder.out.includes('HELD') || /go on|goes on/.test(holder.out), 'the lock, with a run on the MacBook')
  const other = w.runs()
  await until(() => other.out.includes('waiting'), 'another run here waits')
  assert.match(other.out, /held since \d\d:\d\d for a Check/)
  assert.doesNotMatch(other.out, /MacBook|IN/)
  const sent = air(top, w.slots, 'test/told-in-time.test.mjs')
  assert.equal(sent.status, 0, sent.stderr)
  assert.match(sent.stdout, /got [1-9]/)
})

test('who says that the MacBook is needed too waits for it and keeps it quiet, and so does a lock of an older gut', async (t) => {
  const w = locks(t)
  const holder = w.holds({ mac: true })
  await until(() => /HELD|waiting/.test(holder.out), 'the holder')
  assert.match(holder.out, /waiting for 1 runs/)
  rmSync(w.away)
  await until(() => holder.out.includes('HELD'), 'the lock')
  const quiet = () => {
    const { status, stderr } = air(top, w.slots, 'test/told-in-time.test.mjs')
    assert.equal(status, 75)
    assert.match(stderr, /MacBook [^\n]*held since/)
  }
  quiet()
  const { here, ...file } = read(join(w.slots, 'held'))
  assert.equal(here, undefined)
  holder.child.kill()
  await holder.over
  // On Windows who keeps the lock ends with its holder and leaves the file, which holds nothing any more: see heldBy.
  const given = () => !existsSync(join(w.slots, 'held')) || (process.platform === 'win32' && !lives(read(join(w.slots, 'held')).pid))
  await until(given, 'the lock given back')
  writeFileSync(join(w.slots, 'held'), JSON.stringify({ ...file, pid: process.pid }))
  quiet()
  rmSync(join(w.slots, 'held'))

  writeFileSync(w.away, `${process.pid}\n`)
  const command = (...more) => w.start([join(top, 'sepher-tools', 'landing', 'hold.mjs'), 'run', 'a try', ...more, '--', process.execPath, '-e', "console.log('RAN')"])
  const plain = command()
  await until(() => /RAN|waiting/.test(plain.out), 'the command')
  assert.doesNotMatch(plain.out, /waiting/)
  await plain.over
  const both = command('--mac')
  await until(() => /RAN|waiting/.test(both.out) || both.child.exitCode !== null, 'the command that needs both')
  assert.match(both.out, /waiting for 1 runs/)
})
