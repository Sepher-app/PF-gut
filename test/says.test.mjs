process.env.GUT_SLOWEST = '0' // these are older than the second from which the slowest files are told
// BUILD-367: gut says what it does, while it does it. (`gut drop`, rule 9, is asked in drop-landed.test.mjs.)
//
// Names fixed here for whoever builds it:
//   GUT_MINUTE   milliseconds that count as one minute in all that gut says of time (60,000): the minute without a line,
//                the two minutes that belong in the background, the five until the holder is named again, and the 60
//                seconds over which a file is to be split. The seconds it tells of a file are real ones.
//   GUT_IDLE     is there already (lib/slots.mjs): the share of the processors that is idle, in place of a look. Under 0.3
//                the computer is full.
//   --waiting    of `gut status`, before or behind the part.
// Words looked for: "<n> of <m> files"; "background" and "about <k> min"; "waiting"; "full" beside "computer"; "slowest",
// with every name and its seconds behind it; "split". Known times stand in times.json, { <file>: { ms } }, as today.
// "(today)" in a comment: true before anything was built; it has to stay true.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { bin, startedToy } from './toy.mjs'

const LIMIT = { timeout: 240_000 }
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
const until = async (isSo, what, ms = 60_000) => {
  for (const end = Date.now() + ms; !isSo(); await rest(50)) assert.ok(Date.now() < end, `never came: ${typeof what === 'function' ? what() : what}`)
}
const linesOf = (text) => text.split(/\r?\n/).filter((line) => line.trim() !== '')

/** The toy, with runs that can be listened to while they go on, and that never outlive their test. */
function toy(t) {
  const running = new Set()
  const gates = []
  t.after(async () => {
    for (const { go } of gates) writeFileSync(go, '')
    for (const child of running) {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'])
      else child.kill('SIGTERM')
    }
    for (let n = 0; n < 100 && running.size > 0; n++) await rest(50)
  })
  const lead = startedToy(t)
  const times = join(lead.clone.root, '.git', 'gut', 'times.json')
  return Object.assign(lead, {
    /** A run that goes on: { out(), over, ended }. */
    start(args, { env = {}, root = lead.root } = {}) {
      const child = spawn(process.execPath, [bin, ...args], { cwd: root, env: { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', GUT_NO_SWEEP: '1', ...env } })
      running.add(child)
      let text = ''
      const run = { over: false, out: () => text, lines: () => linesOf(text) }
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (text += data))
      run.ended = new Promise((done) => child.on('close', (code) => (running.delete(child), (run.over = true), done({ ok: code === 0, out: text }))))
      return run
    },
    run: (args, env, root) => lead.start(args, { env, root }).ended,
    async green(args, env, root) {
      const { ok, out } = await lead.run(args, env, root)
      assert.ok(ok, out)
      return out
    },
    async red(args, env, root) {
      const { ok, out } = await lead.run(args, env, root)
      assert.equal(ok, false, out)
      return out
    },
    set(more) {
      const file = join(lead.base, 'gut.json')
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...more }))
      lead.fine('settings', file)
    },
    /** What these files usually take; whatever else gut keeps of them stays. */
    usual(ms) {
      const known = JSON.parse(readFileSync(times, 'utf8'))
      for (const [file, one] of Object.entries(ms)) known[file] = { ...known[file], ms: one }
      writeFileSync(times, JSON.stringify(known))
    },
    /** Something that says when it has begun, and ends when it is let go. */
    gate(name) {
      const gate = { began: join(lead.base, `${name}-began`), go: join(lead.base, `${name}-go`), open: () => writeFileSync(gate.go, '') }
      gate.code = `writeFileSync(${JSON.stringify(gate.began)}, '')
for (let n = 0; n < 3600 && !existsSync(${JSON.stringify(gate.go)}); n++) await new Promise((done) => setTimeout(done, 50))`
      gate.isIn = () => existsSync(gate.began)
      gate.program = join(lead.base, `${name}.mjs`)
      writeFileSync(gate.program, `import { existsSync, writeFileSync } from 'node:fs'\n${gate.code}\n`)
      gates.push(gate)
      return gate
    },
  })
}

