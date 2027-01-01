// Found by who read group 3 of package 158 and wrote none of it, 1 January 2027. First what is wrong, each red when it was
// written; then promises that were green at once: each stops a wrong version that the promises before it let through.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

const PRICE = 'src/price.ts'
const RATE = 'src/rate.ts'
const MORE = 'promises/price/more.test.ts'
const promise = (name, hours, sum) => `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('${name}', () => { expect(price(${hours})).toBe(${sum}) })
`
const canRefuse = { skip: (process.platform === 'win32' || process.getuid?.() === 0) && 'a folder that lets nothing in needs the rights of Linux, and not root' }
/** As when a program holds a file there: nothing can be written into this folder while work runs. */
function whileHeld(place, folder, work) {
  chmodSync(join(place.root, folder), 0o555)
  try {
    return work()
  } finally {
    chmodSync(join(place.root, folder), 0o755)
  }
}

// ---- wrong: red when written

// Changed on the lead's word, 1 January 2027: a helper is handed things by one folder only. Joining what two leads hand, each
// not knowing of the other, took the first one's work away; a refusal before anything is written cannot.
test('a second lead that would hand something to a helper is refused, and what the first lead handed there stays', (t) => {
  const lead = startedToy(t)
  const second = lead.place('second', 'lead')
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  lead.write(MORE, promise('one hour is five', 1, 5))
  const helper = lead.place('helper', 'builder', 'price', '--with-mine')
  second.change('src/name.ts', "'toy'", "'to' + 'y'")
  const { ok, out } = second.gut('hand', helper.root)
  assert.equal(ok, false)
  assert.ok(/NO {2}only /.test(out) && out.includes(lead.root), out)
  assert.match(helper.read('src/name.ts'), /'toy'/, out)
  assert.match(helper.read(RATE), /1 \+ 1/, out)
  assert.ok(existsSync(join(helper.root, MORE)), out)
})

test('a lead that brings a helper\'s folder gets or is told what another lead had handed there and it has not itself', (t) => {
  const lead = startedToy(t)
  const first = lead.place('first', 'lead')
  first.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  const helper = first.place('helper', 'builder', 'price', '--with-mine')
  helper.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  // From outside: Windows keeps a folder that somebody stands in.
  lead.fine('drop', first.root, '--anyway')
  const refused = lead.gut('hand', helper.root)
  assert.ok(!refused.ok && /that folder is gone, so bring/.test(refused.out), refused.out)
  const { out } = lead.gut('bring', helper.root)
  assert.match(lead.read(PRICE), /0 \+ sum/)
  assert.ok(/1 \+ 1/.test(lead.read(RATE)) || out.includes(RATE), `the only copy is in the helper's folder, and nobody says so: ${out}`)
})

test('a file that could not be written when it was handed is not taken for the helper\'s word against the lead\'s once that has landed', canRefuse, (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  const { ok, out } = whileHeld(helper, 'src', () => lead.gut('hand', helper.root))
  lead.fine('land', 'a rate')
  helper.fine('take')
  assert.equal(helper.read(RATE), lead.read(RATE), `the hand ended ${ok ? 'well' : 'red'}: ${out}\nthe helper's next landing takes the lead's back:\n${helper.gut('diff').out}`)
})

test('the same on Windows, where a program has the file open: the helper then lands its own, and the lead\'s landing still stands', { skip: process.platform !== 'win32' && 'only Windows refuses that' }, async (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  helper.change('src/name.ts', "'toy'", "'to' + 'y'")
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  const path = join(helper.root, RATE).replaceAll("'", "''")
  const program = spawn('powershell', ['-NoProfile', '-Command', `$f = [IO.File]::Open('${path}', 'Open', 'Read', 'Read'); [Console]::Out.WriteLine('open'); [void][Console]::In.ReadLine(); $f.Close()`])
  t.after(() => program.kill())
  await new Promise((done) => program.stdout.once('data', done))
  const { ok, out } = lead.gut('hand', helper.root)
  const closed = new Promise((done) => program.once('close', done))
  program.stdin.end('\n')
  await closed
  lead.fine('land', 'a rate')
  helper.fine('land', 'a name', '--no-guesses')
  lead.fine('take')
  assert.match(lead.read(RATE), /1 \+ 1/, `the hand ended ${ok ? 'well' : 'red'}: ${out}`)
})

test('the insides of code never lie in gut\'s own folder of a helper who works without them, also after a later hand', (t) => {
  const lead = startedToy(t)
  const builder = lead.place('builder', 'builder', 'price', '--empty')
  lead.change(PRICE, 'return sum\n', 'return sum + 0 // SECRET inside\n')
  lead.gut('hand', builder.root)
  const own = join(builder.root, '.gut')
  const files = readdirSync(own, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name))
  assert.deepEqual(files.filter((path) => readFileSync(path, 'utf8').includes('SECRET')), [])
})

