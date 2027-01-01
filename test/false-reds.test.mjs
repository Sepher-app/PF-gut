// BUILD-368: a red that says nothing of the code is not said as one, and a real one is never asked away.
//
// Names fixed here for whoever builds it; each shortens a wait, and without it the time in brackets holds:
//   GUT_SLOW        milliseconds over which a green promise is named as slow (30,000)
//   GUT_STOP_LEAST  milliseconds a file may always use before "five times its known time" stops it (60,000)
//   GUT_STOP_QUIET  milliseconds without a finished case that stop a file with no known time (600,000)
//   mend            in a check of the settings: [node arguments], started like `run` and given the changed files as `run` is
//   lib/path.mjs    export function samePath({ platform, env, exists }): the environment a test gets, as a new object;
//                   exists(path) says whether a file or folder is there. It is asked with made-up Windows paths on Linux too.
// Words looked for: "slow", "out of time", "mended" or "put right", and beside a red that ran out of time one line with
// "processors", the free memory in GB or MB, and "<n> other runs of gut" ("no" or 0 when there is none).
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import test from 'node:test'
import { bin, startedToy } from './toy.mjs'

const LIMIT = { timeout: 180_000 }
const rest = (ms) => new Promise((done) => setTimeout(done, ms))
const until = async (isSo, what, ms = 60_000) => {
  for (const end = Date.now() + ms; !isSo(); await rest(50)) assert.ok(Date.now() < end, `never came: ${what}`)
}

/** The toy, with a gut that can be given an environment, is not waited for, and never outlives its test. */
function toy(t) {
  const running = new Set()
  t.after(async () => {
    for (const child of running) {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'])
      else child.kill('SIGTERM')
    }
    for (let n = 0; n < 100 && running.size > 0; n++) await rest(50)
  })
  const lead = startedToy(t)
  const log = join(lead.base, 'asked.txt')
  return Object.assign(lead, {
    log,
    run(args, env = {}, cwd = lead.root) {
      const all = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', ...env }
      const child = spawn(process.execPath, [bin, ...args], { cwd, env: all })
      running.add(child)
      let out = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (out += data))
      return new Promise((done) => child.on('close', (code) => (running.delete(child), done({ ok: code === 0, out }))))
    },
    async green(args, env) {
      const { ok, out } = await lead.run(args, env)
      assert.ok(ok, out)
      return out
    },
    async red(args, env) {
      const { ok, out } = await lead.run(args, env)
      assert.equal(ok, false, out)
      return out
    },
    lines: () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []),
    times: (line) => lead.lines().filter((one) => one === line).length,
    set(more) {
      const file = join(lead.base, 'gut.json')
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...more }))
      lead.fine('settings', file)
    },
    program(name, text) {
      writeFileSync(join(lead.base, name), text)
      return join(lead.base, name)
    },
    landed: (file) => lead.clone.git('show', `day:${file}`),
  })
}

const HEAD = `import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
const never = () => new Promise(() => {})
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
`
/** `asked(line)` writes the line outside the project and says how often it stands there now. */
const promises = (log, text) => `${HEAD}const LOG = ${JSON.stringify(log)}
const asked = (line) => {
  appendFileSync(LOG, line + '\\n')
  return readFileSync(LOG, 'utf8').split('\\n').filter((one) => one === line).length
}
${text}
`
/** Runs out of its own time at the first `times` askings, and is green at once after them. */
const late = (log, name, times = 1) => promises(log, `it('${name}', async () => { if (asked('${name}') <= ${times}) await never() }, 700)`)
/** Long enough to be endless here, and it ends by itself should nobody stop it. */
const ENDLESS = 60_000
const spin = `for (const end = Date.now() + ${ENDLESS}; Date.now() < end; );`
const slowLine = (name) => new RegExp(`slow[^\\n]*${name}|${name}[^\\n]*slow`)
const count = (text, words) => text.split(words).length - 1