const HEAD = `import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { price } from '../../src/price'
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
`
const waits = (gate) => `${HEAD}it('waits at the gate', async () => {\n${gate.code}\n}, 200_000)\n`
const fine = (...names) => `${HEAD}${names.map((name) => `it('${name}', () => { expect(price(4)).toBe(8) })`).join('\n')}\n`
const sleeps = (name, ms, more = '') => `${HEAD}it('${name}', async () => { ${more}await sleep(${ms}) }, 60_000)\n`
const STARTS = "spawnSync(process.execPath, ['-e', '']); "
const P = (name) => `promises/price/${name}.test.ts`
const TAX = 'promises/tax/tax.test.ts'

// ---- 1: no minute without a line

const HIDDEN = (name) => `test/hidden/${name}.test.ts`
for (const [args, files, isAnyOf = '3'] of [
  [['try'], P],
  [['land', 'some bread'], P],
  [['quick', 'price/'], P],
  // All parts together, or the part it is at.
  [['each'], P, '[34]'],
  [['old', 'hidden/'], HIDDEN],
])
  test(`while gut ${args[0]} runs, it says again and again how many of how many files have answered`, LIMIT, async (t) => {
    const lead = toy(t)
    const gate = lead.gate('slow')
    // Two lanes: one stands at the gate, and the other answers for both quick files.
    lead.write(files('gate'), waits(gate))
    lead.write(files('quick'), fine('a quick one'))
    if (args[0] === 'try' || args[0] === 'land') lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
    const run = lead.start(args, { env: { GUT_MINUTE: '400' } })
    await until(() => gate.isIn() || run.over, () => `the gate in\n${run.out()}`)
    const said = () => run.lines().filter((line) => new RegExp(`\\b2 of ${isAnyOf} files\\b`).test(line)).length
    await until(() => said() >= 2 || run.over, () => `"2 of 3 files", twice, in\n${run.out()}`, 20_000)
    assert.equal(run.over, false, run.out())
    gate.open()
    const { ok, out } = await run.ended
    assert.ok(ok, out)
  })

test('a landing that waits for a check, for the other system or for a rule after it names that thing again and again', LIMIT, async (t) => {
  const lead = toy(t)
  const gates = Object.fromEntries(['format', 'Moon', 'whole list'].map((name) => [name, lead.gate(name.replace(' ', '-'))]))
  lead.set({
    checks: [{ name: 'format', run: [gates.format.program], files: '\\.ts$' }],
    far: { name: 'Moon', run: [gates.Moon.program], parts: ['price'] },
    after: [{ name: 'whole list', run: [gates['whole list'].program] }],
  })
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  const run = lead.start(['land', 'the rate'], { env: { GUT_MINUTE: '400' } })
  const silent = []
  for (const [name, gate] of Object.entries(gates)) {
    await until(() => gate.isIn() || run.over, () => `${name} in\n${run.out()}`)
    const said = () => run.lines().filter((line) => line.includes(name) && !/^(ok|NO|--) /.test(line)).length
    const before = said()
    await until(() => said() >= before + 2 || run.over, name, 10_000).catch(() => silent.push(name))
    gate.open()
  }
  const { ok, out } = await run.ended
  assert.ok(ok, out)
  assert.deepEqual(silent, [], `silent while it waited for these:\n${out}`)
})

test('a landing that lets another one go first, and a run while the whole computer is held, say again and again that they wait', LIMIT, async (t) => {
  const lead = toy(t)
  const baker = lead.place('baker', 'lead')
  const gate = lead.gate('format')
  lead.set({ checks: [{ name: 'format', run: [gate.program], files: '\\.ts$' }] })
  baker.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  const first = lead.start(['land', 'the rate'], { root: baker.root })
  await until(() => gate.isIn() || first.over, () => `the check in\n${first.out()}`)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 4 / 2')
  const waiting = (run) => run.lines().filter((line) => /\bwait|\bheld\b/i.test(line)).length
  const second = lead.start(['land', 'the rate too'], { env: { GUT_MINUTE: '400' } })
  await until(() => waiting(second) >= 3 || second.over, () => `three lines of a landing that waits, in\n${second.out()}`, 20_000)
  assert.equal(second.over, false, second.out())
  gate.open()
  assert.ok((await first.ended).ok, first.out())
  await second.ended

  // As lib/hold.mjs writes it: this test holds the computer. Silent for a minute it would count as dead; it is not that long.
  const held = join(lead.base, 'slots', 'held')
  writeFileSync(held, JSON.stringify({ pid: process.pid, token: 'not theirs', why: 'a Check', since: Date.now() }))
  const third = lead.start(['quick', 'tax/'], { env: { GUT_MINUTE: '400' } })
  await until(() => waiting(third) >= 3 || third.over, () => `three lines while the computer is held, in\n${third.out()}`, 20_000)
  assert.equal(third.over, false, third.out())
  assert.match(third.out(), /a Check/)
  rmSync(held)
  assert.ok((await third.ended).ok, third.out())
})