test('what both folders took from a landing is no quarrel when the lead alone goes on in those lines and hands again', (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  helper.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  lead.change(PRICE, 'LEAST = 5', 'LEAST = 4 + 1')
  lead.fine('hand', helper.root)
  lead.change(PRICE, 'LEAST = 4 + 1', 'LEAST = 6 - 1')
  lead.fine('land', 'another form')
  helper.fine('take')
  lead.change(PRICE, 'LEAST = 6 - 1', 'LEAST = 10 / 2')
  const { out } = lead.gut('hand', helper.root)
  assert.match(helper.read(PRICE), /10 \/ 2[^]*0 \+ sum/, out)
})

// ---- green when written: each stops a wrong version

/** git as it is, but that it first runs the script in the file this gives, when there is one. */
function gitWithHook(t) {
  const real = spawnSync('which', ['git'], { encoding: 'utf8' }).stdout.trim()
  const was = process.env.PATH
  const folder = join(process.env.TMPDIR, `hooked-${process.pid}`)
  const hook = join(folder, 'hook')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'git'), `#!/bin/sh\n[ -f "${hook}" ] && . "${hook}"\nexec "${real}" "$@"\n`, { mode: 0o755 })
  process.env.PATH = `${folder}${delimiter}${was}`
  t.after(() => (process.env.PATH = was))
  return hook
}

test('what the helper writes while a hand is being worked out is not written over', { skip: process.platform === 'win32' && 'the stand-in for git is a script of Linux' }, (t) => {
  const hook = gitWithHook(t)
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  const own = join(helper.root, RATE)
  writeFileSync(hook, `case " $* " in *" ls-tree "*) rm "${hook}"; echo 'export const RATE = 4 / 2' > "${own}";; esac\n`)
  const { out } = lead.gut('hand', helper.root)
  assert.ok(!existsSync(hook), 'the helper wrote in that moment')
  assert.match(helper.read(RATE), /4 \/ 2/, out)
  assert.match(out, /both changed src\/rate\.ts/)
})

test('a hand that could not write is done whole by the next one, and a bring in between takes nothing away from the lead', canRefuse, (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  whileHeld(helper, 'src', () => lead.gut('hand', helper.root))
  const mine = lead.read(RATE)
  lead.fine('bring', helper.root)
  assert.equal(lead.read(RATE), mine)
  lead.fine('hand', helper.root)
  assert.equal(helper.read(RATE), mine)
})

test('a file of the helper that git leaves out there is not written over by one the lead hands', (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  helper.write('.gitignore', 'node_modules/\ndata/local.txt\n')
  helper.write('data/local.txt', 'theirs\n')
  lead.write('data/local.txt', 'mine\n')
  const { ok, out } = lead.gut('hand', helper.root)
  assert.equal(ok, false)
  assert.match(out, /both changed data\/local\.txt/)
  assert.equal(helper.read('data/local.txt'), 'theirs\n')
})

test('a file with marks that the lead has not taken out is not handed, whatever else it changed in it', (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  helper.change(PRICE, 'LEAST = 5', 'LEAST = 7')
  lead.change(PRICE, 'LEAST = 5', 'LEAST = 6')
  lead.gut('bring', helper.root)
  lead.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  const was = helper.read(PRICE)
  assert.equal(lead.gut('hand', helper.root).ok, false)
  assert.equal(helper.read(PRICE), was)
})

test('bytes that both changed stay the helper\'s however often the lead brought them without settling it', (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  helper.write('data/bytes.bin', 'a\0theirs')
  lead.write('data/bytes.bin', 'a\0mine')
  lead.gut('bring', helper.root)
  lead.gut('bring', helper.root)
  const { out } = lead.gut('hand', helper.root)
  assert.match(out, /both changed data\/bytes\.bin/)
  assert.equal(helper.read('data/bytes.bin'), 'a\0theirs')
})

test('a second bring, after the helper took a landing, brings only the helper\'s own and nothing of that landing', (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  helper.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  lead.fine('bring', helper.root)
  const other = lead.place('other', 'lead')
  other.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  other.fine('land', 'the same tax')
  helper.fine('take')
  helper.change('src/name.ts', "'toy'", "'to' + 'y'")
  assert.match(lead.fine('bring', helper.root), /^brought src\/name\.ts$/m)
  assert.doesNotMatch(lead.read('src/tax.ts'), /10 \* 10/)
})

