// Everything is asked each night (BUILD-370): what has to be true of `gut night`, for the person who uses gut.
//
// Fixed names, for whoever builds it:
//   night: true           in the project's settings: the night starts by itself. false, or not named: it never does.
//   nightOn               'away' (the other system alone) or 'here' (this computer). Not named: 'away', so that no test
//                         starts here by mistake. Any other word is refused with the settings.
//   GUT_NOW               the time in milliseconds, in place of the computer's clock, for all that the night decides and
//                         for every time gut writes down of a whole answer (`gut begin`, the night).
//                         The hour is the computer's own (TZ), not UTC.
//   GUT_NIGHT_WAIT=1      a command that starts the night ends only when that night has ended. Who starts none waits for
//                         none. Without it: beside the command, as always.
//   GUT_NIGHT_AIR         the path of a program for node that the night asks in place of `far.run`. What it has to do,
//                         and so the other system too, when the night asks:
//                         - it is started in a folder that holds exactly what has landed, with promise files as its
//                           arguments, at most `far.most` in one call, and `far.minutes` is the longest one call may take;
//                         - it says one line of JSON for each file, as soon as that file has ended:
//                           {"file": "promises/a/b.test.ts", "passed": 1, "failed": [{"name": "...", "error": "..."}]};
//                           any other line means nothing;
//                         - it ends 0 (all green), 1 (something red), or anything else: it broke off, and its last line
//                           says why. A file with no line of its own has no answer, however the program ended;
//                         - it may be stopped at any moment, as when the night gives way.
//   night.json            the night's own record, in the store: what was asked wholly last, `{ head, at, ... }`. `gut begin`
//                         writes it too; the lists of `head` are kept as those of the last train were.
//   train.json            an earlier gut's record: while there is no night.json its `head` alone is read, as the version from
//                         which the first night looks for who broke what. Not its reds, and not its hour.
//
// What the night says, at the top of the lead's next command and by `gut night` itself:
//   night <version>: green, <n> files
//   night <version>: RED, ...                     then a line for each red, which holds its file and "broken by <version>",
//                                                 and below it the red's name and what it said, where the line has no room
//   night <version>: not finished, ...: <why>     the word green stands in none of these but the first
//
// Settled here, where the rules leave it open:
//   - every command of a project starts it, from any folder and for any role, but not `gut train`;
//   - between midnight and 01:00 it never starts by itself; at every other hour it may, as the rule only says "after 01:00";
//   - it is due when no whole answer was begun since the last 01:00 on this computer's clock: one a day at most, and also
//     when nothing landed since;
//   - `gut night` by hand asks at once and waits, whatever the hour and also with night: false; it ends 0 only when green.
//     Only in a folder of the lead, as the train before it, though it asks in a folder of its own;
//   - a landing that leaves files of other parts unasked (`trains`) says "left to the night";
//   - `gut train` ends 1: nothing was asked, and a script must not take that for green;
//   - who gives way may wait and go on by itself, or end and go on with a later command: both are fine here.
//
// How it is asked: a stand-in for the MacBook notes each call and each file, and holds a file until it may end. A promise
// that runs on this computer leaves a mark. Nothing here hangs on how quick the computer is, nor on the hour.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import test from 'node:test'
import { bin, makeToy } from './toy.mjs'

const MINUTE = 60e3
const HOUR = 60 * MINUTE
/** One o'clock in the night. The toys begin, and so are wholly green, 21 hours before. */
const ONE = Date.UTC(2026, 2, 11, 1)
process.env.TZ = 'UTC'
process.env.GUT_NOW = String(ONE - 21 * HOUR)
process.env.GUT_NO_SWEEP = '1'
for (const name of ['GUT_NIGHT_WAIT', 'GUT_NIGHT_AIR', 'GUT_HELD']) delete process.env[name]

const PRICE = 'promises/price/price.test.ts'
const TAX = 'promises/tax/tax.test.ts'
const SLOW = 'promises/slow/slow.test.ts'
const ALL = [PRICE, SLOW, TAX]

const rest = (ms) => new Promise((done) => setTimeout(done, ms))
/** Waits for what has to come, however long that takes here. */
async function until(what, isThere, most = 90e3) {
  for (const end = Date.now() + most; !(await isThere()); await rest(50)) assert.ok(Date.now() < end, `never came: ${what}`)
}
const lives = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}
const linesOf = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : [])

