// Found by who read group 5b of package 158 (points 7 to 13) and wrote none of it, 1 January 2027. First what is wrong, each
// red when it was written; then promises that were green at once: each stops a wrong version the promises before it let through.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { bin, startedToy } from './toy.mjs'

const LIMIT = { timeout: 150_000 }
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
async function until(what, isThere) {
  for (const end = Date.now() + 60_000; !isThere(); await rest(50)) assert.ok(Date.now() < end, `never came: ${what}`)
}
function kill(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'])
  else child.kill('SIGKILL')
}
/** A lead's folder whose gut can be killed, and promises that write down that they were asked. */
function toy(t) {
  const lead = startedToy(t)
  const running = new Set()
  t.after(async () => {
    running.forEach(kill)
    for (let n = 0; n < 100 && running.size > 0; n++) await rest(50)
  })
  const at = (name) => join(lead.base, name)
  const lines = () => (existsSync(at('asked')) ? readFileSync(at('asked'), 'utf8').split('\n').filter(Boolean) : [])
  return Object.assign(lead, {
    at,
    lines,
    open: (name) => writeFileSync(at(name), ''),
    times: (line) => lines().filter((one) => one === line).length,
    start(args, env = {}) {
      const child = spawn(process.execPath, [bin, ...args], { cwd: lead.root, env: { ...process.env, GUT_SLOTS: at('slots'), GUT_MOST: '0', GUT_OWN: '1', GUT_MINUTE: '1000', ...env } })
      running.add(child)
      const run = { out: '', over: null, stop: () => (kill(child), run.over) }
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (run.out += data))
      run.over = new Promise((done) => child.on('close', (code) => (running.delete(child), done({ ok: code === 0, out: run.out }))))
      return run
    },
    /** Killed a moment after so many files have answered. */
    async killed(args, count) {
      const run = lead.start(args)
      await until(`${count} answers in\n${run.out}`, () => new RegExp(`\\b${count} of \\d+ files have answered`).test(run.out))
      await rest(1000)
      await run.stop()
    },
    set(more) {
      const file = at('gut.json')
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...more }))
      lead.fine('settings', file)
    },
    program(name, text) {
      writeFileSync(at(name), text)
      return at(name)
    },
    promise(name, { first = '', body = '' } = {}) {
      lead.write(`promises/price/${name}.test.ts`, `import { appendFileSync, existsSync } from 'node:fs'
import { expect, it } from 'vitest'
${first}
const where = import.meta.url.includes('/.gut/copy/') ? 'copy' : 'folder'
const note = (words: string) => appendFileSync(${JSON.stringify(at('asked'))}, words + '\\n')
const isOpen = (name: string) => existsSync(${JSON.stringify(lead.base)} + '/' + name)
const open = async (name: string) => { while (!isOpen(name)) await new Promise((done) => setTimeout(done, 50)) }
it('the promise ${name}', async () => { note('${name}'); ${body} }, 120_000)
`)
    },
    slow: () => lead.promise('slow', { body: "await open('go')" }),
  })
}

// ---- found

test('found: what a landing finds green is not taken for an answer about other code that gut try was asking in the same folder', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promise('costs', { first: "import { price } from '../../src/price'", body: "note('costs in the ' + where); await open('costs-' + where); expect(price(60)).toBe(120); note('costs over in the ' + where)" })
  lead.promise('slow', { body: "note('slow in the ' + where); await open('slow-' + where)" })
  const landing = lead.start(['land', 'two promises'])
  await until('the landing at work', () => lead.times('costs in the copy') === 1 && lead.times('slow in the copy') === 1)
  // Who lands may go on working in the folder. What is wrong here no other promise sees.
  lead.change('src/price.ts', 'return sum\n', 'return sum === 120 ? 1 : sum\n')
  const first = lead.start(['try'])
  await until('the try at work', () => lead.times('slow in the folder') === 1)
  lead.open('costs-copy')
  await until('the answer in the landing', () => lead.times('costs over in the copy') === 1)
  await rest(2500)
  await first.stop()
  for (const name of ['costs-folder', 'slow-folder']) lead.open(name)
  const { ok, out } = await lead.start(['try']).over
  // Before its folder goes: Windows keeps what a program holds.
  await landing.stop()
  assert.equal(ok, false, `sixty hours cost 1, and this is green:\n${out}`)
  assert.match(out, /the promise costs/)
})

