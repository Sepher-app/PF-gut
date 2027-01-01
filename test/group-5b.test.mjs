// Group 5b of package 158: no time lost and no silence. What must be true stands in docs/package-158-rules.md, "Group 5", 7 to 13.
//
// Names and words the builder takes from here:
//   when: 'land'      in a check of the settings: asked by gut land alone; try and quick say its name and "not asked" in one line
//   gut status        a part whose settings give no hidden tests (exam) has five steps, and no line for a sixth
//   GUT_STOP_QUIET, GUT_SLOWEST and GUT_MINUTE are those of today, and hold for gut faults and gut quick too
// Everything else may be worded freely; only the facts are looked for.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { bin, makeToy, startedToy } from './toy.mjs'

const LIMIT = { timeout: 120_000 }
const rest = (ms) => new Promise((done) => setTimeout(done, ms))

/** Ends a program at once, with no moment to clear up; what it started on Windows goes too. */
function kill(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'])
  else child.kill('SIGKILL')
}

/** The lead's folder of a toy, with a gut that can be given an environment and be killed. */
function toy(t, lead = startedToy(t)) {
  const running = new Set()
  t.after(async () => {
    running.forEach(kill)
    for (let n = 0; n < 100 && running.size > 0; n++) await rest(50)
  })
  const log = join(lead.base, 'asked.txt')
  return Object.assign(lead, {
    log,
    lines: () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []),
    times: (line) => lead.lines().filter((one) => one === line).length,
    /** killAt: words after which it is killed. most: milliseconds after which it is killed all the same. env: takes the place of all when it is a whole one. */
    run(args, { env = {}, killAt, most = 60_000 } = {}) {
      const child = spawn(process.execPath, [bin, ...args], { cwd: lead.root, env: { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', ...env } })
      running.add(child)
      let out = ''
      let isKilled = false
      let isOver = false
      const end = () => ((isKilled = true), kill(child))
      const late = setTimeout(() => ((isOver = true), end()), most)
      for (const stream of [child.stdout, child.stderr])
        stream.on('data', (data) => {
          out += data
          // A moment more, as a file may be written down just after it was counted.
          if (killAt?.test(out) && !isKilled) (isKilled = true), setTimeout(end, 1000)
        })
      return new Promise((done) => child.on('close', (code) => (clearTimeout(late), running.delete(child), done({ ok: code === 0, out, isOver }))))
    },
    set(more) {
      const file = join(lead.base, 'gut.json')
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...more }))
      lead.fine('settings', file)
    },
    program(name, text) {
      writeFileSync(join(lead.base, name), text)
      return join(lead.base, name)
    },
    /** A file of promises that writes `name` down each time it is asked. */
    promise(name, { first = '', body = '' } = {}) {
      lead.write(`promises/price/${name}.test.ts`, `import { appendFileSync, existsSync } from 'node:fs'
import { expect, it } from 'vitest'
${first}
it('the promise ${name}', async () => { appendFileSync(${JSON.stringify(log)}, '${name}\\n'); ${body} }, 50_000)
`)
    },
  })
}

/** Holds a promise open until the file is there. */
const untilThere = (file) => `while (!existsSync(${JSON.stringify(file)})) await new Promise((done) => setTimeout(done, 50))`

// ---- 7

/** A rule over the whole tree: three names at most. It writes down that it was asked. */
function withList(t) {
  const lead = toy(t)
  const file = lead.program('names.mjs', `import { appendFileSync, readFileSync } from 'node:fs'
appendFileSync(${JSON.stringify(lead.log)}, 'list\\n')
if (readFileSync('lists/names.txt', 'utf8').trim().split('\\n').length > 2) { console.log('more than two names'); process.exit(1) }
`)
  lead.set({ checks: [{ name: 'the list of names', run: [file], when: 'land' }] })
  return lead
}

test('a check for landings alone is named as not asked by try and quick, and a landing after a green try still asks it', LIMIT, (t) => {
  const lead = withList(t)
  lead.change('src/price.ts', 'hours * RATE', 'RATE * hours')
  for (const words of [['quick', 'price/price'], ['try']])
    assert.ok(lead.fine(...words).split('\n').some((line) => line.includes('the list of names') && /not asked/.test(line)), `gut ${words[0]} does not say that it was not asked`)
  assert.equal(lead.times('list'), 0, 'it was asked before the landing')
  assert.match(lead.fine('land', 'the other way round'), /landed as/)
  assert.ok(lead.times('list') >= 1, 'the landing never asked it')
})

test('a check for landings sees what others landed too, and a red one leaves the branch where it was', LIMIT, (t) => {
  const lead = withList(t)
  const other = lead.place('other', 'lead')
  other.write('lists/names.txt', 'one\ntwo\n')
  other.fine('land', 'a second name')
  // Two names here, and two there: only both together are too many.
  lead.write('lists/names.txt', 'one\nthree\n')
  lead.fine('try')
  const before = lead.clone.git('rev-parse', 'day')
  const no = lead.gut('land', 'a third name')
  assert.equal(no.ok, false, no.out)
  assert.ok(no.out.includes('the list of names'), no.out)
  assert.equal(lead.clone.git('rev-parse', 'day'), before)
})