/** The stand-in. how.json tells it what to be: off, full, hangs, breaksAfter <n files>, silent <file>, red { file: name }. */
const MOON = `import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const at = (name) => join(dirname(fileURLToPath(import.meta.url)), name)
const how = JSON.parse(readFileSync(at('how.json'), 'utf8'))
const end = (code, words) => { console.log(words); process.exit(code) }
const files = process.argv.slice(2).filter((one) => /\\.test\\.ts$/.test(one))
if (process.argv[2] === '--landing') end(how.landing ?? 0, how.landing ? 'busy with something else' : 'fine')
const note = (one) => appendFileSync(at('log'), JSON.stringify({ pid: process.pid, ...one }) + '\\n')
const ended = () => readFileSync(at('log'), 'utf8').split('\\n').filter((line) => line.includes('"ended"')).length
const parent = process.ppid
const rest = () => new Promise((done) => setTimeout(done, 25))
note({ call: files, parent, cwd: process.cwd() })
if (files.length === 0 || files.length > 2) end(64, 'one or two files in a call, not ' + files.length)
if (how.off) end(75, 'the MacBook does not answer')
if (how.full) end(75, 'both places stayed taken')
const since = Date.now()
const mayGoOn = () => !existsSync(at('stop')) && process.ppid === parent && Date.now() - since < 300e3
let isRed = false
for (const file of files) {
  note({ began: file })
  while (how.hangs || Number(readFileSync(at('go'), 'utf8')) <= ended()) {
    if (!mayGoOn()) end(70, 'the line was cut')
    await rest()
  }
  if (how.breaksAfter !== undefined && ended() >= how.breaksAfter) end(255, 'the line to the MacBook broke')
  const red = how.red?.[file]
  isRed ||= red !== undefined
  note({ ended: file, rate: readFileSync('src/rate.ts', 'utf8'), tax: readFileSync('src/tax.ts', 'utf8'), promise: readFileSync(file, 'utf8') })
  if (how.silent !== file) console.log(JSON.stringify({ file, passed: red === undefined ? 1 : 0, failed: red === undefined ? [] : [{ name: red, error: 'expected 1 to be 2' }] }))
}
end(isRed ? 1 : 0, 'the end')
`

/** A promise that leaves a mark where it runs here, and where pc-go stands, waits until so many may end. */
const promise = (base, { name, uses, check }) => `import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
${uses}
it(${JSON.stringify(name)}, async () => {
  const at = (file: string) => ${JSON.stringify(join(base, 'moon'))} + '/' + file
  const count = () => readFileSync(at('pc'), 'utf8').split('\\n').filter((line) => line.startsWith('ended')).length
  appendFileSync(at('pc'), 'began ${name}\\n')
  while (existsSync(at('pc-go')) && Number(readFileSync(at('pc-go'), 'utf8')) <= count()) await new Promise((done) => setTimeout(done, 25))
  appendFileSync(at('pc'), 'ended ${name}\\n')
  ${check}
}, 120_000)
`

/**
 * A project that is due for its night at ONE, with a lead and a builder for tax. In what comes back:
 * run(place, args, { now, wait }): a gut command as at that time. ask(now): one of the builder's, which waits for the
 * night it starts. told(now): what the lead's next command says before its own words.
 */