// 1 and 2: out of time, or red

test('a promise that ran out of time once and is green alone lets a try be green, and a line names it as slow', LIMIT, async (t) => {
  const lead = toy(t)
  lead.write('promises/price/late.test.ts', late(lead.log, 'bread comes late once'))
  const out = await lead.green(['try'])
  assert.match(out, slowLine('bread comes late once'))
  assert.equal(lead.times('bread comes late once'), 2)
})

test('a promise that runs out of time twice is a no that says out of time and never wrong, and it is asked twice and no more', LIMIT, async (t) => {
  const lead = toy(t)
  const name = 'milk comes late always'
  lead.write('promises/price/late.test.ts', late(lead.log, name, 99))
  const out = await lead.red(['try'])
  assert.match(out, /out of time/i)
  assert.ok(out.includes(name), out)
  assert.doesNotMatch(out, /\bwrong\b/i)
  assert.equal(lead.times(name), 2)
})

test('a landing asks a promise that ran out of time once more too, also when it was red by time at the landing before', LIMIT, async (t) => {
  const lead = toy(t)
  const name = 'eggs come late three times'
  lead.write('promises/price/late.test.ts', late(lead.log, name, 3))
  const no = await lead.red(['land', 'eggs'])
  assert.match(no, /out of time/i)
  assert.doesNotMatch(no, /landed as/)
  assert.equal(lead.times(name), 2)
  assert.throws(() => lead.landed('promises/price/late.test.ts'), 'nothing went in')
  const yes = await lead.green(['land', 'eggs'])
  assert.match(yes, slowLine(name))
  assert.match(yes, /landed as/)
  assert.equal(lead.times(name), 4)
})

test('a hook that ran out of time is asked once more like a promise, before all, before each and after all', LIMIT, async (t) => {
  const lead = toy(t)
  for (const hook of ['beforeAll', 'beforeEach', 'afterAll'])
    lead.write(`promises/price/${hook}.test.ts`, promises(lead.log, `${hook}(async () => { if (asked('${hook}') === 1) await never() }, 700)
it('stands beside ${hook}', () => {})`))
  const out = await lead.green(['try'])
  for (const hook of ['beforeAll', 'beforeEach', 'afterAll']) {
    assert.equal(lead.times(hook), 2, hook)
    assert.match(out, slowLine(hook))
  }
})

test('the second asking is alone: no other promise runs beside it', LIMIT, async (t) => {
  const lead = toy(t)
  const file = (name, first) => promises(lead.log, `it('${name}', async () => {
  const n = asked('${name}')
  if (n === 1 && ${first === 'never'}) await never()
  asked('in ${name} ' + n)
  await sleep(${first === 'never' ? 400 : 2500})
  asked('out ${name} ' + n)
}, ${first === 'never' ? 1200 : 60_000})`)
  for (const name of ['one', 'two', 'three']) lead.write(`promises/price/${name}.test.ts`, file(name, 'never'))
  lead.write('promises/price/long.test.ts', file('long', 'sleeps'))
  await lead.green(['try'])
  const inside = new Set()
  let seconds = 0
  for (const line of lead.lines().filter((one) => /^(in|out) /.test(one))) {
    const [way, name, n] = line.split(' ')
    if (way === 'out') {
      inside.delete(name)
      continue
    }
    if (n === '2') seconds++
    assert.ok(inside.size === 0 || (n === '1' && ![...inside].some((one) => one !== 'long')), `${name} ran beside ${[...inside]}`)
    inside.add(name)
  }
  assert.equal(seconds, 3)
})