test('found: a red of a small run ends what a killed try had found green', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promise('moody', { body: "expect(isOpen('bad')).toBe(false)" })
  lead.slow()
  await lead.killed(['try'], 1)
  lead.open('bad')
  assert.equal(lead.gut('quick', 'price/moody').ok, false)
  lead.open('go')
  const { ok, out } = lead.gut('try')
  assert.equal(ok, false, out)
  assert.match(out, /the promise moody/)
})

test('found: temporary folders that end in 32 random digits are told too when no rule names them', LIMIT, async (t) => {
  const lead = toy(t)
  const temp = mkdtempSync(join(lead.base, 'temp-'))
  const names = ['3f9a0c77be214d5e8a6b1c2d9e0f4a5b', '9b1e44d2a7c8403fb6e5d1029c3f7a8e', 'c07d52e8f16b4a93907e2bd4a8c1f35d'].map((end) => `toy-flare-${end}`)
  lead.promise('leaves', { first: "import { mkdirSync } from 'node:fs'", body: `for (const name of ${JSON.stringify(names)}) mkdirSync(${JSON.stringify(temp)} + '/' + name)` })
  const { ok, out } = await lead.start(['try'], { TMPDIR: temp, TEMP: temp, TMP: temp }).over
  assert.ok(ok, out)
  assert.equal(out.split('\n').filter((line) => line.includes('toy-flare-')).length, 1, out)
  for (const name of names) assert.ok(existsSync(join(temp, name)))
})

test('found: a red that gut try --again saw before it was killed ends the green of the try before it', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promise('moody', { body: "expect(isOpen('bad')).toBe(false)" })
  lead.promise('slow', { body: "if (isOpen('bad')) await open('go')" })
  lead.fine('try')
  lead.open('bad')
  await lead.killed(['try', '--again'], 1)
  lead.open('go')
  const before = lead.clone.git('rev-parse', 'day')
  const { out } = lead.gut('land', 'moody')
  assert.equal(lead.clone.git('rev-parse', 'day'), before, `it was seen red on exactly these files, and landed:\n${out}`)
})

// ---- holds: 9

test('holds: a promise that starts a program is asked again when any file was written since a killed try began', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promise('starts', { first: "import { spawnSync } from 'node:child_process'", body: "expect(spawnSync(process.execPath, ['-e', '']).status).toBe(0)" })
  lead.promise('one')
  lead.slow()
  await lead.killed(['try'], 2)
  lead.write('src/tax.ts', lead.read('src/tax.ts'))
  lead.open('go')
  lead.fine('try')
  assert.deepEqual(['starts', 'one'].map(lead.times), [2, 1])
})

test('holds: a red that a killed run saw ends what an earlier run had found green', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promise('moody', { body: "expect(isOpen('bad')).toBe(false)" })
  lead.promise('wrong', { body: 'expect(1).toBe(2)' })
  lead.promise('slow', { body: "if (isOpen('bad')) await open('go')" })
  // Red for another reason, so that the green of moody is kept by its file alone.
  assert.equal(lead.gut('try').ok, false)
  lead.open('bad')
  await lead.killed(['try', '--again'], 2)
  lead.open('go')
  lead.change('promises/price/wrong.test.ts', 'toBe(2)', 'toBe(1)')
  const { ok, out } = lead.gut('try')
  assert.equal(ok, false, out)
  assert.match(out, /the promise moody/)
})

test('holds: after an error outside every test a killed run leaves nothing green, and other settings ask everything again', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promise('one')
  lead.slow()
  await lead.killed(['try'], 1)
  lead.set({ lanes: 3 })
  await lead.killed(['try'], 1)
  assert.equal(lead.times('one'), 2, 'the settings are others')
  lead.promise('loose', { body: "setTimeout(() => { throw new Error('nobody waits for this') }, 10); await new Promise((done) => setTimeout(done, 500))" })
  await lead.killed(['try', '--again'], 2)
  assert.equal(lead.times('one'), 3)
  lead.open('go')
  lead.gut('try')
  assert.equal(lead.times('one'), 4, 'the error may be that of any file')
})

test('holds: a quick run of one promise by its name that ran out of its minutes makes no green of the others in its file', LIMIT, async (t) => {
  const lead = toy(t)
  lead.write('promises/price/pair.test.ts', "import { expect, it } from 'vitest'\nit('is so', () => {})\nit('is never so', () => { expect(1).toBe(2) })\n")
  lead.slow()
  assert.equal(lead.gut('quick', 'price/pair', 'price/slow', '--only', 'is so|promise slow', '--late', '0.1').ok, false)
  lead.open('go')
  const { ok, out } = lead.gut('quick', 'price/pair', 'price/slow')
  assert.equal(ok, false, out)
  assert.match(out, /is never so/)
})