async function toy(t, settings, work) {
  const clone = makeToy(t)
  const { base, lead } = clone
  const moon = (name) => join(base, 'moon', name)
  mkdirSync(moon(''))
  writeFileSync(moon('moon.mjs'), MOON)
  for (const name of ['log', 'pc']) writeFileSync(moon(name), '')
  const how = (one = {}) => writeFileSync(moon('how.json'), JSON.stringify(one))
  const go = (count) => writeFileSync(moon('go'), String(count))
  how()
  go(999)
  clone.write('vitest.config.ts', `import { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(moon('pc'))}, 'vitest\\n')\n${clone.read('vitest.config.ts')}`)
  clone.write(PRICE, promise(base, { name: 'a price is two for each hour', uses: "import { price } from '../../src/price'", check: 'expect(price(8)).toBe(16)' }))
  clone.write(TAX, promise(base, { name: 'tax is a tenth on top', uses: "import { withTax } from '../../src/tax'", check: 'expect(withTax(100)).toBe(110)' }))
  clone.write(SLOW, promise(base, { name: 'the name is toy, slowly', uses: "import { name } from '../../src/name'", check: "expect(name()).toBe('toy')" }))
  clone.git('add', '-A')
  clone.git('commit', '-qm', 'promises that leave a mark')
  const file = join(base, 'gut.json')
  const first = JSON.parse(readFileSync(file, 'utf8'))
  const far = { name: 'Moon', run: [moon('moon.mjs'), '--landing'], parts: ['price'], most: 2 }
  const set = (more) => {
    writeFileSync(file, JSON.stringify({ ...first, seldom: [{ promises: ['promises/slow'], code: ['src/name.ts'] }], far, ...more }))
    return file
  }
  set({})
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  const tax = lead.place('tax', 'builder', 'tax')
  if (settings) lead.fine('settings', set(settings))
  writeFileSync(moon('pc'), '')

  const run = (place, args, { now = ONE, wait = false, env = {} } = {}) =>
    new Promise((done) => {
      const more = { GUT_SLOTS: join(base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', GUT_NOW: String(now), GUT_NIGHT_AIR: moon('moon.mjs'), ...(wait && { GUT_NIGHT_WAIT: '1' }), ...env }
      const child = spawn(process.execPath, [bin, ...args], { cwd: place.root, env: { ...process.env, ...more }, timeout: 120e3 })
      let out = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (piece) => (out += piece))
      child.on('close', (code) => done({ code, out }))
    })
  const ask = (now, env) => run(tax, ['status'], { now, wait: true, env })
  const told = async (now) => {
    const all = [await run(lead, ['status'], { now })]
    // A night that runs on may end between two commands: its news comes with the second.
    do all.push(await run(lead, ['status'], { now }))
    while (/^night /.test(all.at(-1).out) && all.length < 4)
    const plain = all.at(-1)
    const news = all.map(({ code, out }) => {
      assert.ok(out.endsWith(plain.out) && code === plain.code, `said at the top, and the command ends as ever:\n${out}\n---\n${plain.out}`)
      return out.slice(0, out.length - plain.out.length)
    }).filter(Boolean)
    assert.equal(new Set(news).size, news.length, `told once:\n${news.join('\n')}`)
    return news.at(-1) ?? ''
  }
  const log = () => linesOf(moon('log')).map((line) => JSON.parse(line))
  const ended = () => log().filter((one) => one.ended)
  const names = (from = 0) => ended().slice(from).map((one) => one.ended).sort()
  const isAtWork = () => log().some((one) => one.call && lives(one.pid))
  /** Goes on, hour by hour, until the night has a whole answer; gives that answer. */
  const whole = async (from) => {
    let said = ''
    let hours = 0
    await until('the whole answer of the night', async () => {
      const now = from + Math.min(hours++, 15) * 61 * MINUTE
      await ask(now)
      said = await told(now + MINUTE)
      return /^night \w+: (?:green|RED)/.test(said)
    })
    return said
  }
  const asked = { run, ask, told, whole, how, go, log, ended, names, isAtWork, set, far, moon, clone, lead, tax, base, pc: () => linesOf(moon('pc')), version: (name = 'day') => clone.git('rev-parse', name) }
  try {
    await work(asked)
  } finally {
    // Nothing of this toy runs on after it.
    writeFileSync(moon('stop'), '')
    writeFileSync(moon('pc-go'), '999')
    for (let n = 0; n < 200 && isAtWork(); n++) await rest(50)
  }
}
const AWAY = { night: true, nightOn: 'away' }
const RECORDS = ['night.json', 'train.json']
const recordsOf = ({ root }) => RECORDS.map((name) => join(root, '.git', 'gut', name))

// ---- 1, the name

test('gut train names gut night, asks nothing, starts nothing and is not taken for green', (t) =>
  toy(t, AWAY, async ({ run, lead, log, pc, clone, tax }) => {
    tax.change('src/tax.ts', '/ 100', '/ (10 * 10)')
    tax.fine('land', 'the same tax', '--no-guesses')
    const state = () => recordsOf(clone).map((file) => existsSync(file) && readFileSync(file, 'utf8'))
    const [before, marks] = [state(), pc().length]
    for (const args of [['train'], ['train', '--once'], ['train', '--once', '--all']]) {
      const { code, out } = await run(lead, args, { wait: true })
      assert.match(out, /gut night/)
      assert.equal(code, 1)
    }
    assert.deepEqual(log(), [], 'the MacBook was not asked')
    assert.equal(pc().length, marks, 'nothing ran here')
    assert.deepEqual(state(), before, 'the records are as they were')
    const { out } = await run(lead, ['help'], { now: ONE - 20 * HOUR })
    assert.match(out, /^ {2}night\b/m)
    assert.doesNotMatch(out, /^ {2}train\b/m)
  }))

test('gut night by hand asks everything at once, whatever the hour and the setting, and ends well only when all is green', (t) =>
  toy(t, { nightOn: 'away' }, async ({ run, lead, tax, how, names, pc, log }) => {
    const noon = ONE - 13 * HOUR
    assert.equal((await run(tax, ['night'], { now: noon })).code, 1, 'only in a folder of the lead')
    assert.deepEqual(log(), [])
    how({ off: true })
    const no = await run(lead, ['night'], { now: noon })
    assert.match(no.out, /^night \w+: not finished.*does not answer/m)
    assert.doesNotMatch(no.out, /green/)
    assert.equal(no.code, 1)
    how()
    const yes = await run(lead, ['night'], { now: noon + MINUTE })
    assert.match(yes.out, /^night \w+: green, 3 files/m)
    assert.equal(yes.code, 0)
    assert.deepEqual(names(), ALL)
    assert.deepEqual(pc(), [])
  }))

// ---- 2, it starts by itself

test('the night starts after 01:00 of the own clock, and only when no whole answer was begun since the last 01:00', (t) =>
  toy(t, AWAY, async ({ ask, log, names, told }) => {
    const starts = async (now, env) => {
      const before = log().length
      await ask(now, env)
      return log().length > before
    }
    // Wholly green at ONE - 21 hours, by the day's begin.
    assert.equal(await starts(ONE - 1), false, 'a millisecond before one')
    assert.equal(await starts(ONE - 30 * MINUTE), false, 'half past midnight')
    assert.equal(await starts(ONE + 4.5 * HOUR, { TZ: 'America/Bogota' }), false, 'half past midnight there, half past five by UTC')
    assert.equal(await starts(ONE), true, 'one o\'clock')
    assert.deepEqual(names(), ALL)
    assert.match(await told(ONE + MINUTE), /^night \w+: green/)
    // From here on by the night's own record.
    assert.equal(await starts(ONE + 20 * HOUR + 1000), false, 'over 20 hours, and still the same day')
    assert.equal(await starts(ONE + 23.5 * HOUR), false, 'half past midnight')
    assert.equal(await starts(ONE + 24 * HOUR - 1), false, 'a millisecond before one again')
    assert.equal(await starts(ONE + 37 * HOUR), true, 'nobody was there in the night: the first command of the day, in the afternoon')
    assert.deepEqual(names(3), ALL)
    assert.equal(await starts(ONE + 46 * HOUR), false, 'once a day')
    assert.equal(await starts(ONE + 48 * HOUR - 1), false, 'a millisecond before one')
    assert.equal(await starts(ONE + 48 * HOUR), true, 'eleven hours after the last, and the next night')
    assert.equal(await starts(ONE + 53 * HOUR), false, 'six o\'clock by UTC')
    assert.equal(await starts(ONE + 53 * HOUR, { TZ: 'America/Bogota' }), true, 'one o\'clock there')
  }))

test('a project that never had a whole answer has its night too', (t) =>
  toy(t, AWAY, async ({ ask, clone, names, whole }) => {
    for (const file of recordsOf(clone)) rmSync(file, { force: true })
    await ask(ONE)
    assert.deepEqual(names(), ALL)
    assert.match(await whole(ONE), /green, 3 files/)
  }))

test('the first night after an earlier gut looks for who broke what from the version its train.json names, and takes nothing else from it', (t) =>
  toy(t, AWAY, async ({ whole, lead, clone, how, version }) => {
    const price = lead.place('price', 'builder', 'price')
    const rate = (from, to) => {
      price.change('src/rate.ts', `RATE = ${from}`, `RATE = ${to}`)
      price.fine('land', 'the same rate', '--no-guesses')
      return version()
    }
    const start = version()
    const asked = rate('2', '1 + 1')
    const broke = rate('1 + 1', '4 / 2')
    const [night, train] = recordsOf(clone)
    rmSync(night, { force: true })
    const old = (head) => writeFileSync(train, JSON.stringify({ head, reds: [{ file: TAX, name: 'tax is a tenth on top', part: 'tax', by: 'nobody known' }], at: new Date(ONE - 3 * HOUR).toISOString() }))
    old(asked)
    how({ red: { [PRICE]: 'a price is two for each hour' } })
    for (const day of [0, 1]) {
      const said = await whole(ONE + day * 24 * HOUR)
      assert.match(said, /^night \w+: RED/)
      assert.ok(!said.includes(TAX), 'its reds are forgotten')
      const named = /broken by (\w+)(.*)/.exec(said)
      assert.equal(named && clone.git('rev-parse', named[1]), broke)
      assert.ok(!named[2].includes(asked.slice(0, 7)), 'that one was asked before')
      // Read once: what it says later is nobody's business.
      old(start)
    }
  }))

test('the night never starts by itself unless the settings switch it on', (t) =>
  toy(t, null, async ({ ask, lead, set, log, names, pc }) => {
    for (const more of [{}, { nightOn: 'away' }, { nightOn: 'here' }, { night: false }, { night: false, nightOn: 'here' }]) {
      lead.fine('settings', set(more))
      await ask(ONE)
      assert.deepEqual([log(), pc()], [[], []], JSON.stringify(more))
    }
    lead.fine('settings', set({ night: true }))
    await ask(ONE)
    assert.deepEqual(names(), ALL, 'on')
    assert.deepEqual(pc(), [], 'and no place named is the other system, never this computer')
  }))

test('a setting of the night that means nothing is refused, and says what may stand there', (t) =>
  toy(t, null, async ({ lead, set }) => {
    for (const nightOn of ['Away', 'awya', '', 'pc', true, ['away'], 1]) {
      const { ok, out } = lead.gut('settings', set({ night: true, nightOn }))
      assert.equal(ok, false, JSON.stringify(nightOn))
      assert.match(out, /nightOn[^]*away[^]*here|nightOn[^]*here[^]*away/)
    }
    for (const night of ['yes', 'false', 1, 'away']) {
      const { ok, out } = lead.gut('settings', set({ night }))
      assert.equal(ok, false, JSON.stringify(night))
      assert.match(out, /night[^]*true[^]*false/)
    }
    for (const nightOn of ['away', 'here']) lead.fine('settings', set({ night: false, nightOn }))
  }))

const COMMANDS = [['status'], ['status', 'no-such-part'], ['bring', 'somewhere'], ['no-such-command'], ['try']]
/** What each of these commands answers in the builder's folder, without times. */
async function answers({ run, tax }, now, env) {
  const all = []
  for (const args of COMMANDS) {
    const { code, out } = await run(tax, args, { now, env })
    all.push({ args: args.join(' '), code, out: out.replace(/\d+(?:\.\d+)? (?:s|min)\b/g, 'so long') })
  }
  return all
}

test('a command that starts the night answers as ever, ends as ever, and is through while the night still runs', (t) =>
  toy(t, { ...AWAY, night: false }, async (one) => {
    const { lead, set, go, log, ended, isAtWork, whole } = one
    await answers(one, ONE)
    const before = await answers(one, ONE)
    assert.deepEqual(before.map(({ code }) => code), [0, 1, 1, 1, 0])
    go(0)
    lead.fine('settings', set(AWAY))
    assert.deepEqual(await answers(one, ONE), before)
    await until('the first file of the night', () => log().some((line) => line.began))
    assert.ok(isAtWork(), 'it goes on with nobody there')
    assert.deepEqual(ended(), [], 'nobody waited for it')
    go(999)
    assert.match(await whole(ONE), /green, 3 files/)
  }))

test('a night that breaks changes nothing for the command that started it, and is told as not finished', (t) =>
  toy(t, { ...AWAY, night: false }, async (one) => {
    const { lead, set, clone, told, pc, run, tax, moon } = one
    const missing = { GUT_NIGHT_AIR: moon('no-such-program.mjs') }
    const spoil = (text) => recordsOf(clone).forEach((file) => writeFileSync(file, text))
    await answers(one, ONE)
    const before = await answers(one, ONE)
    lead.fine('settings', set(AWAY))
    assert.deepEqual(await answers(one, ONE, missing), before, 'a program that is not there')
    await run(tax, ['status'], { now: ONE + 61 * MINUTE, wait: true, env: missing })
    const said = await told(ONE + 62 * MINUTE)
    assert.match(said, /^night \w+: not finished/)
    assert.doesNotMatch(said, /green/)
    // Half a record, as after a full disk: the same as with no night at all.
    for (const text of ['', '{"head": "12', '[]', '{"head": "no version", "reds": 5, "at": "never"}']) {
      spoil(text)
      lead.fine('settings', set({ ...AWAY, night: false }))
      const plain = await answers(one, ONE + 24 * HOUR)
      lead.fine('settings', set(AWAY))
      spoil(text)
      assert.deepEqual(await answers(one, ONE + 24 * HOUR, missing), plain, `a record that holds ${text || 'nothing'}`)
    }
    assert.ok(!pc().includes('vitest'), 'and nothing was asked here instead')
  }))

test('however many commands come at once, and while it runs, the night is there once', (t) =>
  toy(t, AWAY, async ({ run, ask, lead, tax, go, log, names, whole }) => {
    go(0)
    await Promise.all(Array.from({ length: 8 }, (_, n) => run(n % 2 ? lead : tax, ['status'])))
    await until('the night', () => log().some((one) => one.began))
    // It is still at its first file hours later.
    for (const hours of [0.5, 2, 21]) await ask(ONE + hours * HOUR)
    assert.equal(log().filter((one) => one.call).length, 1)
    go(999)
    assert.match(await whole(ONE), /green, 3 files/)
    assert.deepEqual(names(), ALL, 'each file once')
  }))

// ---- 3, where it runs

test('off, full, cut off or never answering: no test starts here, the lead hears that it is not finished, and an hour later it is tried again', (t) =>
  toy(t, null, async ({ ask, told, how, log, pc, lead, set, far }) => {
    lead.fine('settings', set({ ...AWAY, far: { ...far, minutes: 0.1 } }))
    const calls = () => log().filter((one) => one.call).length
    let now = ONE
    for (const [one, why] of [[{ off: true }, /does not answer/], [{ full: true }, /both places stayed taken/], [{ hangs: true }, /./], [{ breaksAfter: 0 }, /line to the MacBook broke/]]) {
      how(one)
      const before = calls()
      await ask(now)
      assert.ok(calls() > before, `tried with ${JSON.stringify(one)}`)
      const said = await told(now + MINUTE)
      assert.match(said, /^night \w+: not finished/)
      assert.match(said, why)
      assert.doesNotMatch(said, /green/)
      const after = calls()
      await ask(now + 59 * MINUTE)
      assert.equal(calls(), after, 'not within the hour')
      now += 61 * MINUTE
    }
    how()
    await ask(now)
    assert.match(await told(now + MINUTE), /^night \w+: green, 3 files/)
    assert.deepEqual(pc(), [], 'nothing of it ever ran here')
  }))

// Changed on the lead's word, 1 January 2027: an answer counts only when its call ended whole.
test('a MacBook that stops half way is no green and no reason to ask here; later the whole call is asked again, and its later answer holds', (t) =>
  toy(t, AWAY, async ({ ask, told, how, names, pc, ended }) => {
    how({ breaksAfter: 1, red: Object.fromEntries(ALL.map((file) => [file, 'it is wrong there'])) })
    await ask(ONE)
    assert.equal(ended().length, 1)
    const said = await told(ONE + MINUTE)
    assert.match(said, /^night \w+: not finished.*broke/)
    assert.doesNotMatch(said, /green/)
    how()
    await ask(ONE + 61 * MINUTE)
    assert.deepEqual(names(1), ALL, 'all of it again')
    assert.match(await told(ONE + 62 * MINUTE), /^night \w+: green, 3 files/)
    assert.deepEqual(pc(), [])
  }))

test('a file the MacBook said nothing of has no answer, however well it ended', (t) =>
  toy(t, AWAY, async ({ ask, told, how, names, pc }) => {
    how({ silent: TAX })
    await ask(ONE)
    const said = await told(ONE + MINUTE)
    assert.match(said, /^night \w+: not finished/)
    assert.doesNotMatch(said, /green/)
    how()
    const before = names().length
    await ask(ONE + 61 * MINUTE)
    assert.ok(names(before).includes(TAX))
    assert.match(await told(ONE + 62 * MINUTE), /^night \w+: green, 3 files/)
    assert.deepEqual(pc(), [])
  }))

// ---- 4, it gives way

for (const [who, file, text] of [
  ['a run that wants the MacBook', `away-${process.pid}`, `${process.pid}\n`],
  ['whoever holds the whole computer', 'held', JSON.stringify({ pid: process.pid, token: 'of the test', why: 'a whole Check', since: ONE })],
])
  // Changed on the lead's word, 1 January 2027: the night never breaks off a call of its own to let somebody through.
  test(`after the call that runs now the night leaves the MacBook to ${who}, then goes on from there`, (t) =>
    toy(t, AWAY, async ({ run, tax, base, go, log, ended, names, isAtWork, whole, pc }) => {
      go(0)
      await run(tax, ['status'])
      await until('the first file', () => log().some((one) => one.began))
      const mark = join(base, 'slots', file)
      mkdirSync(join(base, 'slots'), { recursive: true })
      writeFileSync(mark, text)
      go(2)
      await until('the MacBook is free', () => ended().length === 2 && !isAtWork())
      const calls = log().filter((one) => one.call).length
      for (let n = 0; n < 10; n++) {
        await rest(250)
        writeFileSync(mark, text)
      }
      assert.equal(log().filter((one) => one.call).length, calls, 'and stays away as long as the other is there')
      rmSync(mark)
      go(999)
      assert.match(await whole(ONE + 61 * MINUTE), /green, 3 files/)
      assert.deepEqual(names(), ALL, 'what it had asked was not asked again')
      assert.deepEqual(pc(), [])
    }))

// Changed on the lead's word, 1 January 2027: a night that starts by itself never asks on this computer, only gut night by hand does.
test('where gut night asks on this computer, a waiting run has its place after the file that runs now, and the night then asks the rest', (t) =>
  toy(t, { nightOn: 'here', slots: 1, lanes: 1 }, async (one) => {
    const { run, tax, base, moon, pc, lead } = one
    const program = join(base, 'other.mjs')
    const [came, leave] = [join(base, 'came'), join(base, 'leave')]
    writeFileSync(program, `import { existsSync, writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(came)}, '')
const since = Date.now()
setInterval(() => (existsSync(${JSON.stringify(leave)}) || Date.now() - since > 120e3) && process.exit(0), 50)
`)
    const said = (word) => pc().filter((line) => line.startsWith(word))
    writeFileSync(moon('pc-go'), '0')
    const night = run(lead, ['night'])
    await until('the first file', () => said('began').length === 1)
    const other = run(tax, ['slot', '--', program])
    await until('the other run is there', () => existsSync(came) || readdirSync(join(base, 'slots')).some((name) => name.startsWith('wait-')))
    writeFileSync(moon('pc-go'), '1')
    await until('the other run has its place', () => existsSync(came))
    const began = said('began').length
    await rest(3000)
    assert.equal(said('began').length, began, 'nothing of the night begins beside it')
    writeFileSync(leave, '')
    assert.equal((await other).code, 0)
    writeFileSync(moon('pc-go'), '999')
    assert.match((await night).out, /^night \w+: green, 3 files/m)
    assert.equal(said('ended').length, 3, 'each file once')
    // Rule 8: what was green in the night is asked again as soon as a change reaches it.
    lead.change('src/rate.ts', 'RATE = 2', 'RATE = 3')
    assert.match(lead.gut('try').out, /not green/)
    assert.deepEqual(said('ended').slice(3), ['ended a price is two for each hour'])
  }))

test('what was asked of one version never counts for the next, and the version told is the one that was asked', (t) =>
  toy(t, AWAY, async ({ run, ask, whole, tax, lead, how, go, log, ended, names, version, clone }) => {
    const price = lead.place('price', 'builder', 'price')
    how({ breaksAfter: 1 })
    await ask(ONE)
    assert.equal(ended().length, 1)
    price.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
    price.fine('land', 'the same rate', '--no-guesses')
    how()
    const said = await whole(ONE + 61 * MINUTE)
    assert.match(said, /green, 3 files/)
    assert.ok(version().startsWith(/^night (\w+)/.exec(said)[1]))
    assert.deepEqual(names(1), ALL)
    assert.ok(ended().slice(1).every((one) => one.rate.includes('1 + 1')))

    // Somebody lands while it runs, and the other system did not answer that landing.
    const [next, before] = [ONE + 24 * HOUR, log().length]
    go(4)
    await run(tax, ['status'], { now: next })
    await until('the next night', () => log().slice(before).some((one) => one.began))
    how({ landing: 75 })
    price.change('src/rate.ts', 'RATE = 1 + 1', 'RATE = 4 / 2')
    price.fine('land', 'the same rate again', '--no-guesses')
    go(999)
    const told = /^night (\w+): green, 3 files/.exec(await whole(next))
    assert.ok(told)
    const rate = clone.git('show', `${told[1]}:src/rate.ts`)
    for (const file of ALL) assert.ok(ended().slice(4).some((one) => one.ended === file && one.rate.trim() === rate), `${file} at ${told[1]}`)
    if (!rate.includes('4 / 2')) assert.match((await run(tax, ['status'], { now: next + MINUTE })).out, /never asked on Moon/, 'what landed since is still owed')
  }))

test('a night that is killed is never told as green, and the next one brings the answer', (t) =>
  toy(t, AWAY, async ({ run, tax, go, log, ended, isAtWork, whole, told, pc }) => {
    go(1)
    await run(tax, ['status'])
    await until('the second file', () => log().filter((one) => one.began).length === 2)
    assert.equal(ended().length, 1)
    process.kill(log().findLast((one) => one.call).parent, 'SIGKILL')
    await until('the stand-in has ended too', () => !isAtWork())
    assert.doesNotMatch(await told(ONE + MINUTE), /green/)
    go(999)
    assert.match(await whole(ONE + 61 * MINUTE), /green, 3 files/)
    assert.deepEqual([...new Set(ended().map((one) => one.ended))].sort(), ALL)
    assert.deepEqual(pc(), [])
  }))

// ---- 5, what it asks

/** Every file of a folder with its text and the time of its last change, but for what gut and git keep there. */
function everything(root, folder = root) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((one) => {
    const path = join(folder, one.name)
    if (['.git', '.gut', 'node_modules'].includes(one.name)) return []
    return one.isDirectory() ? everything(root, path) : [[relative(root, path), readFileSync(path, 'utf8'), statSync(path).mtimeMs]]
  })
}

