process.env.GUT_SLOWEST = '0' // these are older than the second from which the slowest files are told
// The attack on BUILD-367: each of these stands for a wrong version that kept every promise of says.test.mjs and told
// something that is not true, or went silent. The names it uses (GUT_MINUTE, the words) are fixed there.
//
// Settled here, for the lead to overrule:
//   - The slowest files are those that ran in this very try or landing. One that was green here before and was not asked
//     again cost nothing now.
//   - A number of promises is told only where it is known. times.json of an older gut knows milliseconds and no number.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
const progress = (out) => linesOf(out).filter((line) => /\b\d+ of \d+ files\b/.test(line) && !/^(ok|NO) /.test(line))
const longLine = (out) => linesOf(out).find((line) => /\bbackground\b/.test(line))

/** Loaded into gut itself and into nothing it starts: its clock stands so many milliseconds back, as long as `file` is there. */
function clockBack(lead, ms, file) {
  const code = join(lead.base, 'clock.mjs')
  writeFileSync(file, '')
  writeFileSync(code, `import { existsSync } from 'node:fs'
if (/gut\\.mjs$/.test(process.argv[1] ?? '')) {
  const Real = Date
  const back = () => (existsSync(${JSON.stringify(file)}) ? ${ms} : 0)
  globalThis.Date = class extends Real {
    constructor(...args) { args.length > 0 ? super(...args) : super(Real.now() - back()) }
    static now() { return Real.now() - back() }
  }
}
`)
  return { NODE_OPTIONS: `--import=${pathToFileURL(code).href}` }
}

test('a landing that waits for the types or for what puts a check right says so again and again', LIMIT, async (t) => {
  const lead = toy(t)
  const gate = lead.gate('mend')
  const [check, mend] = ['check', 'mends'].map((name) => join(lead.base, `${name}.mjs`))
  writeFileSync(check, "import { readFileSync } from 'node:fs'\nprocess.exit(process.argv.slice(2).every((f) => readFileSync(f, 'utf8').includes('// tidy')) ? 0 : 1)\n")
  writeFileSync(mend, `import { appendFileSync, existsSync, writeFileSync } from 'node:fs'\n${gate.code}\nfor (const f of process.argv.slice(2)) appendFileSync(f, '// tidy\\n')\n`)
  lead.set({ types: 'tsconfig.json', checks: [{ name: 'tidy', run: [check], mend: [mend], files: '\\.ts$' }] })
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  // No compiler starts and ends within fifty milliseconds.
  const run = lead.start(['land', 'the rate'], { env: { GUT_MINUTE: '50' } })
  await until(() => gate.isIn() || run.over, () => `the mend in\n${run.out()}`)
  const said = (word) => run.lines().filter((line) => word.test(line) && !/^(ok|NO|--) /.test(line)).length
  const before = said(/tidy|mend|put.* right/i)
  await until(() => said(/tidy|mend|put.* right/i) >= before + 2 || run.over, 'two lines while a check is put right', 10_000).catch(() => {})
  const during = said(/tidy|mend|put.* right/i) - before
  gate.open()
  const { ok, out } = await run.ended
  assert.ok(ok, out)
  assert.ok(during >= 2, `silent while a check was put right:\n${out}`)
  assert.ok(said(/\btypes\b/) >= 1, `silent while the types were asked:\n${out}`)
})

test('a run that ends within a minute says nothing of how many files have answered so far', LIMIT, async (t) => {
  const lead = toy(t)
  for (let n = 0; n < 6; n++) lead.write(P(`quick-${n}`), fine(`quick ${n}`))
  const began = Date.now()
  const out = await lead.green(['try'])
  assert.ok(progress(out).length <= (Date.now() - began) / 60_000, out)
})

test('what will take long is told of what is asked now, and not of what was green or answered before', LIMIT, async (t) => {
  const lead = toy(t)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  const slow = () => lead.usual({ [P('price')]: 1_000_000, [TAX]: 1000 })
  await lead.green(['try'])
  lead.change('src/tax.ts', 'sum + (', '0 + sum + (')
  slow()
  // The price was green here a moment ago, and the tax does not reach it.
  const again = await lead.green(['try'])
  assert.match(again, /green here before/)
  assert.equal(longLine(again), undefined, again)
  await lead.green(['each'])
  slow()
  const each = await lead.green(['each'])
  assert.match(each, /answered before/)
  assert.equal(longLine(each), undefined, each)
})