// ---- 2 and 3: what will take long says so first

/** The line that sends a run to the background, before any answer and any waiting; or undefined. */
function longLine(out) {
  const lines = linesOf(out)
  const all = lines.filter((line) => /\bbackground\b/.test(line))
  assert.ok(all.length <= 1, `said once:\n${out}`)
  if (all.length === 0) return undefined
  const answer = lines.findIndex((line) => /^(ok|NO|--) |^waiting/.test(line))
  assert.ok(answer === -1 || lines.indexOf(all[0]) < answer, `it comes before every answer:\n${out}`)
  return all[0]
}
/** lanes: 2. It may tell the sum, or what is left of it when two go side by side. */
function saysLong(out, { sum, promises, files }) {
  const line = longLine(out)
  assert.ok(line, `nothing sends this to the background:\n${out}`)
  const minutes = Number(/about (\d+(?:\.\d+)?) min/.exec(line)?.[1])
  assert.ok(minutes >= Math.floor(sum / 2) && minutes <= Math.ceil(sum), `about ${sum / 2} to ${sum} minutes, not ${minutes}: ${line}`)
  if (promises) assert.match(line, new RegExp(`\\b${promises} promises\\b`))
  assert.match(line, new RegExp(`\\b(${files}) files?\\b`), line)
  return line
}

test('a run whose known times are over two minutes together says so before it begins: about how many minutes, promises and files', LIMIT, async (t) => {
  const lead = toy(t)
  lead.write(P('bread'), fine('rye', 'wheat', 'oats'))
  await lead.green(['land', 'bread'])
  const long = (price, bread) => lead.usual({ [P('price')]: price, [P('bread')]: bread })
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  long(60_000, 59_000)
  assert.equal(longLine(await lead.green(['try'])), undefined, 'a second under two minutes')
  long(60_000, 61_000)
  saysLong(await lead.green(['try', '--again']), { sum: 121 / 60, promises: 4, files: 2 })
  long(1_000_000, 800_000)
  saysLong(await lead.green(['quick', 'price/']), { sum: 30, promises: 4, files: 2 })
  // Green already: nothing is asked, so there is nothing to wait for. (today)
  assert.equal(longLine(await lead.green(['try'])), undefined)

  lead.change('src/rate.ts', '1 + 1', '4 / 2')
  long(1_000_000, 800_000)
  saysLong(await lead.green(['land', 'the rate']), { sum: 30, promises: 4, files: 2 })
  // Each part is short by itself, and all of them together are not.
  lead.usual({ [P('price')]: 50_000, [P('bread')]: 40_000, [TAX]: 60_000 })
  saysLong(await lead.green(['each']), { sum: 2.5, promises: 5, files: 3 })
  lead.usual({ [HIDDEN('price')]: 600_000 })
  saysLong(await lead.green(['old', 'hidden/price']), { sum: 10, files: 1 })
})

test('files that nobody ever timed are counted apart, and no time is guessed for them', LIMIT, async (t) => {
  const lead = toy(t)
  const env = { GUT_MINUTE: '10000' }
  for (let n = 0; n < 6; n++) lead.write(P(`new-${n}`), fine(`new ${n}`))
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  lead.usual({ [P('price')]: 1000 })
  const short = await lead.green(['try'], env)
  assert.equal(longLine(short), undefined, 'six unknown files are no two minutes')
  // They have answered now; other names, so that nobody knows them again.
  for (let n = 0; n < 6; n++) {
    rmSync(join(lead.root, P(`new-${n}`)))
    lead.write(P(`newer-${n}`), fine(`newer ${n}`))
  }
  lead.usual({ [P('price')]: 30_000 })
  const line = saysLong(await lead.green(['try'], env), { sum: 3, files: '1|7' })
  assert.match(line, /\b6\b/, 'how many have no known time')
})