test('the night asks every promise of what has landed, the slow ones too, and neither asks nor touches the work somebody has open', (t) =>
  toy(t, AWAY, async ({ ask, told, lead, tax, clone, log, ended, names, pc }) => {
    for (const place of [lead, tax, clone]) {
      place.change('src/tax.ts', '/ 100', '/ 50')
      place.change('src/rate.ts', 'RATE = 2', 'RATE = 7')
      place.write(TAX, '// nothing is promised here any more\n')
      place.write('promises/price/open.test.ts', "import { it } from 'vitest'\nit('is not landed', () => { throw new Error('open') })\n")
    }
    clone.git('add', 'src/rate.ts')
    const state = () => [lead, tax, clone].map(({ root }) => everything(root)).concat([['HEAD', 'day', 'main'].map((name) => clone.git('rev-parse', name)), clone.git('status', '--porcelain'), [lead, tax].map((place) => place.read('.gut/place.json'))])
    const before = state()
    await ask(ONE)
    assert.match(await told(ONE + MINUTE), /^night \w+: green, 3 files/)
    assert.deepEqual(names(), ALL)
    for (const one of ended()) {
      assert.equal(one.rate.trim(), clone.git('show', 'day:src/rate.ts'))
      assert.equal(one.tax.trim(), clone.git('show', 'day:src/tax.ts'))
      assert.equal(one.promise.trim(), clone.git('show', `day:${one.ended}`))
    }
    for (const { cwd } of log().filter((one) => one.call))
      for (const { root } of [lead, tax, clone]) assert.match(relative(root, cwd), /^\.\.|^\.git\b|^\w:/, `${cwd} is a folder somebody works in`)
    assert.deepEqual(state(), before)
    assert.deepEqual(pc(), [])
  }))

