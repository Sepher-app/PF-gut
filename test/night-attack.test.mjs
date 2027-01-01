// What wrong versions of the night got past its other promises (BUILD-370): each stands here because one of them kept all
// of night.test.mjs, night-more.test.mjs and left-to-the-night.test.mjs, or because the code as it was did not keep it.
// "Ahead" is months here: a record dated up to a day ahead may still count, as other promises mix times of one day.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { sweep } from '../lib/sweep.mjs'
import { bin, startedToy } from './toy.mjs'

const MINUTE = 60e3
const HOUR = 60 * MINUTE
/** One o'clock in the night. The toys begin, and so are wholly green, 21 hours before. */
const ONE = Date.UTC(2026, 2, 11, 1)
process.env.TZ = 'UTC'
process.env.GUT_NOW = String(ONE - 21 * HOUR)
process.env.GUT_NO_SWEEP = '1'
for (const name of ['GUT_NIGHT_WAIT', 'GUT_NIGHT_AIR', 'GUT_HELD', 'AIR_EACH']) delete process.env[name]

const PRICE = 'promises/price/price.test.ts'
const TAX = 'promises/tax/tax.test.ts'
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
async function until(what, isThere) {
  for (const end = Date.now() + 90e3; !(await isThere()); await rest(50)) assert.ok(Date.now() < end, `never came: ${what}`)
}
const lives = (pid) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}
let before = new Set()
/** The folders of nights that came since this toy was made. */
const nights = () => readdirSync(tmpdir()).filter((name) => name.startsWith('gut-night-') && !before.has(name))

/**
 * A project due for its night at ONE, whose other system is `moon`: the body of a program that has files, say, note, rest,
 * at and isCall (the how manieth call it is, from 1). In what comes back:
 * run(args, now, env, root): a gut command, the lead's where nothing else is said. whole(now): one that waits for its night.
 */
function toy(t, moon, settings = {}, far = {}) {
  // Before the toy takes its folder away, which it does in the order of these.
  let end = async () => {}
  t.after(() => end())
  before = new Set()
  before = new Set(nights())
  const lead = startedToy(t)
  const { base } = lead
  const at = (name) => join(base, name)
  writeFileSync(at('moon.mjs'), `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
const at = (name) => join(${JSON.stringify(base)}, name)
const files = process.argv.slice(2)
if (process.env.AIR_EACH !== '1') { console.log('nobody asked for lines'); process.exit(75) }
const note = (one) => appendFileSync(at('log'), JSON.stringify(one) + '\\n')
const say = (file, failed = []) => console.log(JSON.stringify({ file, passed: 1, failed }))
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
const go = async () => { while (!existsSync(at('go'))) { if (existsSync(at('stop'))) process.exit(70); await rest(25) } }
note({ files, pid: process.pid, parent: process.ppid })
const isCall = readFileSync(at('log'), 'utf8').trim().split('\\n').length
${moon}
`)
  const file = at('gut.json')
  const first = JSON.parse(readFileSync(file, 'utf8'))
  const set = (more) => {
    writeFileSync(file, JSON.stringify({ ...first, night: true, far: { name: 'Moon', run: [at('moon.mjs')], parts: [], most: 2, minutes: 5, ...far }, ...more }))
    return file
  }
  lead.fine('settings', set(settings))
  const run = (args, now = ONE, env = {}, root = lead.root, more = {}) =>
    new Promise((done) => {
      const child = spawn(process.execPath, [bin, ...args], { cwd: root, env: { ...process.env, GUT_SLOTS: at('slots'), GUT_MOST: '0', GUT_OWN: '1', GUT_NOW: String(now), ...env }, ...more })
      let out = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (piece) => (out += piece))
      child.on('close', (code) => done({ code, out, pid: child.pid }))
    })
  end = async () => {
    writeFileSync(at('stop'), '')
    for (let n = 0; n < 200 && calls().some(({ pid }) => lives(pid)); n++) await rest(50)
    for (let n = 0; n < 200 && calls().some(({ parent }) => lives(parent)); n++) await rest(50)
  }
  const calls = () => (existsSync(at('log')) ? readFileSync(at('log'), 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [])
  const store = (name) => join(lead.clone.root, '.git', 'gut', name)
  const whole = (now = ONE, env = {}) => run(['status'], now, { GUT_NIGHT_WAIT: '1', ...env })
  /** Whether a command at this time starts the night. */
  const starts = async (now, env) => {
    const before = calls().length
    await whole(now, env)
    return calls().length > before
  }
  /** What the lead's next command says of the night. */
  const told = async (now) => /^night [^]*?(?=^(?:done|\d+ of) )/m.exec((await run(['status'], now)).out)?.[0] ?? ''
  /** A green try of everything that starts no night itself. */
  const tried = async (now) => {
    lead.fine('settings', set({ night: false }))
    const { code, out } = await run(['try', '--all', '--again'], now)
    assert.equal(code, 0, out)
    lead.fine('settings', set(settings))
  }
  const version = () => lead.clone.git('rev-parse', 'day')
  return { lead, at, run, calls, store, whole, starts, told, set, tried, version }
}
const GREEN = 'for (const file of files) say(file)'
const askedOf = (calls) => calls.flatMap(({ files }) => files)

