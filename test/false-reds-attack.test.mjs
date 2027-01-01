// BUILD-368, by who attacked it: each closes a wrong version of the code that kept every other promise, or names a fault.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { watchFiles } from '../lib/cases.mjs'
import { bin, startedToy } from './toy.mjs'

const LIMIT = { timeout: 180_000 }
const ON_LINUX = { ...LIMIT, skip: process.platform === 'win32' && 'only on Linux' }
const rest = (ms) => new Promise((done) => setTimeout(done, ms))

function toy(t) {
  const running = new Set()
  t.after(async () => {
    for (const child of running) child.kill('SIGTERM')
    for (let n = 0; n < 100 && running.size > 0; n++) await rest(50)
  })
  const lead = startedToy(t)
  const log = join(lead.base, 'asked.txt')
  return Object.assign(lead, {
    run(args, env = {}, cwd = lead.root) {
      const all = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', ...env }
      const child = spawn(process.execPath, [bin, ...args], { cwd, env: all })
      running.add(child)
      let out = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (out += data))
      return new Promise((done) => child.on('close', (code) => (running.delete(child), done({ ok: code === 0, out }))))
    },
    async green(args, env, cwd) {
      const { ok, out } = await lead.run(args, env, cwd)
      assert.ok(ok, out)
      return out
    },
    async red(args, env, cwd) {
      const { ok, out } = await lead.run(args, env, cwd)
      assert.equal(ok, false, out)
      return out
    },
    times: (line) => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter((one) => one === line).length : 0),
    /** One file of promises. `asked(line)` says how often that line was written, this time with it. */
    promises: (file, text, folder = lead) => folder.write(`promises/${file}.test.ts`, `import { appendFileSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
const never = () => new Promise(() => {})
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const asked = (line) => {
  appendFileSync(${JSON.stringify(log)}, line + '\\n')
  return readFileSync(${JSON.stringify(log)}, 'utf8').split('\\n').filter((one) => one === line).length
}
${text}
`),
    set(more) {
      const file = join(lead.base, 'gut.json')
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...more }))
      lead.fine('settings', file)
    },
    program(name, text) {
      writeFileSync(join(lead.base, name), `import { readFileSync, writeFileSync } from 'node:fs'\nconst files = process.argv.slice(2)\n${text}\n`)
      return join(lead.base, name)
    },
    /** What is told of each red, by its file: of all of them, not of the first few. */
    reds: () => Object.fromEntries(lead.read('.gut/reds.txt').split(/^✗ /m).filter(Boolean).map((one) => [/^ {2}(?:promises\/)?(.*?)(?:\.test\.ts)?$/m.exec(one)[1], one])),
  })
}
const spin = `for (const end = Date.now() + 60_000; Date.now() < end; );`
const late = (name) => `it('${name}', async () => { if (asked('${name}') === 1) await never() }, 700)`
const big = (size) => `// ${'x'.repeat(size)}`

// The second answer

test('a second answer is red when a promise of the first is missing in it by name, and when one that is new in it left itself out', LIMIT, async (t) => {
  const lead = toy(t)
  const first = (name) => `const n = asked('${name}')\n`
  lead.promises('price/renamed', `${first('renamed')}it(n === 1 ? 'comes late' : 'is another', async () => { if (n === 1) await never() }, 700)`)
  lead.promises('price/twins', `${first('twins')}it('twin', async () => { if (n === 1) await never() }, 700)\nit(n === 1 ? 'twin' : 'a stranger', () => {})`)
  lead.promises('price/newcomer', `${first('newcomer')}it('comes late', async () => { if (n === 1) await never() }, 700)\nif (n > 1) it('left out', (about) => about.skip())`)
  await lead.red(['try', '--all'])
  const reds = lead.reds()
  for (const name of ['renamed', 'twins', 'newcomer']) assert.match(reds[`price/${name}`] ?? 'green', /out of time, and not all of the file was green when it was asked alone/, name)
})