test('what is owed to the other system is paid by a whole night, and by nothing less', (t) =>
  toy(t, AWAY, async ({ run, ask, whole, lead, tax, how, names }) => {
    const price = lead.place('price', 'builder', 'price')
    how({ landing: 75, off: true })
    price.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
    assert.match(price.fine('land', 'the same rate', '--no-guesses'), /never asked on Moon/)
    await ask(ONE)
    assert.match((await run(tax, ['status'], { now: ONE + MINUTE })).out, /never asked on Moon/)
    how()
    assert.match(await whole(ONE + 61 * MINUTE), /green, 3 files/)
    assert.deepEqual(names(), ALL)
    assert.doesNotMatch((await run(tax, ['status'], { now: ONE + 62 * MINUTE })).out, /never asked/)
  }))

// Changed on the lead's word, 1 January 2027: a night that starts by itself never asks on this computer, only gut night by hand does.
test('gut night on this computer also pays what is owed to the other system', (t) =>
  toy(t, { nightOn: 'here' }, async ({ run, lead, tax, how, names, pc, moon }) => {
    const price = lead.place('price', 'builder', 'price')
    how({ landing: 75 })
    price.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
    price.fine('land', 'the same rate', '--no-guesses')
    writeFileSync(moon('pc'), '')
    how()
    assert.match((await run(lead, ['night'])).out, /^night \w+: green/m)
    assert.equal(pc().filter((line) => line.startsWith('ended')).length, 3)
    assert.deepEqual(names(), [PRICE])
    assert.doesNotMatch((await run(tax, ['status'], { now: ONE + 62 * MINUTE })).out, /never asked/)
  }))