// ---- when

// On the lead's word, 1 January 2027: a green gut try --all stood for a night here, and it puts none off any more.
test('a night begun before one o\'clock is none of this night, one begun since is, and no gut try --all stands for one', async (t) => {
  const { starts, tried } = toy(t, GREEN)
  assert.equal(await starts(ONE - 2 * HOUR), false, 'the project began that day, which stands for its night')
  assert.equal(await starts(ONE), true, 'that was before one')
  assert.equal(await starts(ONE + 1), false, 'the last began at one')
  assert.equal(await starts(ONE + 24 * HOUR - 1), false)
  await tried(ONE + 24 * HOUR)
  assert.equal(await starts(ONE + 24 * HOUR + 1), true, 'all was tried green at one, but not by a night')
})

test('where the clock is changed for summer and for winter, each day has its night, once', async (t) => {
  const { starts } = toy(t, GREEN)
  const london = { TZ: 'Europe/London' }
  const at = (...time) => Date.UTC(2026, ...time)
  assert.equal(await starts(at(2, 28, 14), london), true, 'the afternoon before')
  assert.equal(await starts(at(2, 29, 0, 59), london), false, 'a minute to one')
  assert.equal(await starts(at(2, 29, 1), london), true, 'two o\'clock: that night has no one o\'clock')
  assert.equal(await starts(at(2, 29, 23, 59), london), false, 'a minute to one of the next')
  assert.equal(await starts(at(2, 30, 0), london), true)
  assert.equal(await starts(at(9, 24, 14), london), true, 'the afternoon before winter time')
  assert.equal(await starts(at(9, 25, 0, 5), london), true, 'five past one')
  assert.equal(await starts(at(9, 25, 1, 10), london), false, 'ten past one for the second time')
  assert.equal(await starts(at(9, 26, 0, 59), london), false)
  assert.equal(await starts(at(9, 26, 1), london), true)
})

test('a whole answer written down while the clock was ahead stops no night once it is right again', async (t) => {
  const { starts } = toy(t, GREEN)
  assert.equal(await starts(ONE + 90 * 24 * HOUR), true)
  assert.equal(await starts(ONE + 24 * HOUR), true)
})

test('a night that failed while the clock was ahead holds up no later one once it is right again', async (t) => {
  const { starts } = toy(t, "console.log('the MacBook does not answer'); process.exit(75)")
  assert.equal(await starts(ONE + 90 * 24 * HOUR), true)
  assert.equal(await starts(ONE + 24 * HOUR), true)
})

test('a green try of an older version is no whole answer for what has landed since', async (t) => {
  const { lead, tried, starts } = toy(t, GREEN)
  const price = lead.place('price', 'builder', 'price')
  price.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  price.fine('land', 'the same rate', '--no-guesses')
  await tried(ONE)
  assert.equal(await starts(ONE + MINUTE), true, 'nobody has asked the newest version')
})