test('a long run that asks over half of all promises names the changed file that reaches the most, and no other long run names one', LIMIT, async (t) => {
  const lead = toy(t)
  lead.write(P('bread'), fine('rye'))
  lead.write(P('rolls'), fine('poppy'))
  lead.write('promises/tax/still.test.ts', "import { expect, it } from 'vitest'\nit('one is one', () => { expect(1).toBe(1) })\n")
  await lead.green(['land', 'more promises'])
  const slow = () => lead.usual(Object.fromEntries([P('price'), P('bread'), P('rolls'), TAX, 'promises/tax/still.test.ts'].map((file) => [file, 200_000])))
  // First by name and last by reach.
  lead.change('packages/shared/index.ts', 'TAX = 10', 'TAX = 5 + 5')
  slow()
  const few = longLine(await lead.green(['try']))
  assert.match(few ?? '', /\b1 promises\b/, 'one of five')
  assert.doesNotMatch(few, /index\.ts/)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  slow()
  // --again: the tax was green a moment ago, and would not be asked.
  const line = longLine(await lead.green(['try', '--again']))
  assert.match(line ?? '', /\b4 promises\b/, 'four of five')
  assert.match(line, /src\/rate\.ts/)
  assert.doesNotMatch(line, /index\.ts/)
})

// ---- 4: who holds the place

const AT = /\b\d{1,2}:\d{2}\b|\b\d+ ?(s|min|h)\b/
/** One place for all but the short runs, and every run here counts as long. */
function oneBed(lead) {
  lead.set({ slots: 1 })
  lead.usual({ [P('price')]: 300_000, [P('gate')]: 300_000, [TAX]: 300_000 })
}

test('a waiting run says who holds the place, with which command and since when, once, and again as soon as it is somebody else', LIMIT, async (t) => {
  const lead = toy(t)
  const [baker, miller] = ['baker', 'miller'].map((name) => lead.place(name, 'lead'))
  const [one, two] = ['one', 'two'].map((name) => lead.gate(name))
  oneBed(lead)
  baker.write(P('gate'), waits(one))
  const first = lead.start(['land', 'bread'], { root: baker.root })
  await until(() => one.isIn() || first.over, () => `the gate in\n${first.out()}`)
  lead.change('src/tax.ts', 'sum + (', '0 + sum + (')
  // The minute is a real one here: whoever holds it next is told because it changed, not because of the time.
  const run = lead.start(['try'])
  const named = (folder) => run.lines().filter((line) => line.includes(folder))
  await until(() => named('baker').length > 0 || run.over, () => `baker in\n${run.out()}`, 20_000)
  assert.match(named('baker')[0], /wait/i)
  assert.match(named('baker')[0], /\bland\b/)
  assert.match(named('baker')[0].replaceAll(baker.root, ''), AT)
  const next = lead.start(['slot', '--first', '--', two.program], { root: miller.root })
  await until(() => /wait/.test(next.out()) || next.over, () => `miller waits in\n${next.out()}`)
  one.open()
  await until(() => two.isIn() || next.over, 'miller has the place')
  await until(() => named('miller').length > 0 || run.over, () => `miller in\n${run.out()}`, 20_000)
  assert.equal(run.over, false)
  assert.match(named('miller')[0], /\bslot\b/)
  two.open()
  assert.deepEqual((await Promise.all([first, next, run].map((one) => one.ended))).map(({ ok }) => ok), [true, true, true], run.out())
  assert.equal(named('baker').length, 1, `named once:\n${run.out()}`)
  assert.equal(named('miller').length, 1, `named once:\n${run.out()}`)
})