// ---- 6, its answer

test('the answer is told once, to the lead alone, at the top of whatever they ask next, also when several ask at once', (t) =>
  toy(t, AWAY, async ({ run, ask, lead, tax, version }) => {
    await ask(ONE)
    const now = ONE + MINUTE
    assert.doesNotMatch((await run(tax, ['status'], { now })).out, /^night /m, 'not to a builder')
    const all = await Promise.all(Array.from({ length: 6 }, () => run(lead, ['status', 'no-such-part'], { now })))
    const told = all.filter(({ out }) => /^night /m.test(out))
    assert.equal(told.length, 1)
    const [, short, files] = /^night (\w+): green, (\d+) files\n/.exec(told[0].out)
    assert.ok(version().startsWith(short))
    assert.equal(files, '3')
    assert.ok(all.every(({ code }) => code === 1), 'and the command ends as ever')
  }))

test('a red is told with the landing that broke it, the next night too, until it is mended', (t) =>
  toy(t, AWAY, async ({ whole, lead, tax, how, version, clone }) => {
    const price = lead.place('price', 'builder', 'price')
    price.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
    price.fine('land', 'the same rate', '--no-guesses')
    const broke = version()
    tax.change('src/tax.ts', '/ 100', '/ (10 * 10)')
    tax.fine('land', 'the same tax', '--no-guesses')
    how({ red: { [PRICE]: 'a price is two for each hour' } })
    for (const day of [0, 1]) {
      const said = await whole(ONE + day * 24 * HOUR)
      assert.match(said, /^night \w+: RED/)
      assert.doesNotMatch(said, /green/)
      const lines = said.split('\n').filter((line) => line.includes('.test.ts'))
      assert.equal(lines.length, 1, said)
      assert.ok(lines[0].includes(PRICE))
      const named = /broken by (\w+)/.exec(lines[0])?.[1]
      assert.ok(named && clone.git('rev-parse', named) === broke, `${lines[0]}: it was ${broke}`)
      assert.ok(!lines[0].includes(version().slice(0, 7)), 'and not the other landing')
    }
    price.fine('take')
    price.change('src/rate.ts', 'RATE = 1 + 1', 'RATE = 2')
    price.fine('land', 'the rate for every system', '--no-guesses')
    how()
    assert.match(await whole(ONE + 48 * HOUR), /^night \w+: green, 3 files/)
  }))