test('a red says what is true of it: late twice, late and not asked again, wrong when it was asked alone, or an error outside every test then', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promises('price/twice', `it('twice', never, 700)`)
  lead.promises('price/beside', `it('only late', never, 700)\nit('plain', () => { if (asked('plain') > 0) expect(1).toBe(2) })`)
  lead.promises('price/then', `it('then wrong', async () => { if (asked('then') === 1) await never(); expect('bread').toBe('cake') }, 700)`)
  lead.promises('price/zloose', `it('then loose', async () => { if (asked('loose') === 1) await never(); void Promise.reject(new Error('nobody caught this')); await sleep(200) }, 700)`)
  await lead.red(['try', '--all'])
  const text = lead.read('.gut/reds.txt')
  const of = (name) => text.split(/^✗ /m).find((one) => one.startsWith(`${name}\n`)) ?? `no red of ${name} in:\n${text}`
  assert.match(of('twice'), /out of time, also when it was asked alone/)
  assert.match(of('only late'), /out of time: /)
  assert.match(of('then wrong'), /cake/)
  assert.doesNotMatch(of('then wrong'), /out of time/)
  assert.match(of('(outside any test)'), /nobody caught this/)
})

test('a second answer that had to be stopped is red by its name, and the other late files are asked again all the same', LIMIT, async (t) => {
  const lead = toy(t)
  // Two of them, for nobody says in which order they are asked.
  for (const name of ['one', 'two']) lead.promises(`price/${name}`, `it('${name} spins later', async () => { if (asked('${name}') === 1) await never(); ${spin} }, 700)`)
  lead.promises('price/once', late('only once'))
  const out = await lead.red(['try'], { GUT_STOP_QUIET: '6000' })
  for (const name of ['one', 'two']) assert.match(out, new RegExp(`\\(stopped\\)\\n[^\\n]*${name}\\.test\\.ts\\n[^\\n]*${name} spins later`))
  assert.match(out, /slow: only once/)
  assert.match(out, /\b2 of 3 red/)
})

test('a file asked twice is counted once, and what the files beside it use is remembered', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promises('price/calm', `it('knows the tax', () => {})`)
  await lead.green(['land', 'calm'])
  lead.promises('price/calm', `import { withTax } from '../../src/tax'\nit('knows the tax', () => { expect(withTax(100)).toBe(110) })`)
  lead.promises('price/late', `${late('late once')}\nit('stands beside it', () => {})`)
  assert.match(await lead.green(['land', 'late']), /\b3 promises in 2 files/)
  lead.change('src/tax.ts', '/ 100', '/ 50')
  assert.match(await lead.red(['try']), /knows the tax/, 'the change does not reach it any more')
})

test('a run that stopped at its fifth red keeps no half file as green, also when a late one was asked again after it', LIMIT, async (t) => {
  const lead = toy(t)
  const names = Array.from({ length: 24 }, (_, n) => `half ${n}`)
  lead.promises('price/half', `for (let n = 0; n < 24; n++) it('half ' + n, async () => { asked('half ' + n); await sleep(500) })\n${big(9000)}`)
  lead.promises('price/late', `${late('late once')}\n${big(4000)}`)
  lead.promises('price/reds', `for (let n = 0; n < 5; n++) it('red ' + n, () => { expect(1).toBe(2) })`)
  assert.match(await lead.red(['try']), /slow: late once/)
  const before = names.map(lead.times)
  assert.ok(before.includes(0) && before.includes(1), `it was not cut in the middle: ${before}`)
  lead.promises('price/reds', `it('is mended', () => {})`)
  await lead.green(['try'])
  assert.deepEqual(names.map(lead.times), before.map((n) => n + 1))
})

test('a run in which a file was stopped leaves no other file green for the next try', LIMIT, async (t) => {
  const lead = toy(t)
  lead.promises('price/round', `it('goes round', () => { ${spin} })`)
  lead.promises('price/calm', `it('is calm', () => { asked('calm') })`)
  await lead.red(['try'], { GUT_STOP_QUIET: '6000' })
  lead.promises('price/round', `it('goes round', () => {})`)
  await lead.green(['try'])
  assert.equal(lead.times('calm'), 2)
})