test('a promise that is wrong is red at the first answer, whatever ran out of time in it or beside it', LIMIT, async (t) => {
  const lead = toy(t)
  const files = {
    plain: `it('plain', () => { asked('plain'); expect(1).toBe(2) })`,
    both: `it('late beside it', async () => { if (asked('late beside it') === 1) await never() }, 700)
it('both', () => { asked('both'); expect(1).toBe(2) })`,
    soft: `it('soft', async () => { if (asked('soft') === 1) { expect.soft(1).toBe(2); await never() } }, 700)`,
    after: `afterEach(() => { if (asked('after') === 1) throw new Error('left a mess') })
it('late and then a mess', async () => { if (asked('late and then a mess') === 1) await never() }, 700)`,
    // The words of a product that gave up waiting are not Vitest's own limit.
    words: `it('words', () => { if (asked('words') === 1) throw new Error('the answer timed out in 500 ms') })`,
  }
  for (const [name, text] of Object.entries(files)) lead.write(`promises/price/${name}.test.ts`, promises(lead.log, text))
  // --all: it does not stop at the fifth red.
  const out = await lead.red(['try', '--all'])
  for (const name of Object.keys(files)) {
    assert.equal(lead.times(name), 1, `${name} was asked again`)
    assert.ok(out.includes(`promises/price/${name}.test.ts`), `${name} is not told as red:\n${out}`)
  }
  for (const name of Object.keys(files).slice(1)) rmSync(join(lead.root, `promises/price/${name}.test.ts`))
  assert.doesNotMatch(await lead.red(['try', '--again']), /out of time/i, 'a plain red has nothing to do with time')
})

test('an error outside every promise stays red when the promise that ran out of time beside it is green alone', LIMIT, async (t) => {
  const lead = toy(t)
  lead.write('promises/price/late.test.ts', late(lead.log, 'tea comes late once'))
  lead.write('promises/price/loose.test.ts', promises(lead.log, `it('leaves something behind', async () => {
  if (asked('loose') === 1) void Promise.reject(new Error('nobody caught this'))
  await sleep(100)
})`))
  assert.match(await lead.red(['try']), /nobody caught this/)
})

test('many that ran out of time do not hide the others: every file has its answer before a green or a no', LIMIT, async (t) => {
  const lead = toy(t)
  // More than the five reds a run stops at. The biggest files go first, so these stand before the small wrong one.
  const names = Array.from({ length: 7 }, (_, n) => `late number ${n}`)
  for (const [n, name] of names.entries()) lead.write(`promises/price/late-${n}.test.ts`, `${late(lead.log, name)}// ${'x'.repeat(4000)}\n`)
  lead.write('promises/price/small.test.ts', `import { expect, it } from 'vitest'\nit('one is two', () => { expect(1).toBe(2) })\n`)
  const out = await lead.red(['try'])
  assert.match(out, /one is two/)
  assert.match(out, /red in 1 files:\n {2}promises\/price\/small\.test\.ts/)
  for (const name of names) assert.equal(lead.times(name), 2, name)
})

// 3: how full the computer was

test('beside a red that ran out of time stands how full the computer was, and only living runs of gut are counted', LIMIT, async (t) => {
  const lead = toy(t)
  const [began, go] = ['began', 'go'].map((name) => join(lead.base, name))
  const other = lead.place('other', 'lead')
  other.write('promises/tax/gate.test.ts', `import { existsSync, writeFileSync } from 'node:fs'
import { it } from 'vitest'
it('waits', async () => {
  writeFileSync(${JSON.stringify(began)}, '')
  for (let n = 0; n < 1200 && !existsSync(${JSON.stringify(go)}); n++) await new Promise((done) => setTimeout(done, 50))
})
`)
  const beside = lead.run(['quick', 'tax/gate'], {}, other.root)
  await until(() => existsSync(began), 'the other run')
  lead.write('promises/price/late.test.ts', late(lead.log, 'always late', 99))
  const full = (out) => {
    const line = out.split('\n').find((one) => /processors/.test(one) && /other runs? of gut/.test(one))
    assert.ok(line, out)
    assert.match(line, /\d[^\n]*processors|processors[^\n]*\d/)
    assert.match(line, /\d+([.,]\d+)? ?[GM]B/)
    return line
  }
  assert.match(full(await lead.red(['try'])), /\b1 other runs? of gut/)
  writeFileSync(go, '')
  await beside
  // Somebody who died with a place in hand is no other run.
  const dead = spawnSync(process.execPath, ['-e', '']).pid
  writeFileSync(join(lead.base, 'slots', 'slot-1'), `${dead}\n`)
  assert.match(full(await lead.red(['try', '--again'])), /\b(no|0) other runs? of gut/)
})