test('a promise that waits until its part is built is no red of the night', (t) =>
  toy(t, AWAY, async ({ whole, lead, how }) => {
    const writer = lead.place('writer', 'promises', 'price')
    writer.write('promises/price/nine.test.ts', "import { expect, it } from 'vitest'\nimport { price } from '../../src/price'\nit('four hours are nine', () => { expect(price(4)).toBe(9) })\n")
    writer.fine('land', 'nine', '--until-built', 'nine is new')
    how({ red: { 'promises/price/nine.test.ts': 'four hours are nine' } })
    assert.match(await whole(ONE), /^night \w+: green, 4 files/)
    how({ red: { 'promises/price/nine.test.ts': 'something else' } })
    assert.match(await whole(ONE + 24 * HOUR), /^night \w+: RED[^]*nine\.test\.ts/, 'another promise of that file is')
  }))

// ---- 7 and 8, what it means for a landing

/** With `trains` somebody of another part lands a wrong rate: on this computer the price is red from then on. */
async function wrongRate({ lead, set, tax }) {
  lead.fine('settings', set({ ...AWAY, trains: true }))
  const price = lead.place('price', 'builder', 'price')
  tax.change('src/rate.ts', 'RATE = 2', 'RATE = 3')
  tax.fine('land', 'a new rate', '--no-guesses')
  price.fine('take')
  price.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  return price
}