test('a night that was killed is not started again within the hour', async (t) => {
  const { run, calls, starts, at } = toy(t, `process.stdin.resume().on('end', () => process.exit(75))\nawait go()\n${GREEN}\nprocess.exit(0)`)
  await run(['status'])
  await until('the call', () => calls().length === 1)
  process.kill(calls()[0].parent, 'SIGKILL')
  await until('the program has ended', () => !lives(calls()[0].pid))
  writeFileSync(at('go'), '')
  assert.equal(await starts(ONE + 59 * MINUTE), false)
  assert.equal(await starts(ONE + 61 * MINUTE), true)
})

test('a lock left by a night that is gone, whose number another program has now, holds up no night', async (t) => {
  const { store, starts } = toy(t, GREEN)
  writeFileSync(store('night.lock'), `${process.pid}\n`)
  const old = new Date(Date.now() - 6 * MINUTE)
  utimesSync(store('night.lock'), old, old)
  assert.equal(await starts(ONE), true)
})

// ---- beside whom

test('a night goes on when the shell of the command that started it is ended with all that is in it', { skip: process.platform === 'win32' && 'by hand there' }, async (t) => {
  const { run, calls, at, told } = toy(t, `await go()\n${GREEN}`)
  const { pid } = await run(['status'], ONE, {}, undefined, { detached: true })
  await until('the call', () => calls().length === 1)
  try {
    process.kill(-pid, 'SIGKILL')
  } catch (error) {
    assert.equal(error.code, 'ESRCH') // nobody is left in it
  }
  writeFileSync(at('go'), '')
  let said = ''
  await until('its answer', async () => (said ||= await told(ONE + MINUTE)))
  assert.match(said, /^night \w+: green, 2 files/)
})

test('a night that started beside a command does not stand in the folder of that command', { skip: process.platform !== 'linux' && 'only Linux tells where a process stands' }, async (t) => {
  const { run, calls, at, lead } = toy(t, `await go()\n${GREEN}`)
  await run(['status'])
  await until('the call', () => calls().length === 1)
  const stands = readlinkSync(`/proc/${calls()[0].parent}/cwd`)
  writeFileSync(at('go'), '')
  assert.ok(!stands.startsWith(lead.base), stands)
  await until('the night has ended', () => nights().length === 0)
})

test('the folder of a night that runs for long is not swept away under it', async (t) => {
  const { run, calls, at } = toy(t, `await go()\n${GREEN}`)
  await run(['status'])
  await until('the call', () => calls().length === 1)
  const [name] = nights()
  const long = new Date(Date.now() - 8 * HOUR)
  const age = (path) => {
    const about = lstatSync(path)
    if (about.isSymbolicLink()) return
    if (about.isDirectory()) for (const one of readdirSync(path)) age(join(path, one))
    utimesSync(path, long, long)
  }
  age(join(tmpdir(), name))
  await until('a sign of life', () => lstatSync(join(tmpdir(), name)).mtimeMs > long.getTime() + HOUR)
  sweep(tmpdir(), [], Date.now())
  assert.deepEqual(nights(), [name])
  writeFileSync(at('go'), '')
  await until('the night has ended', () => nights().length === 0)
})

test('a night that lost its place to another one writes down nothing more', async (t) => {
  const { run, calls, at, store, told } = toy(t, `await go()\n${GREEN}`)
  const before = readFileSync(store('night.json'), 'utf8')
  await run(['status'])
  await until('the call', () => calls().length === 1)
  writeFileSync(store('night.lock'), `${process.pid}\n`)
  writeFileSync(at('go'), '')
  await until('it has ended', () => !lives(calls()[0].parent))
  assert.equal(readFileSync(store('night.json'), 'utf8'), before)
  assert.equal(await told(ONE + MINUTE), '')
  assert.equal(readFileSync(store('night.lock'), 'utf8'), `${process.pid}\n`, 'and the lock of the other one stands')
})