test('a file that landed in another form and was put back since is handed no longer: a landing touched it', (t) => {
  const lead = startedToy(t)
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  const helper = lead.place('helper', 'builder', 'price', '--with-mine')
  const other = lead.place('other', 'lead')
  other.change(RATE, 'RATE = 2', 'RATE = 4 / 2')
  other.fine('land', 'a form')
  other.change(RATE, 'RATE = 4 / 2', 'RATE = 2')
  other.fine('land', 'and back')
  helper.fine('take')
  assert.equal(helper.read(RATE), 'export const RATE = 2\n')
  assert.match(helper.fine('diff'), /^0 files changed since /m)
})

test('what puts a check right leaves a handed file as it is and mends only the helper\'s own', (t) => {
  const lead = startedToy(t)
  const config = JSON.parse(readFileSync(join(lead.base, 'gut.json'), 'utf8'))
  config.checks = [{ name: 'no tabs', run: ['tabs.mjs'], mend: ['untab.mjs'], files: '\\.ts$' }]
  lead.write('untab.mjs', "import { readFileSync, writeFileSync } from 'node:fs'\nfor (const f of process.argv.slice(2)) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\\t', '  '))\n")
  lead.fine('land', 'what takes tabs out')
  writeFileSync(join(lead.base, 'gut.json'), JSON.stringify(config))
  lead.fine('settings', join(lead.base, 'gut.json'))
  lead.change(RATE, 'RATE = 2', 'RATE =\t2')
  const helper = lead.place('helper', 'builder', 'price', '--with-mine')
  helper.change(PRICE, '  return sum\n', '\treturn sum\n')
  const { out } = helper.gut('try', 'price')
  assert.doesNotMatch(helper.read(PRICE), /\t/, out)
  assert.match(helper.read(RATE), /\t/, out)
})

test('a red promise that was handed is nothing its reader found', (t) => {
  const lead = startedToy(t)
  lead.write(MORE, promise('one hour is six', 1, 6))
  const reader = lead.place('reader', 'reader', 'price', '--with-mine')
  const { ok, out } = reader.gut('found', 'who buys one hour')
  assert.equal(ok, false)
  assert.match(out, /write the red test/)
})

test('a landing of exactly what was read while it was only handed does not say that somebody else read something older', (t) => {
  const lead = startedToy(t)
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  lead.place('reader', 'reader', 'price', '--with-mine').fine('read', 'nothing')
  const out = lead.fine('land', 'a rate')
  assert.match(out, /price: never attacked/)
  assert.doesNotMatch(out, /read by somebody else/)
})

test('a folder that was dropped while it was held stays when the lead has changed or lost what was handed there since', canRefuse, (t) => {
  const was = process.env.GUT_HELD_AGAIN
  process.env.GUT_HELD_AGAIN = '0'
  t.after(() => (was === undefined ? delete process.env.GUT_HELD_AGAIN : (process.env.GUT_HELD_AGAIN = was)))
  const lead = startedToy(t)
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  mkdirSync(join(lead.base, 'in'))
  const helper = lead.place('in/helper', 'reader', 'price', '--with-mine')
  const inside = { root: lead.base }
  whileHeld(inside, 'in', () => assert.match(lead.gut('drop', helper.root).out, /a program holds/))
  lead.change(RATE, '1 + 1', '4 / 2')
  lead.fine('log')
  lead.fine('log')
  assert.match(helper.read(RATE), /1 \+ 1/)
})

test('of folders that handed one another the same file, one always stays with the last copy, and a chain goes from its end', (t) => {
  const lead = startedToy(t)
  const second = lead.place('second', 'lead')
  lead.change(RATE, 'RATE = 2', 'RATE = 1 + 1')
  lead.fine('hand', second.root)
  const helper = second.place('helper', 'reader', 'price')
  second.write(RATE, second.read(RATE).replace('1 + 1', '3 - 1'))
  second.fine('hand', helper.root)
  second.write(RATE, second.read(RATE).replace('3 - 1', '1 + 1'))
  assert.match(lead.gut('drop', helper.root).out, /NO {2}1 files there have not landed/)
  second.fine('hand', helper.root)
  lead.fine('drop', helper.root)
  // Back to what landed here, and then from the second: now each says it has it from the other.
  lead.write(RATE, 'export const RATE = 2\n')
  second.fine('hand', lead.root)
  assert.match(lead.read(RATE), /1 \+ 1/)
  second.fine('drop', lead.root)
  assert.match(lead.clone.gut('drop', second.root).out, /NO {2}1 files there have not landed/)
  assert.match(second.read(RATE), /1 \+ 1/)
})