test('the number of promises in the line of a long run counts those that were red, and is no guess where nobody wrote it down', LIMIT, async (t) => {
  const lead = toy(t)
  const bread = (oats) => lead.write(P('bread'), `${fine('rye', 'wheat')}it('oats', () => { expect(price(4)).toBe(${oats}) })\n`)
  const told = (out) => {
    const line = longLine(out)
    assert.ok(line, `nothing sends this to the background:\n${out}`)
    return line
  }
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  bread(9)
  await lead.red(['try'])
  bread(8)
  lead.usual({ [P('price')]: 1_000_000, [P('bread')]: 1_000_000 })
  // Two were right and one was not; the price was green here before.
  assert.match(told(await lead.green(['try'])), /\b3 promises\b/)
  const times = join(lead.clone.root, '.git', 'gut', 'times.json')
  writeFileSync(times, JSON.stringify({ [P('price')]: { ms: 1_000_000 }, [P('bread')]: { ms: 1_000_000 } }))
  const line = told(await lead.green(['try', '--again']))
  assert.doesNotMatch(line, /undefined|null|NaN/)
  const number = /(at least )?\b(\d+) promises\b/.exec(line)
  assert.ok(!number || number[1] || number[2] === '4', line)
})

test('the slowest files are those that ran now, each with the seconds it took now, also one that was asked before the others', LIMIT, async (t) => {
  const lead = toy(t)
  /** { name: seconds } behind the word "slowest". */
  const slowest = (out) => {
    const at = out.search(/\bslowest\b/)
    assert.ok(at >= 0, `nothing of the slowest in\n${out}`)
    return Object.fromEntries([...out.slice(at).matchAll(/([\w-]+)\.test\.ts\D{0,12}?(\d+(?:\.\d+)?) ?s\b/g)].map(([, name, seconds]) => [name, Number(seconds)]))
  }
  lead.write(P('early'), sleeps('sleeps', 1500))
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  // What changed itself is asked first, before a long run of the others.
  lead.usual({ [P('price')]: 100_000, [P('early')]: 100 })
  const landed = await lead.green(['land', 'the rate', '--again'])
  assert.match(landed, /most likely red/)
  const found = slowest(landed)
  assert.deepEqual(Object.keys(found).sort(), ['early', 'price'], landed)
  assert.ok(found.early >= 1.4 && found.early < 60 && found.price < 60, landed)

  lead.write(P('late'), sleeps('sleeps too', 1500))
  await lead.green(['try'])
  lead.change('src/tax.ts', 'sum + (', '0 + sum + (')
  const next = await lead.green(['try'])
  assert.match(next, /green here before/)
  assert.deepEqual(Object.keys(slowest(next)), ['tax'], next)
})

test('who holds the place is named by its folder and since it has the place, also when it waited long for it in a folder below', LIMIT, async (t) => {
  const lead = toy(t)
  const [baker, miller] = ['baker', 'miller'].map((name) => lead.place(name, 'lead'))
  const [one, two] = ['one', 'two'].map((name) => lead.gate(name))
  lead.set({ slots: 1 })
  lead.usual({ [TAX]: 300_000 })
  const first = lead.start(['slot', '--', one.program], { root: baker.root })
  await until(() => one.isIn() || first.over, () => `baker in\n${first.out()}`)
  // Miller came three hours ago, and gets the place now.
  const ago = join(lead.base, 'three hours ago')
  const second = lead.start(['slot', '--', two.program], { root: join(miller.root, 'src'), env: clockBack(lead, 3 * 3600e3, ago) })
  await until(() => /wait/.test(second.out()) || second.over, () => `miller waits in\n${second.out()}`)
  rmSync(ago)
  one.open()
  await until(() => two.isIn() || second.over, () => `miller has the place in\n${second.out()}`)
  lead.change('src/tax.ts', 'sum + (', '0 + sum + (')
  const run = lead.start(['try'])
  const line = () => run.lines().find((one) => /wait/i.test(one) && /\bslot\b/.test(one))
  await until(() => line() || run.over, () => `who holds the place in\n${run.out()}`, 20_000)
  const words = line()
  two.open()
  for (const one of [first, second, run]) assert.ok((await one.ended).ok, one.out())
  assert.match(words, /miller/)
  const clock = /\b(\d{1,2}):(\d{2})\b/.exec(words.replaceAll(miller.root, ''))
  if (!clock) return assert.match(words.replaceAll(miller.root, ''), /\b\d+ ?(s|min)\b/)
  const now = new Date()
  const late = (now.getHours() * 60 + now.getMinutes() - Number(clock[1]) * 60 - Number(clock[2]) + 1440) % 1440
  assert.ok(late <= 30, `since now and not since three hours ago: ${words}`)
})

test('a refusal that no other folder would mend prints no command for one', LIMIT, async (t) => {
  const lead = toy(t)
  const builder = lead.place('builder', 'builder', 'price')
  builder.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  for (const [who, args] of [[builder, ['land']], [builder, ['land', 'why']], [builder, ['quick', 'no such file']], [lead, ['drop', builder.root]]])
    assert.doesNotMatch(await lead.red(args, {}, who.root), /gut place /, args.join(' '))
})