test('while one and the same holder stays, a waiting run says each minute that it waits, and names the holder again only after five', LIMIT, async (t) => {
  const lead = toy(t)
  const baker = lead.place('baker', 'lead')
  const gate = lead.gate('one')
  oneBed(lead)
  const holds = lead.start(['slot', '--', gate.program], { root: baker.root })
  await until(() => gate.isIn() || holds.over, () => `the gate in\n${holds.out()}`)
  lead.change('src/tax.ts', 'sum + (', '0 + sum + (')
  const run = lead.start(['try'], { env: { GUT_MINUTE: '1000' } })
  const named = () => run.lines().flatMap((line, n) => (line.includes('baker') ? [n] : []))
  await until(() => named().length >= 2 || run.over, () => `baker, twice, in\n${run.out()}`, 30_000)
  assert.equal(run.over, false)
  const [from, to] = named()
  const between = run.lines().slice(from + 1, to)
  // Four when nothing else holds the processor up.
  assert.ok(between.filter((line) => /wait/i.test(line)).length >= 2, `a line each minute between the two:\n${run.out()}`)
  gate.open()
  assert.ok((await run.ended).ok, run.out())
  await holds.ended
})

test('a place held by an older gut, which writes its number only, is waited for as ever', LIMIT, async (t) => { // (today)
  const lead = toy(t)
  oneBed(lead)
  const older = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
  t.after(() => older.kill())
  mkdirSync(join(lead.base, 'slots'), { recursive: true })
  writeFileSync(join(lead.base, 'slots', 'slot-0'), String(older.pid))
  lead.change('src/tax.ts', 'sum + (', '0 + sum + (')
  const run = lead.start(['try'])
  await until(() => /wait/i.test(run.out()) || run.over, () => `waiting in\n${run.out()}`)
  assert.equal(run.over, false, run.out())
  assert.doesNotMatch(run.out(), /undefined|null|NaN|Invalid/)
  older.kill()
  assert.ok((await run.ended).ok, run.out())
})

// ---- 5: a full computer

test('an answer that took over three times its known time says that the computer was full, when it was', LIMIT, async (t) => {
  const lead = toy(t)
  const isFull = (out) => /computer[^\n]*\bfull\b|\bfull\b[^\n]*computer/i.test(out)
  lead.write(P('dough'), sleeps('kneads', 1500))
  const [full, idle] = [{ GUT_IDLE: '0.02' }, { GUT_IDLE: '0.95' }]
  const ask = async (ms, env, args = ['quick', 'price/dough']) => {
    lead.usual({ [P('dough')]: ms })
    return isFull((await lead.run(args, env)).out)
  }
  const said = {
    quick: await ask(100, full),
    try: await ask(100, full, ['try']),
    // What took as long as ever, and what was slow beside an idle computer, have no such excuse. (today)
    'as ever': await ask(60_000, full),
    'not full': await ask(100, idle),
    'not full, a try': await ask(100, idle, ['try', '--again']),
  }
  lead.write(P('dough'), sleeps('kneads', 1500).replace('await sleep(1500)', 'await sleep(1500); expect(1).toBe(2)'))
  said.red = await ask(100, full)
  assert.deepEqual(said, { quick: true, try: true, 'as ever': false, 'not full': false, 'not full, a try': false, red: true })
})

// ---- 6: the slowest

/** { name: seconds } of what stands behind the word "slowest". */
function slowest(out) {
  const at = out.search(/\bslowest\b/)
  assert.ok(at >= 0, `nothing of the slowest in\n${out}`)
  const found = {}
  for (const [, name, seconds] of out.slice(at).matchAll(/([\w-]+)\.test\.ts\D{0,12}?(\d+(?:\.\d+)?) ?s\b/g)) found[name] ??= Number(seconds)
  return found
}

test('a try and a landing end with the five slowest files and their seconds, the slowest first, also when they are red', LIMIT, async (t) => {
  const lead = toy(t)
  const slow = ['a', 'b', 'c', 'd', 'e']
  for (const name of slow) lead.write(P(name), sleeps(`slow ${name}`, 1500))
  for (const name of ['quick-1', 'quick-2']) lead.write(P(name), fine(name))
  const isRight = (out) => {
    const found = slowest(out)
    assert.deepEqual(Object.keys(found).sort(), slow, out)
    const seconds = Object.values(found)
    assert.ok(seconds.every((one) => one >= 1.4 && one < 60), out)
    assert.deepEqual(seconds, seconds.toSorted((a, b) => b - a), 'the slowest first')
  }
  isRight(await lead.green(['try']))
  lead.write(P('wrong'), `${HEAD}it('one is two', () => { expect(1).toBe(2) })\n`)
  const red = await lead.red(['try', '--again'])
  isRight(red)
  assert.ok(red.search(/\bslowest\b/) < red.indexOf('red in 1 files:'), 'the reds stay last')
  rmSync(join(lead.root, P('wrong')))
  isRight(await lead.green(['land', 'the slow ones', '--again']))
  // Fewer than five: those there are.
  lead.change('src/tax.ts', 'sum + (', '0 + sum + (')
  assert.deepEqual(Object.keys(slowest(await lead.green(['try']))), ['tax'])
})