// ---- 8

test('checks, the rules after a landing and gut slot get the PATH that the promises get, whichever shell started gut', LIMIT, async (t) => {
  const lead = toy(t)
  const show = `import { appendFileSync } from 'node:fs'
const path = Object.entries(process.env).find(([key]) => key.toLowerCase() === 'path')[1]
appendFileSync(${JSON.stringify(lead.log)}, `
  const say = (name) => lead.program(`${name}.mjs`, `${show}'${name} ' + path + '\\n')\n`)
  lead.set({ checks: [{ name: 'a check', run: [say('check')] }], after: [{ name: 'a rule', run: [say('rule')] }] })
  lead.promise('path', { first: show.split('\n')[1], body: `appendFileSync(${JSON.stringify(lead.log)}, 'promise ' + path + '\\n')` })
  // As PowerShell has it: git itself, and not the tools beside it. Elsewhere the caller's own.
  const keys = Object.keys(process.env).filter((key) => key.toLowerCase() === 'path')
  const git = process.platform === 'win32' && join(process.env.ProgramFiles, 'Git', 'cmd')
  const env = git ? { [keys[0]]: [dirname(process.execPath), git, join(process.env.SystemRoot, 'System32')].join(';') } : {}
  const landed = await lead.run(['land', 'a path'], { env })
  assert.ok(landed.ok, landed.out)
  const slot = await lead.run(['slot', '--', say('slot')], { env })
  assert.ok(slot.ok, slot.out)
  const pathOf = (name) => lead.lines().find((line) => line.startsWith(`${name} `))?.slice(name.length + 1)
  assert.ok(pathOf('promise'), 'the promise did not tell its path')
  if (git) assert.match(pathOf('promise'), /\\usr\\bin/i)
  for (const name of ['check', 'rule', 'slot']) assert.equal(pathOf(name), pathOf('promise'), name)
})

// ---- 9

for (const words of [['try'], ['land', 'three loaves']])
  test(`a ${words[0]} that was killed keeps what had answered, and the next one asks only the rest`, LIMIT, async (t) => {
    const lead = toy(t)
    const go = join(lead.base, 'go')
    for (const name of ['one', 'two']) lead.promise(name)
    lead.promise('slow', { body: untilThere(go) })
    const first = await lead.run(words, { env: { GUT_MINUTE: '1000' }, killAt: /2 of 3 files have answered/ })
    assert.match(first.out, /2 of 3 files have answered/)
    writeFileSync(go, '')
    const next = await lead.run(words)
    assert.ok(next.ok, next.out)
    assert.deepEqual(['one', 'two', 'slow'].map(lead.times), [1, 1, 2])
  })

test('a quick run that is out of its minutes keeps what had answered, and the next one asks only the rest', LIMIT, async (t) => {
  const lead = toy(t)
  const go = join(lead.base, 'go')
  lead.promise('one')
  lead.promise('slow', { body: untilThere(go) })
  const first = await lead.run(['quick', 'price/one', 'price/slow', '--late', '0.1'])
  assert.equal(first.ok, false, first.out)
  assert.equal(lead.times('one'), 1)
  writeFileSync(go, '')
  const next = await lead.run(['quick', 'price/one', 'price/slow'])
  assert.ok(next.ok, next.out)
  assert.deepEqual(['one', 'slow'].map(lead.times), [1, 2])
  // That one ended whole: typed again, it asks all of its files again.
  assert.ok((await lead.run(['quick', 'price/one', 'price/slow'])).ok)
  assert.deepEqual(['one', 'slow'].map(lead.times), [2, 3])
})

test('of a killed try nothing counts that was red, or that a change has reached since', LIMIT, async (t) => {
  const lead = toy(t)
  const go = join(lead.base, 'go')
  lead.promise('tells', { first: "import { withTax } from '../../src/tax'", body: 'expect(withTax(100)).toBe(110)' })
  lead.promise('costs', { first: "import { price } from '../../src/price'", body: 'expect(price(10)).toBe(20)' })
  lead.promise('wrong', { body: 'expect(1).toBe(2)' })
  lead.promise('slow', { body: untilThere(go) })
  await lead.run(['try'], { env: { GUT_MINUTE: '1000' }, killAt: /3 of 4 files have answered/ })
  lead.change('src/price.ts', 'hours * RATE', 'hours * RATE + 1')
  writeFileSync(go, '')
  const next = await lead.run(['try'])
  assert.equal(next.ok, false, next.out)
  for (const name of ['costs', 'wrong']) assert.ok(next.out.includes(`promises/price/${name}.test.ts`), `${name} is not told as red:\n${next.out}`)
  assert.deepEqual(['tells', 'costs', 'wrong'].map(lead.times), [1, 2, 2])
})