test('gut night beside one that is at work says so, asks nothing and is not taken for green', async (t) => {
  const { run, calls, at } = toy(t, `await go()\n${GREEN}`)
  await run(['status'])
  await until('the call', () => calls().length === 1)
  const { code, out } = await run(['night'])
  assert.equal(code, 1)
  assert.match(out, /at work already/)
  assert.doesNotMatch(out, /green/)
  assert.equal(calls().length, 1)
  writeFileSync(at('go'), '')
  await until('the night has ended', () => nights().length === 0)
})

// ---- where

test('a night that waits for its place on this computer starts nothing here any more once the settings say away', async (t) => {
  const { at, run, set, lead, calls } = toy(t, GREEN, { nightOn: 'here' })
  const ran = at('ran')
  for (const file of [PRICE, TAX]) lead.write(file, `import { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(ran)}, 'ran')\n${lead.read(file)}`)
  lead.fine('land', 'promises that leave a mark', '--no-guesses')
  assert.ok(existsSync(ran))
  rmSync(ran)
  rmSync(at('slots'), { recursive: true, force: true })
  mkdirSync(at('slots'))
  const hold = () => writeFileSync(at('slots/held'), JSON.stringify({ pid: process.pid, token: 'of the test', why: 'a whole Check', since: ONE }))
  hold()
  const beat = setInterval(hold, 200)
  try {
    await run(['status'])
    await until('its folder', () => nights().some((name) => existsSync(join(tmpdir(), name, 'place', 'node_modules', 'vitest'))))
    await rest(3000)
    lead.fine('settings', set({ nightOn: 'away' }))
  } finally {
    clearInterval(beat)
  }
  rmSync(at('slots/held'))
  await until('the night has ended', () => nights().length === 0)
  assert.equal(existsSync(ran), false, 'a test ran here')
  assert.ok(calls().length <= 1)
})

test('a mark of the MacBook that somebody left long ago holds up no night', async (t) => {
  const { at, run, told } = toy(t, GREEN)
  mkdirSync(at('slots'), { recursive: true })
  const mark = at(`slots/away-${process.pid}`)
  writeFileSync(mark, `${process.pid}\n`)
  const old = new Date(Date.now() - 3 * HOUR)
  utimesSync(mark, old, old)
  await run(['status'])
  let said = ''
  await until('its answer', async () => (said ||= await told(ONE + MINUTE)))
  assert.match(said, /^night \w+: green/)
})

// ---- what it hears

test('an answer that comes in pieces, and a last one without an end of line, are heard whole', async (t) => {
  const { whole, told, calls } = toy(t, `for (const [n, file] of files.entries()) {
  const line = JSON.stringify({ file, passed: 1, failed: n === 0 ? [{ name: 'a pr\\u00eece', error: 'no' }] : [] })
  for (const piece of [line.slice(0, 9), line.slice(9, 30), line.slice(30)]) { process.stdout.write(piece); await rest(150) }
  if (n === 0) process.stdout.write('\\n')
}
process.exitCode = 1`)
  await whole()
  const said = await told(ONE + MINUTE)
  assert.match(said, /^night \w+: RED, 1 promises in 2 files/)
  assert.match(said, /a pr\u00eece/)
  assert.equal(calls().length, 1)
})

test('a program that ends and leaves another one with its output open is waited for no longer', async (t) => {
  const { whole, told, at } = toy(t, `${GREEN}
const child = spawn(process.execPath, ['-e', 'const until = Date.now() + 150e3; setInterval(() => (Date.now() > until || require("fs").existsSync(process.argv[1])) && process.exit(), 100)', at('stop')], { stdio: 'inherit', detached: true })
writeFileSync(at('left'), String(child.pid))
child.unref()`)
  await whole()
  assert.match(await told(ONE + MINUTE), /^night \w+: green/)
  assert.ok(lives(Number(readFileSync(at('left'), 'utf8'))), 'it is still there')
})