test('a file over sixty seconds that starts programs is named with the advice to split it, and neither a quick one nor one that starts nothing', LIMIT, async (t) => {
  const lead = toy(t)
  lead.write(P('starter'), sleeps('starts and sleeps', 4000, STARTS))
  lead.write(P('sleeper'), sleeps('only sleeps', 4000))
  lead.write(P('brief'), sleeps('only starts', 0, STARTS))
  for (const args of [['try'], ['land', 'three', '--again']]) {
    const advice = linesOf(await lead.green(args, { GUT_MINUTE: '3000' })).filter((line) => /\bsplit/i.test(line)).join('\n')
    assert.match(advice, /starter\.test\.ts/, args[0])
    assert.doesNotMatch(advice, /sleeper|brief/, args[0])
  }
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  assert.doesNotMatch(await lead.green(['try', '--again']), /\bsplit/i, 'four seconds are no sixty')
})

// ---- 7: quick answers as soon as it can

test('a quick run tells what its promises answered while the checks of the project still run, and its end counts both', LIMIT, async (t) => { // (today)
  const lead = toy(t)
  const gate = lead.gate('format')
  const verdict = join(lead.base, 'verdict')
  writeFileSync(gate.program, `${readFileSync(gate.program, 'utf8')}process.exit(existsSync(${JSON.stringify(verdict)}) ? 1 : 0)\n`)
  lead.set({ checks: [{ name: 'format', run: [gate.program], files: '\\.ts$' }] })
  for (const [isPromiseRight, isCheckRight] of [[true, true], [true, false], [false, true]]) {
    for (const file of [gate.began, gate.go, verdict]) rmSync(file, { force: true })
    if (!isCheckRight) writeFileSync(verdict, '')
    lead.write(P('two'), `${HEAD}it('the one asked', () => { expect(1).toBe(${isPromiseRight ? 1 : 2}) })\nit('the other', () => { expect(1).toBe(3) })\n`)
    const run = lead.start(['quick', 'price/two', '--only', 'the one asked'])
    await until(() => (isPromiseRight ? /ok {2}[^\n]*\b1 promises in 1 files/ : /✗ the one asked/).test(run.out()) || run.over, () => `the answer before the check has ended, in\n${run.out()}`, 30_000)
    assert.equal(run.over, false, run.out())
    assert.doesNotMatch(run.out(), /(ok|NO) {2}format/)
    await until(gate.isIn, 'the check')
    gate.open()
    const { ok, out } = await run.ended
    assert.equal(ok, isPromiseRight && isCheckRight, out)
    if (!isCheckRight) assert.match(out, /red checks: format/)
  }
})

// ---- 8: the right folder

const ANY = ['lead', 'promises', 'attacker', 'builder', 'reader']
/** The command as it stands in the words, with a folder in place of a made-up one: [folder, role, part]. */
function placeCommand(out, folder) {
  const found = new RegExp(`gut place ("[^"]+"|\\S+) (${ANY.join('|')})\\b(?: ([\\w-]+))?`).exec(out)
  if (!found) return null
  const [, where, role, part] = found
  return [/^<.*>$/.test(where) ? folder : where.replaceAll('"', ''), role, ...(['price', 'tax'].includes(part) ? [part] : [])]
}