test('a red of the night excuses no landing and stops none', (t) =>
  toy(t, null, async (one) => {
    const { how, whole, tax } = one
    const price = await wrongRate(one)
    const land = () => price.gut('land', 'the same price', '--no-guesses')
    assert.match(land().out, /not green/)
    how({ red: { [PRICE]: 'a price is two for each hour', [TAX]: 'tax is a tenth on top' } })
    assert.match(await whole(ONE), /^night \w+: RED/)
    const after = land()
    assert.equal(after.ok, false, 'still its own to mend')
    assert.match(after.out, /not green|still red/)
    tax.change('src/tax.ts', '/ 100', '/ (10 * 10)')
    assert.match(tax.fine('land', 'the same tax', '--no-guesses'), /landed as/, 'green here, and the red of the other system is only told')
  }))

test('green on the MacBook in the night is no green of this computer', (t) =>
  toy(t, null, async (one) => {
    const { whole, lead, pc, moon } = one
    const price = await wrongRate(one)
    assert.match(await whole(ONE), /^night \w+: green, 3 files/)
    assert.match(price.gut('land', 'the same price', '--no-guesses').out, /not green|still red/)
    writeFileSync(moon('pc'), '')
    const fresh = lead.place('fresh', 'lead')
    assert.match(fresh.gut('try', '--all').out, /not green/)
    assert.ok(pc().filter((line) => line.startsWith('ended')).length >= 3, 'all of it is asked here')
  }))