// 4: slow and green

test('a green promise over the limit is named with its answer, by a try and by a landing, and several short ones never are', LIMIT, async (t) => {
  const lead = toy(t)
  const sleeps = (name, ms) => `it('${name}', async () => { await sleep(${ms}) })`
  lead.write('promises/price/slow.test.ts', promises(lead.log, sleeps('the oven takes its time', 1800)))
  lead.write('promises/price/short.test.ts', promises(lead.log, ['first', 'second', 'third'].map((n) => sleeps(`the ${n} short one`, 500)).join('\n')))
  assert.doesNotMatch(await lead.green(['try']), /the oven takes its time/, 'two seconds are not slow by themselves')
  for (const args of [['try', '--again'], ['land', 'the oven', '--again']]) {
    const out = await lead.green(args, { GUT_SLOW: '1200' })
    assert.match(out, slowLine('the oven takes its time'))
    // Their names may stand elsewhere: a landing also names new promises that nobody ever saw red.
    assert.doesNotMatch(out, slowLine('short one'))
  }
})

// 5: mend

/** Puts tabs right in the files it is given; `more` runs after it, with the files in `files`. */
const untab = (log, more = '') => `import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
const files = process.argv.slice(2)
appendFileSync(${JSON.stringify(log)}, 'mend ' + files.map((f) => basename(f)).sort().join(',') + '\\n')
for (const f of files) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\\t', '  '))
${more}
`
const tabs = (mend) => ({ name: 'no tabs', run: ['tabs.mjs'], files: '\\.ts$', ...(mend && { mend: [mend] }) })
const saysMended = (out, file) => assert.ok(out.split('\n').some((line) => line.includes(file) && /mended|put right/i.test(line)), out)
const mends = (lead) => lead.lines().filter((line) => line.startsWith('mend '))

test('a try and a landing put right what a check finds, name the files, and ask again; what lands is the mended text', LIMIT, async (t) => {
  const lead = toy(t)
  const loose = lead.program('loose.mjs', `import { readFileSync } from 'node:fs'
if (process.argv.slice(2).some((f) => / $/m.test(readFileSync(f, 'utf8')))) { console.log('a loose end'); process.exit(1) }
`)
  const cut = lead.program('cut.mjs', `import { readFileSync, writeFileSync } from 'node:fs'
for (const f of process.argv.slice(2)) writeFileSync(f, readFileSync(f, 'utf8').replace(/ +$/gm, ''))
`)
  // Two checks that both mend one file: neither may undo the other.
  lead.set({ checks: [tabs(lead.program('untab.mjs', untab(lead.log))), { name: 'no loose ends', run: [loose], files: '\\.ts$', mend: [cut] }] })
  lead.change('src/price.ts', 'return sum\n', 'return\tsum  \n')
  lead.write('src/two words.ts', 'export const TWO =\t2\n')
  saysMended(await lead.green(['try']), 'src/price.ts')
  assert.match(lead.read('src/price.ts'), /return {2}sum\n/)
  assert.equal(lead.read('src/two words.ts'), 'export const TWO =  2\n')
  assert.deepEqual(mends(lead), ['mend price.ts,two words.ts'], 'once, and given only what this folder changed')

  lead.change('src/price.ts', 'return  sum\n', 'return\t0 + sum  \n')
  const out = await lead.green(['land', 'the price'])
  saysMended(out, 'src/price.ts')
  assert.match(out, /landed as/)
  assert.match(lead.landed('src/price.ts'), /return {2}0 \+ sum\n/)
  assert.match(lead.read('src/price.ts'), /return {2}0 \+ sum\n/, 'the folder has it too')
  assert.equal(lead.read('src/price.ts').trim(), lead.landed('src/price.ts'), 'and exactly the text that landed')

  const before = mends(lead).length
  lead.change('src/price.ts', '0 + sum', 'sum')
  await lead.green(['try'])
  assert.equal(mends(lead).length, before, 'a green check is not mended')
})