test('a refusal for the wrong folder or role prints a command, and that command makes a folder where it may be done', LIMIT, async (t) => {
  const lead = toy(t)
  const [builder, writer, attacker, reader] = ['builder', 'promises', 'attacker', 'reader'].map((role) => lead.place(`the ${role}`, role, 'price'))
  builder.write(P('more'), fine('more'))
  writer.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  attacker.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  reader.write(P('more'), fine('more'))
  lead.write(P('later'), fine('later'))
  lead.fine('lock', 'price')
  const start = lead.clone.git('rev-parse', 'main')
  const WRITES = ['promises', 'attacker']
  const rows = [
    // who stands where, what they type, the roles that may, and whether it is for one part
    ['a builder lands promises', builder, ['land', 'more', '--no-guesses'], [...WRITES, 'lead'], true],
    ['who writes promises lands code', writer, ['land', 'a rate'], ['builder', 'lead'], true],
    ['an attacker lands code', attacker, ['land', 'a rate'], ['builder', 'lead'], true],
    ['a reader lands promises', reader, ['land', 'more'], [...WRITES, 'lead'], true],
    ['the lead lands what waits', lead, ['land', 'later', '--part', 'price', '--until-built', 'not built'], WRITES, true],
    ['the lead tries what waits', lead, ['try', '--until-built', 'not built'], WRITES],
    ['a builder opens a lock', builder, ['land', 'x', '--no-guesses', '--opens', 'price'], ['lead']],
    ['a builder unlocks', builder, ['unlock', 'price'], ['lead']],
    ['a builder locks', builder, ['lock', 'price'], ['lead', 'promises', 'attacker', 'reader']],
    ['a builder brings', builder, ['bring', writer.root], ['lead']],
    ['a builder joins', builder, ['join', 'main'], ['lead']],
    ['a builder looks at lines', builder, ['diff', '--full'], ['lead']],
    ['a builder asks old tests', builder, ['old'], ['lead', 'reader']],
    ['a builder asks the exam', builder, ['exam'], ['lead', 'reader']],
    ['a builder reads what was', builder, ['show', start, 'src/price.ts'], ANY.filter((role) => role !== 'builder')],
    ['a builder compares by hand', builder, ['beside', 'price', '--by-hand', 'ten'], ['lead']],
    ['a builder has read it', builder, ['read', 'all fine'], ['reader'], true],
    ['somebody in no folder of gut', lead.clone, ['try'], ANY],
  ]
  const wrong = {}
  for (const [n, [name, who, args, roles, isOfPart = false]] of rows.entries()) {
    const { ok, out } = who.gut(...args)
    assert.equal(ok, false, `${name} is not refused:\n${out}`)
    const to = join(lead.base, `made-${n}`)
    const words = placeCommand(out, to)
    if (!words) {
      wrong[name] = `no command: ${out.trim().slice(0, 200)}`
      continue
    }
    const made = who.gut('place', ...words)
    const about = made.ok && JSON.parse(readFileSync(join(words[0], '.gut', 'place.json'), 'utf8'))
    if (!about) wrong[name] = `gut place ${words.join(' ')}: ${made.out.trim()}`
    else if (!roles.includes(about.role) || (isOfPart && about.part !== 'price')) wrong[name] = `it makes a place for the ${about.role} of ${about.part}`
  }
  // A folder of an earlier day: a new one of the same kind, from the clone.
  lead.clone.fine('begin', 'next', join(lead.base, 'next'))
  const words = placeCommand(builder.gut('try').out, join(lead.base, 'made-last'))
  if (!words || words[1] !== 'builder' || words[2] !== 'price') wrong['a folder of an earlier day'] = words?.join(' ') ?? 'no command'
  else lead.clone.fine('place', ...words)
  assert.deepEqual(wrong, {})
})

// ---- 10: what is red on purpose

/** Loaded into gut itself and into nothing it starts: its clock, and git's, stand some days back. */
function daysAgo(lead, days) {
  const file = join(lead.base, 'clock.mjs')
  writeFileSync(file, `if (/gut\\.mjs$/.test(process.argv[1] ?? '')) {
  const Real = Date
  const back = ${days} * 86_400_000
  globalThis.Date = class extends Real {
    constructor(...args) { args.length > 0 ? super(...args) : super(Real.now() - back) }
    static now() { return Real.now() - back }
  }
}
`)
  const then = new Date(Date.now() - days * 86_400_000)
  const at = then.toISOString()
  const month = (zone) => then.toLocaleString('en-US', { month: 'short', ...zone })
  const day = (zone) => Number(then.toLocaleString('en-US', { day: 'numeric', ...zone }))
  const words = [{}, { timeZone: 'UTC' }].flatMap((zone) => [`\\b0?${day(zone)} ${month(zone)}`, `${month(zone)}\\w* 0?${day(zone)}\\b`])
  return {
    env: { NODE_OPTIONS: `--import=${pathToFileURL(file).href}`, GIT_COMMITTER_DATE: at, GIT_AUTHOR_DATE: at },
    told: new RegExp([...words, at.slice(0, 10), then.toLocaleDateString('sv-SE'), `\\b${days} (d|days)\\b`].join('|')),
  }
}