test('a line that cannot be read is no answer: the night is not finished, names the file and asks it again', async (t) => {
  const { whole, told, at, calls } = toy(t, `say(files[0])
if (files.length > 1) console.log(readFileSync(at('line'), 'utf8').replace('FILE', files[1]))`)
  let now = ONE
  for (const line of ['{"file": "FILE", "passed": 1}', '{"file": "FILE", "passed": 1, "failed": "none"}', '{"file": "FILE", "failed": []}', '{"file": "FILE", "passed": "all", "failed": []}', '{"file": "FILE", "passed": 1, "failed": [', ' ok FILE 3 tests']) {
    writeFileSync(at('line'), line)
    const count = calls().length
    await whole(now)
    const said = await told(now + MINUTE)
    assert.match(said, /^night \w+: not finished/, line)
    assert.doesNotMatch(said, /green/)
    assert.ok(said.includes(calls().at(-1).files.at(-1).replace('promises/', '')), said)
    await whole(now + 2 * HOUR)
    assert.match(await told(now + 2 * HOUR + MINUTE), /^night \w+: green/)
    assert.deepEqual(calls().slice(count + 1).map(({ files }) => files.length), [1])
    now += 24 * HOUR
  }
})

/** As Vitest says an error outside every test. */
const LOOSE = "console.log('⎯⎯⎯⎯ Unhandled Errors ⎯⎯⎯⎯\\n\\nVitest caught 1 unhandled error during the test run.\\n⎯⎯⎯⎯ Unhandled Rejection ⎯⎯⎯⎯⎯\\nError: nobody caught this')"
for (const [how, end, minutes] of [
  ['the line broke', "await rest(300); console.log('the line to the MacBook broke'); process.exit(255)"],
  ['its time was over', 'await rest(60_000)', 0.05],
  // Changed on the lead's word, 1 January 2027: the night never breaks off a call of its own to let somebody through.
  ['somebody else wanted the MacBook', "writeFileSync(at('wanted'), ''); await rest(300); files.forEach((file) => say(file)); console.log('MacBook: RED'); process.exit(1)"],
  ['one file had no answer', "console.log('MacBook: RED'); process.exit(1)"],
])
  test(`an error outside every test is not lost where ${how}: what ran beside it is asked again, or the night is not green`, async (t) => {
    const { at, whole, told, calls } = toy(t, `process.stdin.resume().on('end', () => process.exit(75))
if (isCall === 1) {
  ${LOOSE}
  ${how.startsWith('somebody') ? '' : 'say(files[0])'}
  ${end}
}
${GREEN}
process.exit(0)`, {}, { minutes: minutes ?? 5 })
    mkdirSync(at('slots'), { recursive: true })
    const mark = at(`slots/away-${process.pid}`)
    const other = setInterval(() => {
      if (existsSync(at('wanted')) && !existsSync(at('came'))) {
        writeFileSync(at('came'), '')
        writeFileSync(mark, `${process.pid}\n`)
        setTimeout(() => rmSync(mark, { force: true }), 3000)
      }
    }, 20)
    try {
      await whole()
    } finally {
      clearInterval(other)
    }
    let said = await told(ONE + MINUTE)
    if (/not finished/.test(said)) {
      await whole(ONE + 2 * HOUR)
      said = await told(ONE + 2 * HOUR + MINUTE)
    }
    assert.notEqual(said, '')
    const [first] = calls()[0].files
    if (/green/.test(said)) assert.equal(askedOf(calls()).filter((file) => file === first).length, 2, `${first} was asked once, beside an error, and is told as green`)
  })

test('an error outside every test is told too where a promise that waits for its part is red in the same call', async (t) => {
  const { lead, whole, told } = toy(t, `for (const file of files) say(file, file.includes('nine') ? [{ name: 'four hours are nine', error: 'expected 8 to be 9' }] : [])
if (files.some((file) => file.includes('nine'))) { ${LOOSE}; console.log('MacBook: RED'); process.exit(1) }`)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/nine.test.ts', "import { expect, it } from 'vitest'\nimport { price } from '../../src/price'\nit('four hours are nine', () => { expect(price(4)).toBe(9) })\n")
  writer.fine('land', 'nine', '--until-built', 'nine is new')
  await whole()
  const said = await told(ONE + MINUTE)
  assert.match(said, /^night /)
  assert.doesNotMatch(said, /green/)
})