test('a quick run of one promise by its name makes no green of the others in its file', LIMIT, async (t) => {
  const lead = toy(t)
  lead.write('promises/price/pair.test.ts', "import { expect, it } from 'vitest'\nit('is so', () => {})\nit('is never so', () => { expect(1).toBe(2) })\n")
  lead.fine('quick', 'price/pair', '--only', 'is so')
  const { ok, out } = lead.gut('try')
  assert.equal(ok, false, out)
  assert.match(out, /is never so/)
})

// ---- 10

test('gut faults stops a file that never ends before any fault is planted, and names it', LIMIT, async (t) => {
  const lead = toy(t)
  // It ends by itself should nobody stop it.
  lead.promise('round', { body: 'for (const end = Date.now() + 50_000; Date.now() < end; );' })
  const { ok, out, isOver } = await lead.run(['faults', 'price', '--some', '1'], { env: { GUT_STOP_QUIET: '2000' }, most: 25_000 })
  assert.equal(isOver, false, `it was still at it after 25 seconds:\n${out}`)
  assert.equal(ok, false, out)
  assert.match(out, /stopped/i)
  assert.ok(out.includes('promises/price/round.test.ts'), out)
})

// ---- 11

test('a quick run tells its slowest files with their seconds', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promise('long', { body: 'await new Promise((done) => setTimeout(done, 1200))' })
  const { ok, out } = await lead.run(['quick', 'price/long', 'price/price'])
  assert.ok(ok, out)
  assert.match(out, /\bslowest\b[^\n]*long\.test\.ts 1\.\d s/)
})

// ---- 12

test('three new temporary folders of one kind that no rule names are told in one line, and all of them stay', LIMIT, async (t) => {
  const lead = toy(t)
  const temp = mkdtempSync(join(lead.base, 'temp-'))
  const left = ['toy-basket-a9Xk2Q', 'toy-basket-Zr41mB', 'toy-basket-7hWq0T', 'toy-pair-Kd83vN', 'toy-pair-x5RtL2', 'toy shelf one', 'toy shelf two', 'toy shelf three']
  // There before: no news of this run.
  const old = ['toy-older-Qm27sD', 'toy-older-e4YbU9', 'toy-older-R6cJz1']
  old.forEach((name) => mkdirSync(join(temp, name)))
  lead.promise('leaves', { first: "import { mkdirSync } from 'node:fs'", body: `for (const name of ${JSON.stringify(left)}) mkdirSync(${JSON.stringify(temp)} + '/' + name)` })
  const { ok, out } = await lead.run(['try'], { env: { TMPDIR: temp, TEMP: temp, TMP: temp } })
  assert.ok(ok, out)
  assert.equal(out.split('\n').filter((line) => line.includes('toy-basket-')).length, 1, out)
  assert.doesNotMatch(out, /toy-pair-|toy shelf|toy-older-/)
  for (const name of [...left, ...old]) assert.ok(existsSync(join(temp, name)), `${name} was taken`)
})

// ---- 13

test('a part without hidden tests has no step for them, and one that has some still does', LIMIT, (t) => {
  const lead = startedToy(t)
  const all = lead.fine('status')
  assert.match(all, /0 of 5 +tax/)
  assert.match(all, /0 of 6 +price/)
  const steps = (part) => lead.gut('status', part).out.split('\n').filter((line) => /^ *\[.\]/.test(line))
  assert.equal(steps('tax').length, 5)
  assert.ok(!steps('tax').some((line) => /hidden/.test(line)))
  assert.ok(steps('price').some((line) => /hidden/.test(line)))
})

test('a landing over two parts notes green promises for each part that was asked whole, and for no other', LIMIT, (t) => {
  const toy = makeToy(t)
  toy.write('promises/price/rate.test.ts', "import { expect, it } from 'vitest'\nimport { RATE } from '../../src/rate'\nit('an hour is two', () => { expect(RATE).toBe(2) })\n")
  toy.git('add', '-A')
  toy.git('commit', '-qm', 'a promise of the rate')
  const begun = toy.begin()
  assert.ok(begun.ok, begun.out)
  const { lead } = toy
  const isNoted = (part) => /\[x\] its promises are green/.test(lead.gut('status', part).out)
  // Nobody asks the promise of the rate here.
  lead.change('src/price.ts', 'hours * RATE', 'RATE * hours')
  lead.change('src/tax.ts', 'sum * TAX', 'TAX * sum')
  lead.fine('land', 'the other way round')
  assert.deepEqual(['price', 'tax'].map(isNoted), [false, true])
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  lead.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  lead.fine('land', 'sums')
  assert.deepEqual(['price', 'tax'].map(isNoted), [true, true])
})