test('a mend never changes, makes or lands a file that this folder did not change', LIMIT, async (t) => {
  const lead = toy(t)
  const greedy = lead.program('greedy.mjs', untab(lead.log, `appendFileSync('src/tax.ts', '// touched\\n')
writeFileSync('src/extra.ts', 'export const EXTRA = 1\\n')`))
  lead.set({ checks: [tabs(greedy)] })
  const tax = lead.read('src/tax.ts')
  const isClean = () => {
    assert.equal(lead.read('src/tax.ts'), tax)
    assert.equal(existsSync(join(lead.root, 'src/extra.ts')), false)
  }
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  await lead.green(['try'])
  isClean()
  lead.change('src/price.ts', 'return  sum\n', 'return\t0 + sum\n')
  await lead.green(['land', 'the price'])
  isClean()
  assert.doesNotMatch(lead.landed('src/tax.ts'), /touched/)
  assert.equal(lead.clone.git('ls-tree', '--name-only', 'day', 'src/extra.ts'), '')
})

for (const command of [['try'], ['land', 'the price']])
  test(`what somebody edits or deletes while gut ${command[0]} mends stays as they left it`, LIMIT, async (t) => {
    const lead = toy(t)
    const [mending, go] = ['mending', 'go'].map((name) => join(lead.base, name))
    // Reads first and writes last: straight into the folder, it would write over the edit.
    const slow = lead.program('slow.mjs', `import { existsSync, readFileSync, writeFileSync } from 'node:fs'
const all = process.argv.slice(2).map((f) => [f, readFileSync(f, 'utf8').replaceAll('\\t', '  ')])
writeFileSync(${JSON.stringify(mending)}, '')
for (let n = 0; n < 1200 && !existsSync(${JSON.stringify(go)}); n++) await new Promise((done) => setTimeout(done, 50))
for (const [f, text] of all) writeFileSync(f, text)
`)
    lead.set({ checks: [tabs(slow)] })
    lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
    lead.write('src/new.ts', 'export const NEW =\t1\n')
    const run = lead.run(command)
    await until(() => existsSync(mending), 'the mend')
    const mine = `${lead.read('src/price.ts')}//\tmine\n`
    lead.write('src/price.ts', mine)
    rmSync(join(lead.root, 'src/new.ts'))
    writeFileSync(go, '')
    const { ok, out } = await run
    assert.equal(lead.read('src/price.ts'), mine, out)
    assert.equal(existsSync(join(lead.root, 'src/new.ts')), false, out)
    if (command[0] === 'try') assert.equal(ok, false, `nobody asked the check of what lies here now:\n${out}`)
  })

test('the promises answer for the mended text, not for the text before it', LIMIT, async (t) => {
  const lead = toy(t)
  const breaks = lead.program('breaks.mjs', untab(lead.log, `for (const f of files) writeFileSync(f, readFileSync(f, 'utf8').replace('hours * RATE', 'hours * RATE + 1'))`))
  lead.set({ checks: [tabs(breaks)] })
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  assert.match(await lead.red(['try']), /a price is two for each hour/)
})