// ---- what it says, and to whom

test('the answer is told in no folder but the lead\'s: not to a reader, an attacker, a writer, nor beside every folder', async (t) => {
  const { lead, run, whole, told } = toy(t, GREEN)
  const places = ['reader', 'attacker', 'promises', 'builder'].map((role) => lead.place(role, role, 'price'))
  await whole()
  for (const { root } of [...places, lead.clone]) assert.doesNotMatch((await run(['status'], ONE + MINUTE, {}, root)).out, /^night /m, root)
  assert.match(await told(ONE + MINUTE), /^night \w+: green/)
})

test('what gut night said by hand is not told again by the next command', async (t) => {
  const { run, told, at } = toy(t, `if (!existsSync(at('on'))) { console.log('the MacBook does not answer'); process.exit(75) }\n${GREEN}`)
  assert.match((await run(['night'])).out, /^night \w+: not finished/m)
  assert.equal(await told(ONE + MINUTE), '')
  writeFileSync(at('on'), '')
  assert.match((await run(['night'])).out, /^night \w+: green/m)
  assert.equal(await told(ONE + MINUTE), '')
})

// Changed on the lead's word, 1 January 2027: a landing sets AIR_EACH=1 too now (BUILD-375), so the Moon is off while these two land.
test('a file that is red on the other system stays owed to it, and one that is green there does not', async (t) => {
  const { lead, run, whole } = toy(t, `if (existsSync(at('off'))) process.exit(75)
for (const file of files) say(file, existsSync(at('red')) && file === '${PRICE}' ? [{ name: 'a price', error: 'no' }] : [])
process.exitCode = existsSync(at('red')) && files.includes('${PRICE}') ? 1 : 0`, {}, { parts: ['price', 'tax'] })
  writeFileSync(lead.base + '/off', '')
  for (const [part, from, to] of [['price', 'return sum\n', 'return 0 + sum\n'], ['tax', '/ 100', '/ (10 * 10)']]) {
    const place = lead.place(part, 'builder', part)
    place.change(`src/${part}.ts`, from, to)
    assert.match(place.fine('land', part, '--no-guesses'), /never asked on Moon|not asked/)
  }
  const owed = async (now) => Number(/(\d+) promise files were never asked on Moon/.exec((await run(['status'], now)).out)?.[1] ?? 0)
  assert.equal(await owed(ONE - 1), 2)
  rmSync(lead.base + '/off')
  writeFileSync(lead.base + '/red', '')
  await whole()
  assert.equal(await owed(ONE + MINUTE), 1)
  rmSync(lead.base + '/red')
  await whole(ONE + 24 * HOUR)
  assert.equal(await owed(ONE + 24 * HOUR + MINUTE), 0)
})

test('what landed while a night ran is named by the next one as what broke it', async (t) => {
  const { lead, run, whole, told, calls, at, version } = toy(t, `await go()
for (const file of files) say(file, existsSync(at('red')) && file === '${PRICE}' ? [{ name: 'a price', error: 'no' }] : [])
process.exitCode = existsSync(at('red')) ? 1 : 0`)
  await run(['status'])
  await until('the call', () => calls().length === 1)
  const price = lead.place('price', 'builder', 'price')
  price.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  price.fine('land', 'the same rate', '--no-guesses')
  writeFileSync(at('go'), '')
  await until('the night has ended', () => nights().length === 0)
  assert.match(await told(ONE + MINUTE), /^night \w+: green/)
  writeFileSync(at('red'), '')
  await whole(ONE + 24 * HOUR)
  const named = /broken by (\w+)/.exec(await told(ONE + 24 * HOUR + MINUTE))?.[1]
  assert.ok(named && version().startsWith(named), String(named))
})