// ---- holds: 7

test('holds: a check for landings is asked again on what a mend wrote, and a red one lands nothing', LIMIT, (t) => {
  const lead = toy(t)
  const mend = lead.program('mend.mjs', "import { readFileSync, writeFileSync } from 'node:fs'\nfor (const f of process.argv.slice(2)) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\\t', ' /* mended */ '))\n")
  const list = lead.program('list.mjs', "import { readFileSync } from 'node:fs'\nif (readFileSync('src/price.ts', 'utf8').includes('mended')) { console.log('a word too many'); process.exit(1) }\n")
  lead.set({ checks: [{ name: 'no tabs', run: ['tabs.mjs'], files: '\\.ts$', mend: [mend] }, { name: 'the words', run: [list], when: 'land' }] })
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  const before = lead.clone.git('rev-parse', 'day')
  const { ok, out } = lead.gut('land', 'a tab')
  assert.equal(lead.clone.git('rev-parse', 'day'), before, out)
  assert.equal(ok, false)
  assert.match(out, /a word too many/)
})

test('holds: a check for landings is asked again when somebody else landed while the promises ran', LIMIT, async (t) => {
  const lead = toy(t)
  const list = lead.program('list.mjs', "import { existsSync } from 'node:fs'\nif (existsSync('data/a.txt') && existsSync('data/b.txt')) { console.log('only one of the two'); process.exit(1) }\n")
  lead.set({ checks: [{ name: 'one of two', run: [list], when: 'land' }] })
  const other = lead.place('other', 'lead')
  lead.write('data/a.txt', 'a\n')
  lead.slow()
  const landing = lead.start(['land', 'a'])
  await until('the landing at work', () => lead.times('slow') === 1)
  other.write('data/b.txt', 'b\n')
  other.fine('land', 'b')
  const before = lead.clone.git('rev-parse', 'day')
  lead.open('go')
  const { ok, out } = await landing.over
  assert.equal(lead.clone.git('rev-parse', 'day'), before, out)
  assert.equal(ok, false)
  assert.match(out, /only one of the two/)
})

// ---- holds: 12 and 13

test('holds: folders that a rule of the project names are not told as ones that nobody names', LIMIT, async (t) => {
  const lead = toy(t)
  lead.set({ leaves: [{ name: 'toy-basket-', hours: 6 }] })
  const temp = mkdtempSync(join(lead.base, 'temp-'))
  const names = ['a9Xk2Q', 'Zr41mB', '7hWq0T'].map((end) => `toy-basket-${end}`)
  lead.promise('leaves', { first: "import { mkdirSync } from 'node:fs'", body: `for (const name of ${JSON.stringify(names)}) mkdirSync(${JSON.stringify(temp)} + '/' + name)` })
  const { ok, out } = await lead.start(['try'], { TMPDIR: temp, TEMP: temp, TMP: temp }).over
  assert.ok(ok, out)
  assert.equal(out.split('\n').filter((line) => line.includes('toy-basket-')).length, 1, out)
  assert.ok(out.includes(names[0]), out)
})

test('holds: a part with a promise that waits is not noted as green by a landing over two parts', LIMIT, (t) => {
  const lead = toy(t)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/late.test.ts', "import { expect, it } from 'vitest'\nimport { price } from '../../src/price'\nit('four hours are nine', () => { expect(price(4)).toBe(9) })\n")
  writer.fine('land', 'nine', '--until-built', 'nine is new')
  lead.fine('take')
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  lead.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  lead.fine('land', 'sums')
  const isNoted = (part) => /\[x\] its promises are green/.test(lead.gut('status', part).out)
  assert.deepEqual(['price', 'tax'].map(isNoted), [false, true])
})

test('holds: a red that gut quick saw while gut try was at work is not noted as green again when that try ends', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promise('moody', { body: "if (isOpen('bad')) throw new Error('a bad day')" })
  lead.promise('slow', { body: "note('slow'); if (isOpen('wait')) await open('go')" })
  lead.fine('try')
  lead.open('wait')
  lead.promise('slow', { body: "note('slow once more'); if (isOpen('wait')) await open('go')" })
  const run = lead.start(['try'])
  await until('the try at work', () => lead.times('slow once more') > 0)
  lead.open('bad')
  assert.equal(lead.gut('quick', 'moody').ok, false)
  lead.open('go')
  const first = await run.over
  assert.ok(first.ok, first.out)
  const { ok, out } = await lead.start(['try']).over
  assert.equal(ok, false, `red a moment ago, and nobody asked it again:\n${out}`)
})