test('a file whose process died half way is not green because another that died at its start was asked again', ON_LINUX, async (t) => {
  const lead = toy(t)
  const die = `process.kill(process.pid, 'SIGKILL')`
  lead.promises('price/half', `for (const n of [1, 2, 3]) it('half ' + n, async () => { if (asked('half') === 2) { await sleep(500); ${die} } await sleep(300); asked('done ' + n) })\n${big(4000)}`)
  lead.promises('price/start', `if (asked('start') === 1) ${die}\nit('starts', () => {})`)
  const { ok, out } = await lead.run(['try'])
  assert.ok(!ok || [1, 2, 3].every((n) => lead.times(`done ${n}`) > 0), `green, and not every promise ever ended:\n${out}`)
})

test('a promise that ran out of time cannot wait until its part is built, and was not seen red by it', LIMIT, async (t) => {
  const lead = toy(t)
  const writer = lead.place('writer', 'promises', 'price')
  lead.promises('price/new', `it('comes late', never, 700)`, writer)
  const out = await lead.red(['land', 'new', '--until-built', 'the price is built'], {}, writer.root)
  assert.match(out, /cannot wait[^\n]*comes late[^\n]*out of time/)
  assert.doesNotMatch(out, /landed as/)
  lead.promises('price/new', `it('comes late', () => {})`, writer)
  assert.match(await lead.green(['land', 'new'], {}, writer.root), /never seen red[^\n]*comes late/)
})

// The night

/** A lead whose promises misbehave only for the night: there ROUND is set. */
async function withNight(t, files) {
  const lead = toy(t)
  lead.set({ trains: true, nightOn: 'here' })
  for (const [name, text] of Object.entries(files)) lead.promises(`tax/${name}`, `const isNight = process.env.ROUND === '1'\n${text}`)
  assert.match(await lead.green(['land', 'more promises']), /landed as/)
  const other = lead.place('other', 'lead')
  return { lead, night: async (env) => (await lead.run(['night'], { ROUND: '1', ...env }, other.root)).out }
}
const LOOSE = `it('leaves something behind', async () => { if (isNight) void Promise.reject(new Error('nobody caught this')); await sleep(200) })`

test('the night asks again what ran beside an error outside every test, also when the next landing reaches none of it', LIMIT, async (t) => {
  const { lead, night } = await withNight(t, { loose: LOOSE })
  assert.match(await night(), /^night \w+: RED[^]*nobody caught this/m)
  assert.match(await night(), /^night \w+: RED[^]*nobody caught this/m, 'also when nothing landed since')
  lead.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')
  await lead.green(['land', 'the same price'])
  assert.match(await night(), /^night \w+: RED[^]*nobody caught this/m)
})

test('an error outside every test is told also when another file had to be stopped in that run', LIMIT, async (t) => {
  const { night } = await withNight(t, { loose: LOOSE, round: `it('goes round', () => { if (isNight) ${spin} })` })
  const out = await night({ GUT_STOP_LEAST: '5000' })
  assert.match(out, /^night \w+: RED[^]*\(stopped\)/m)
  assert.match(out, /nobody caught this/, 'and not only what was stopped')
})

// Mends

const noTabs = (more) => ({ name: 'no tabs', run: ['tabs.mjs'], files: '\\.ts$', ...more })