test('gut status --waiting lists each promise that is red on purpose with its part, why and since when, and one that was built no more', LIMIT, async (t) => {
  const lead = toy(t)
  assert.equal(linesOf(await lead.green(['status', '--waiting'])).filter((line) => /never over/.test(line)).length, 0)
  const [price, tax] = ['price', 'tax'].map((part) => lead.place(part, 'promises', part))
  const promise = (name, what, call, want) => `import { expect, it } from 'vitest'\nimport { ${what} } from '../../src/${what === 'price' ? 'price' : 'tax'}'\n${name.map((one) => `it('${one}', () => { expect(${call}).toBe(${want}) })`).join('\n')}\n`
  price.write(P('most'), promise(['never over a hundred', 'never over a hundred on Sunday'], 'price', 'price(90)', 100))
  const then = daysAgo(lead, 9)
  await lead.green(['land', 'a most', '--until-built', 'the most comes with the new oven'], then.env, price.root)
  tax.write('promises/tax/none.test.ts', promise(['no tax under ten'], 'withTax', 'withTax(5)', 5))
  await lead.green(['land', 'no tax', '--until-built', 'nobody asked the office yet'], {}, tax.root)
  await lead.green(['take'])

  const about = (out, name) => {
    const lines = linesOf(out)
    const at = lines.findIndex((line) => line.includes(name) && !line.includes(`${name} on`))
    assert.ok(at >= 0, `${name} is not in\n${out}`)
    // On its own line, or the ones round it that name no other promise.
    return [lines.slice(0, at).findLast((line) => /^\S/.test(line) && !/never over|no tax under/.test(line)) ?? '', lines[at], ...lines.slice(at + 1).slice(0, 2).filter((line) => !/never over|no tax under/.test(line))].join('\n')
  }
  const isPrice = (out) => {
    for (const name of ['never over a hundred', 'never over a hundred on Sunday']) {
      assert.match(about(out, name), /\bprice\b/)
      assert.match(about(out, name), /the most comes with the new oven/)
      assert.match(about(out, name), then.told, 'since it landed, whatever landed after it')
    }
  }
  const all = await lead.green(['status', '--waiting'])
  isPrice(all)
  assert.match(about(all, 'no tax under ten'), /\btax\b/)
  assert.match(about(all, 'no tax under ten'), /nobody asked the office yet/)
  assert.doesNotMatch(about(all, 'no tax under ten'), then.told)
  for (const args of [['status', '--waiting', 'price'], ['status', 'price', '--waiting']]) {
    const one = await lead.green(args)
    isPrice(one)
    assert.doesNotMatch(one, /no tax under ten/)
  }

  // What an older gut wrote down knows no since: it is listed all the same.
  // Changed on the lead's word, 1 January 2027: gut reads the note of the newest version, and no longer waiting.json.
  const file = join(lead.clone.root, '.git', 'gut', 'waiting', `${lead.clone.git('rev-parse', 'day')}.json`)
  const now = readFileSync(file, 'utf8')
  writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(now)).map(([key, { part, file, name, why }]) => [key, { part, file, name, why }]))))
  const older = await lead.green(['status', '--waiting'])
  assert.match(about(older, 'never over a hundred'), /the most comes with the new oven/)
  assert.doesNotMatch(older, /undefined|null|NaN|Invalid/)
  writeFileSync(file, now)

  lead.change('src/tax.ts', 'sum + (sum * TAX) / 100', 'sum < 10 ? sum : sum + (sum * TAX) / 100')
  await lead.green(['land', 'no tax under ten is built', '--part', 'tax'])
  const left = await lead.green(['status', '--waiting'])
  assert.doesNotMatch(left, /no tax under ten/)
  isPrice(left)
})