test('a mend that does not help or breaks off is asked once and stays red, and what it left half done is not taken', LIMIT, async (t) => {
  const lead = toy(t)
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  const text = lead.read('src/price.ts')
  const note = `import { appendFileSync, writeFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(lead.log)}, 'mend\\n')\n`
  const programs = { nothing: note, broken: `${note}for (const f of process.argv.slice(2)) writeFileSync(f, 'half')\nprocess.exit(1)\n` }
  for (const [n, [name, code]] of Object.entries(programs).entries()) {
    lead.set({ checks: [tabs(lead.program(`${name}.mjs`, code))] })
    const out = await lead.red(['try'])
    assert.match(out, /NO {2}no tabs \([^]*a tab[^]*red checks: no tabs/, name)
    assert.equal(lead.read('src/price.ts'), text, name)
    assert.equal(lead.times('mend'), n + 1, name)
  }
})

test('without a mend a red check is only told, and a quick run never mends', LIMIT, async (t) => {
  const lead = toy(t)
  lead.change('src/price.ts', 'return sum\n', 'return\tsum\n')
  const text = lead.read('src/price.ts')
  assert.match(await lead.red(['try']), /NO {2}no tabs \([^]*a tab/)
  assert.equal(lead.read('src/price.ts'), text)
  lead.set({ checks: [tabs(lead.program('untab.mjs', untab(lead.log)))] })
  assert.match(await lead.red(['quick', 'price/']), /NO {2}no tabs \([^]*a tab/)
  assert.equal(lead.read('src/price.ts'), text)
  assert.deepEqual(mends(lead), [])
})

// 6 and 7: what never ends

const gone = (pid) => {
  try {
    return process.kill(pid, 0) && false
  } catch (error) {
    return error.code === 'ESRCH'
  }
}

test('files that never end are stopped and named with their last case, and every other file has its answer', LIMIT, async (t) => {
  const lead = toy(t)
  // Two at once: as many as the toy has lanes, so nothing goes on unless they are stopped. Big, so that they go first.
  const big = `// ${'x'.repeat(4000)}\n`
  lead.write('promises/price/round.test.ts', promises(lead.log, `it('this one ended long ago', () => {})
it('goes round for ever', () => { asked('round'); asked('pid ' + process.pid); ${spin} })
${big}`))
  lead.write('promises/price/loading.test.ts', promises(lead.log, `asked('loading')\nasked('pid ' + process.pid)\n${spin}\nit('is never reached', () => {})\n${big}`))
  const names = ['one', 'two', 'three', 'four']
  for (const name of names) lead.write(`promises/price/${name}.test.ts`, promises(lead.log, `it('answer ${name}', () => { asked('${name}') })`))
  lead.write('promises/price/real.test.ts', promises(lead.log, `it('one is two', () => { expect(1).toBe(2) })`))
  const since = Date.now()
  const out = await lead.red(['try'], { GUT_STOP_QUIET: '8000' })
  assert.ok(Date.now() - since < ENDLESS - 5000, 'they were waited for')
  assert.match(out, /round\.test\.ts/)
  assert.match(out, /goes round for ever/)
  assert.doesNotMatch(out, /this one ended long ago/)
  assert.match(out, /loading\.test\.ts/)
  assert.match(out, /stopped/i)
  assert.match(out, /one is two/, 'a red elsewhere is still told')
  for (const name of names) {
    assert.equal(lead.times(name), 1, `${name} has no answer`)
    assert.doesNotMatch(out, new RegExp(`${name}\\.test\\.ts[^\\n]*(stopped|no answer)`))
  }
  for (const name of ['round', 'loading']) assert.equal(lead.times(name), 1, `${name} was started again`)
  for (const line of lead.lines().filter((one) => one.startsWith('pid '))) await until(() => gone(Number(line.slice(4))), `the end of ${line}`, 5000)
})

test('a file with a known time is stopped after five times that and the least, and a landing says no', LIMIT, async (t) => {
  const lead = toy(t)
  const file = (body) => promises(lead.log, `it('counts the loaves', () => { ${body} })`)
  lead.write('promises/price/loaves.test.ts', file(''))
  await lead.green(['try'])
  lead.write('promises/price/loaves.test.ts', file(spin))
  const since = Date.now()
  const out = await lead.red(['land', 'the loaves'], { GUT_STOP_LEAST: '6000' })
  assert.ok(Date.now() - since < ENDLESS - 5000, 'it was waited for')
  assert.match(out, /loaves\.test\.ts/)
  assert.match(out, /counts the loaves/)
  assert.doesNotMatch(out, /landed as/)
  // Stopped is nothing that is remembered as an answer.
  lead.write('promises/price/loaves.test.ts', file(''))
  assert.match(await lead.green(['land', 'the loaves']), /landed as/)
})

test('a file that is only slower than usual, or finishes case after case, is not stopped', LIMIT, async (t) => {
  const lead = toy(t)
  const sleeps = (ms) => promises(lead.log, `it('kneads', async () => { await sleep(${ms}) })`)
  lead.write('promises/price/dough.test.ts', sleeps(2500))
  lead.write('promises/price/quick.test.ts', sleeps(10))
  await lead.green(['try'])
  // Over the least and under five times what it took; and many times what it took, but under the least.
  lead.write('promises/price/dough.test.ts', sleeps(8000))
  lead.write('promises/price/quick.test.ts', sleeps(1500))
  // No known time, longer in all than the quiet that stops, and never quiet for so long.
  lead.write('promises/price/steady.test.ts', promises(lead.log, Array.from({ length: 5 }, (_, n) => `it('loaf ${n}', async () => { await sleep(2000) })`).join('\n')))
  assert.doesNotMatch(await lead.green(['try'], { GUT_STOP_LEAST: '6000', GUT_STOP_QUIET: '7000' }), /stopped/i)
})

test('a quick run that stands still tells the last case that began, whether it spins or waits', LIMIT, async (t) => {
  const lead = toy(t)
  for (const [name, body] of [['spins', spin], ['waits', `await sleep(${ENDLESS})`]])
    lead.write(`promises/price/${name}.test.ts`, promises(lead.log, `it('ended before ${name}', () => {})\nit('for ever ${name}', async () => { ${body} })`))
  const since = Date.now()
  const out = await lead.red(['quick', 'price/spins', 'price/waits', '--late', '0.15'])
  assert.ok(Date.now() - since < ENDLESS - 5000)
  assert.match(out, /for ever spins/)
  assert.match(out, /for ever waits/)
  assert.equal(count(out, 'ended before'), 0, out)
})

// 8: one PATH

/** Windows as a list of what is there; case and the kind of slash are no matter to it. */
function windows(git) {
  const flat = (path) => path.replaceAll('/', '\\').replace(/\\+$/, '').toLowerCase()
  const inGit = ['', 'cmd', 'cmd\\git.exe', 'bin', 'bin\\git.exe', 'bin\\bash.exe', 'bin\\sh.exe', 'usr', 'usr\\bin', 'usr\\bin\\bash.exe', 'usr\\bin\\sh.exe', 'usr\\bin\\env.exe', 'mingw64', 'mingw64\\bin', 'mingw64\\bin\\git.exe']
  const there = new Set(git ? inGit.map((name) => flat(`${git}\\${name}`)) : [])
  return { flat, exists: (path) => there.has(flat(String(path))) }
}
const pathOf = (env) => {
  const keys = Object.keys(env).filter((key) => key.toLowerCase() === 'path')
  assert.equal(keys.length, 1, `one PATH, not ${keys}`)
  return env[keys[0]].split(';')
}

test('on Windows a test finds the tools of Git in the same order from PowerShell and from Git Bash, and no folder of the caller is lost', async () => {
  const { samePath } = await import('../lib/path.mjs')
  for (const git of ['C:\\Program Files\\Git', 'D:\\Tools\\My Git']) {
    const { flat, exists } = windows(git)
    const plain = ['C:\\Windows\\System32', 'C:\\Windows', `${git}\\cmd`, 'C:\\Users\\me\\nodejs', 'C:\\Users\\me\\a b']
    const callers = {
      PowerShell: { Path: plain.join(';') },
      'Git Bash': { PATH: [`${git}\\mingw64\\bin`, `${git}\\usr\\bin`, 'C:\\Users\\me\\bin', ...plain].join(';') },
      'Git Bash by its other door': { PATH: [`${git}\\usr\\bin`, `${git}\\bin`, ...plain].join(';') },
      'behind the rest, in small letters': { Path: [...plain, `${git}\\usr\\bin`.toLowerCase()].join(';') },
    }
    const shared = [...plain, `${git}\\usr\\bin`, `${git}\\bin`].map(flat)
    const orders = Object.entries(callers).map(([name, given]) => {
      const env = { ...given, HOME: 'kept' }
      const was = JSON.stringify(env)
      const made = samePath({ platform: 'win32', env, exists })
      assert.equal(JSON.stringify(env), was, `${name}: what was given is not changed`)
      assert.equal(made.HOME, 'kept')
      const path = pathOf(made).map(flat)
      for (const one of Object.values(given)[0].split(';')) assert.ok(path.includes(flat(one)), `${name} lost ${one}`)
      for (const one of shared) assert.ok(path.includes(one), `${name} does not find ${one}`)
      // The first of two is the one that is found.
      return shared.toSorted((a, b) => path.indexOf(a) - path.indexOf(b))
    })
    for (const order of orders) assert.deepEqual(order, orders[0])
    assert.deepEqual(orders[0].filter((one) => plain.map(flat).includes(one)), plain.map(flat), 'the folders of the caller keep their own order')
  }
})

test('without Git, or on another system, the PATH is exactly what the caller had', async () => {
  const { samePath } = await import('../lib/path.mjs')
  const none = { Path: 'C:\\Windows\\System32;C:\\Users\\me\\nodejs' }
  assert.deepEqual(samePath({ platform: 'win32', env: none, exists: () => false }), none)
  for (const platform of ['linux', 'darwin']) {
    const env = { PATH: '/usr/local/bin:/usr/bin:/home/me/a b', Path: 'another variable there' }
    assert.deepEqual(samePath({ platform, env, exists: () => true }), env)
  }
})

const seesPath = (file) => `import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
it('sees a path', () => { writeFileSync(${JSON.stringify(file)}, process.env.PATH ?? '') })
`

test('a promise sees every folder of the PATH gut was started with', LIMIT, async (t) => {
  const lead = toy(t)
  const seen = join(lead.base, 'path.txt')
  lead.write('promises/price/path.test.ts', seesPath(seen))
  const own = Object.keys(process.env).find((key) => key.toLowerCase() === 'path')
  const mine = [join(lead.base, 'my tools'), ...process.env[own].split(delimiter).filter(Boolean), join(lead.base, 'last')]
  await lead.green(['quick', 'price/path'], { [own]: mine.join(delimiter) })
  const got = readFileSync(seen, 'utf8').split(delimiter)
  for (const one of mine) assert.ok(got.includes(one), `lost: ${one}`)
})

test('on this Windows a promise finds the tools of Git from a PATH without them', { ...LIMIT, skip: process.platform !== 'win32' && 'only on Windows' }, async (t) => {
  const lead = toy(t)
  const seen = join(lead.base, 'path.txt')
  lead.write('promises/price/path.test.ts', seesPath(seen))
  const own = Object.keys(process.env).find((key) => key.toLowerCase() === 'path')
  const plain = process.env[own].split(';').filter((one) => one && !/\\git\\(usr\\bin|bin|mingw64\\bin)\\?$/i.test(one))
  await lead.green(['quick', 'price/path'], { [own]: plain.join(';') })
  const got = readFileSync(seen, 'utf8')
  assert.match(got, /\\usr\\bin(;|$)/i)
  assert.match(got, /\\Git\\bin(;|$)/i)
})