test('a check that was green is asked again after the mend of another, and one whose own mend did not help is red', LIMIT, async (t) => {
  const lead = toy(t)
  const stars = lead.program('stars.mjs', `if (files.some((f) => readFileSync(f, 'utf8').includes('**'))) { console.log('two stars'); process.exit(1) }`)
  const toTab = lead.program('to-tab.mjs', `for (const f of files) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('**', '\\t'))`)
  lead.set({ checks: [noTabs({ mend: [lead.program('nothing.mjs', '')] }), { name: 'no stars', run: [stars], files: '\\.ts$', mend: [toTab] }] })
  lead.change('src/price.ts', 'return sum\n', 'return sum //**\n')
  assert.match(await lead.red(['try']), /NO {2}no tabs \([^]*a tab/)

  const adds = lead.program('adds.mjs', `for (const f of files) writeFileSync(f, readFileSync(f, 'utf8') + '// tried\\n')`)
  lead.set({ checks: [noTabs({ mend: [adds] })] })
  lead.write('src/price.ts', lead.read('src/price.ts').replace(/ \/\/.*\n/, '\t\n'))
  assert.match(await lead.red(['try']), /NO {2}no tabs \([^]*a tab/)
  assert.equal(lead.read('src/price.ts').split('// tried').length, 2, 'once')
})

test('a mend of a check without files gets every file this folder changed', LIMIT, async (t) => {
  const lead = toy(t)
  const untab = lead.program('untab.mjs', `for (const f of files) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\\t', '  '))`)
  const whole = lead.program('whole.mjs', `for (const f of ['src/price.ts', 'data/words.txt']) if (readFileSync(f, 'utf8').includes('\\t')) { console.log('a tab'); process.exit(1) }`)
  lead.set({ checks: [{ name: 'tidy', run: [whole], mend: [untab] }] })
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  lead.write('data/words.txt', 'hello\tyou\n')
  await lead.green(['try'])
  assert.equal(lead.read('data/words.txt'), 'hello  you\n')
  assert.match(lead.read('src/price.ts'), /return {2}sum\n/)
})

test('a mended file keeps its rights, in the folder and in what lands', ON_LINUX, async (t) => {
  const lead = toy(t)
  lead.set({ checks: [noTabs({ mend: [lead.program('untab.mjs', `for (const f of files) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\\t', '  '))`)] })] })
  lead.write('src/run.ts', 'export const RUN =\t1\n')
  chmodSync(join(lead.root, 'src/run.ts'), 0o755)
  await lead.green(['land', 'a program'])
  assert.equal(lead.read('src/run.ts'), 'export const RUN =  1\n')
  assert.equal(statSync(join(lead.root, 'src/run.ts')).mode & 0o777, 0o755)
  assert.match(lead.clone.git('ls-tree', 'day', 'src/run.ts'), /^100755 /)
})

// When a file is stopped

test('a file is stopped after its time and never inside the limit of a case or a hook', (t) => {
  const at = mkdtempSync(join(tmpdir(), 'gut-watch-'))
  t.after(() => rmSync(at, { recursive: true, force: true }))
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
  const MOST = 3600
  /** After how many seconds one file is stopped; `hears`: every so many seconds a case of it ends. */
  const stoppedAt = ({ usual, limit, isHook = false, hears = Infinity }) => {
    const file = 'a.test.ts'
    writeFileSync(join(at, `${createHash('sha1').update(file).digest('hex')}.case`), JSON.stringify({ began: 'x', limit: limit ?? 0 }))
    let stuck = null
    const watch = watchFiles(at, { known: usual === undefined ? {} : { [file]: usual * 1000 }, longest: 180_000, onStuck: (all) => (stuck = all) })
    watch.begin(file)
    if (isHook) watch.hear(file, true)
    let s = 0
    for (; s < MOST && !stuck; s += 0.5) {
      t.mock.timers.tick(500)
      if ((s + 0.5) % hears === 0) watch.hear(file)
    }
    watch.close()
    return s
  }
  const isNear = (got, wanted, what) => assert.ok(got >= wanted && got <= wanted + 10, `${what}: ${got} s in place of ${wanted}`)
  isNear(stoppedAt({ usual: 1 }), 210, 'a short one gets the longest time of a case, and some more to say so')
  isNear(stoppedAt({ usual: 100 }), 500, 'five times its known time')
  isNear(stoppedAt({}), 600, 'no known time')
  isNear(stoppedAt({ usual: 1, limit: 900_000 }), 930, 'a case with a longer limit of its own')
  isNear(stoppedAt({ limit: 900_000 }), 930, 'the same without a known time')
  isNear(stoppedAt({ usual: 1, isHook: true }), 600, 'a hook')
  assert.equal(stoppedAt({ usual: 1, hears: 100 }), MOST, 'one that goes on')
})
