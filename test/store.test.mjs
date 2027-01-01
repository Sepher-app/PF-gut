import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { bin, makeToy, startedToy } from './toy.mjs'

test('a day does not start red', (t) => {
  const clone = makeToy(t)
  clone.change('src/name.ts', "'toy'", "'boy'")
  clone.git('commit', '-qam', 'red')
  const begun = clone.begin()
  assert.equal(begun.ok, false)
  assert.match(begun.out, /starts red/)
})

test('a red change does not land; a green one does, as a commit, and others take it', (t) => {
  const lead = startedToy(t)
  const one = lead.place('one', 'builder')
  const two = lead.place('two', 'builder')
  one.change('src/price.ts', 'hours * RATE', 'hours + RATE')
  const red = one.gut('land', 'a wrong sum', '--no-guesses')
  assert.equal(red.ok, false)
  assert.match(red.out, /never under five/)
  assert.ok(red.out.length < 2500, 'a red answer is short')
  one.change('src/price.ts', 'hours + RATE', 'RATE * hours')
  assert.match(one.fine('land', 'the sum turned round', '--guesses', 'none of the words'), /landed as \w+ on day/)
  assert.match(two.fine('take'), /took src\/price.ts/)
  assert.match(two.read('src/price.ts'), /RATE \* hours/)
  const { clone } = lead
  assert.match(clone.git('log', '-1', '--format=%B', 'day'), /the sum turned round[^]*Role: builder[^]*Guesses: none of the words/)
  assert.equal(clone.git('diff', '--name-only', 'main', 'day'), 'src/price.ts')
  assert.equal(clone.git('status', '--porcelain'), '', 'the clone itself is left alone')
})

test('a builder has to say what it guessed', (t) => {
  const builder = startedToy(t).place('one', 'builder')
  builder.change('src/price.ts', 'hours * RATE', 'RATE * hours')
  assert.match(builder.gut('land', 'turned').out, /had to guess/)
})

test('two agents landing at the same moment both land, one after the other', async (t) => {
  const lead = startedToy(t)
  const one = lead.place('one', 'builder')
  const two = lead.place('two', 'builder')
  one.change('src/price.ts', 'hours * RATE', 'RATE * hours')
  two.change('src/name.ts', "=> 'toy'", "=> 'to' + 'y'")
  const both = await Promise.all([one, two].map((p) => p.later('land', 'a change', '--no-guesses')))
  assert.deepEqual(both.map((b) => b.ok), [true, true], both.map((b) => b.out).join('\n'))
  lead.fine('take')
  assert.match(lead.read('src/price.ts'), /RATE \* hours/)
  assert.match(lead.read('src/name.ts'), /'to' \+ 'y'/)
})

test('two changes to one file: joined when apart, handed back when they touch', (t) => {
  const lead = startedToy(t)
  const [one, two, three] = ['one', 'two', 'three'].map((n) => lead.place(n, 'builder'))
  one.change('src/price.ts', 'const LEAST = 5', 'const LEAST = 4 + 1')
  one.write('lists/names.txt', 'one\nfrom one\n')
  one.fine('land', 'one', '--no-guesses')
  two.change('src/price.ts', 'return sum\n', 'return Math.max(sum, 0)\n')
  two.write('lists/names.txt', 'one\nfrom two\n')
  two.fine('land', 'two', '--no-guesses')
  assert.match(two.read('src/price.ts'), /4 \+ 1[^]*Math.max/)
  assert.match(two.read('lists/names.txt'), /from one[^]*from two|from two[^]*from one/)
  three.change('src/price.ts', 'const LEAST = 5', 'const LEAST = 6 - 1')
  const apart = three.gut('land', 'three', '--no-guesses')
  assert.equal(apart.ok, false)
  assert.match(apart.out, /also changed src\/price.ts/)
  assert.match(three.read('src/price.ts'), /6 - 1/)
  assert.match(three.fine('take', '--marked'), /where the marks stand: src\/price.ts/)
  assert.match(three.read('src/price.ts'), /<{7}[^]*6 - 1[^]*4 \+ 1[^]*>{7}/)
  assert.match(three.gut('land', 'three', '--no-guesses').out, /marks of two sides still stand in src\/price.ts/)
  three.write('src/price.ts', three.read('src/price.ts').replace(/<{7}.*\n([^]*?)={7}\n[^]*?>{7}.*\n/, '$1'))
  assert.match(three.fine('land', 'three', '--no-guesses'), /landed as/)
})

test('the same file on both sides is nothing to put together: a new one and a changed one', (t) => {
  const lead = startedToy(t)
  const [one, two] = ['one', 'two'].map((n) => lead.place(n, 'builder'))
  for (const who of [one, two]) {
    who.write('lists/new.txt', 'new\n')
    who.write('lists/names.txt', 'all other\n')
  }
  one.fine('land', 'one', '--no-guesses')
  two.change('src/price.ts', 'const LEAST = 5', 'const LEAST = 4 + 1')
  assert.doesNotMatch(two.fine('take'), /also changed/)
  assert.equal(two.read('lists/new.txt'), 'new\n')
  assert.match(two.fine('land', 'two', '--no-guesses'), /landed as/)
  assert.match(two.read('src/price.ts'), /4 \+ 1/)
})

test('the lead brings what an agent made on an older version, and later only what is new', (t) => {
  const lead = startedToy(t)
  const agent = lead.place('one', 'builder')
  lead.change('src/price.ts', 'const LEAST = 5', 'const LEAST = 4 + 1')
  lead.fine('land', 'one', '--no-guesses')
  agent.change('src/price.ts', 'return sum\n', 'return Math.max(sum, 0)\n')
  agent.write('src/more.ts', 'export const more = 1\n')
  assert.match(lead.fine('bring', agent.root), /src\/more.ts/)
  assert.match(lead.read('src/price.ts'), /4 \+ 1[^]*Math.max/)
  lead.change('src/more.ts', 'more = 1', 'more = 2')
  assert.match(lead.fine('bring', agent.root), /nothing new/)
  agent.write('src/least.ts', 'export const least = 1\n')
  agent.change('src/more.ts', 'more = 1', 'more = 3')
  const both = lead.gut('bring', agent.root)
  assert.equal(both.ok, false)
  assert.match(both.out, /by hand[^]*src\/more.ts/)
  assert.match(lead.read('src/more.ts'), /<<<<<<<[^]*more = 2[^]*more = 3/)
  assert.match(lead.read('src/least.ts'), /least = 1/)
  assert.match(agent.read('src/more.ts'), /more = 3/)
  assert.equal(agent.gut('bring', lead.root).ok, false)
})

test('an old version comes back by landing it', (t) => {
  const lead = startedToy(t)
  lead.change('src/price.ts', 'hours * RATE', 'RATE * hours')
  lead.write('src/more.ts', 'export const more = 1\n')
  lead.fine('land', 'turned')
  lead.fine('back', 'main')
  lead.fine('land', 'turned back')
  assert.match(lead.read('src/price.ts'), /hours \* RATE/)
  assert.equal(existsSync(join(lead.root, 'src/more.ts')), false)
  assert.equal(lead.clone.git('diff', '--name-only', 'main', 'day'), '')
})

test('hidden tests never reach a builder, and stay when it lands', (t) => {
  const lead = startedToy(t)
  const builder = lead.place('one', 'builder', 'price')
  assert.equal(existsSync(join(builder.root, 'test/hidden')), false)
  assert.equal(existsSync(join(lead.root, 'test/hidden/price.test.ts')), true)
  assert.match(lead.git('ls-files'), /src\/price.ts/, 'the lead can ask git')
  assert.throws(() => builder.git('ls-files'), /not a git repository/)
  builder.change('src/price.ts', 'hours * RATE', 'RATE * hours')
  builder.fine('land', 'turned', '--no-guesses')
  assert.match(lead.clone.git('ls-tree', '-r', '--name-only', 'day'), /test\/hidden\/price.test.ts/)
  lead.change('test/hidden/price.test.ts', '200)', '200 + 0)')
  lead.fine('land', 'the exam changed')
  assert.doesNotMatch(builder.fine('take'), /hidden/)
  assert.equal(lead.git('diff', '--name-only', 'HEAD'), '', 'and its git knows what landed')
  assert.equal(existsSync(join(builder.root, 'test/hidden')), false)
})

test("a place uses its own copy of the project's packages, and dropping it harms nothing", (t) => {
  const lead = startedToy(t)
  const one = lead.place('one', 'builder')
  one.change('packages/shared/index.ts', '10', '20')
  assert.equal(one.gut('try').ok, false, "the place's own package counts")
  assert.equal(lead.gut('try', '--all').ok, true, "and nobody else's")
  lead.fine('drop', one.root, '--anyway')
  assert.equal(existsSync(one.root), false)
  for (const kept of ['packages/shared/index.ts', 'node_modules/vitest/package.json', 'node_modules/@toy/shared/index.ts'])
    assert.ok(existsSync(join(lead.clone.root, kept)), kept)
})

test('a second day branch takes what another clone tried of exactly the same version, and of no other', (t) => {
  const { clone: first } = startedToy(t)
  const second = join(first.base, 'second')
  const git = (...args) => spawnSync('git', ['-c', 'user.name=toy', '-c', 'user.email=toy@example.test', ...args], { cwd: second, encoding: 'utf8' })
  first.git('clone', '-q', '.', second)
  git('commit', '-q', '--allow-empty', '-m', 'another version')
  const begin = (branch, ...more) => {
    const args = ['begin', branch, join(first.base, `${branch}-lead`), '--with', join(first.base, 'gut.json'), '--tried-in', first.root, ...more]
    const run = spawnSync(process.execPath, [bin, ...args], { cwd: second, encoding: 'utf8' })
    return { ok: run.status === 0, out: run.stdout + run.stderr }
  }
  const other = begin('other')
  assert.equal(other.ok, false)
  assert.match(other.out, /never tried/)
  assert.equal(git('branch', '--list', 'other').stdout, '', 'nothing was begun')
  const same = begin('evening', '--from', 'HEAD~1')
  assert.ok(same.ok, same.out)
  assert.match(same.out, /its record is taken/)
  const kept = (folder) => readdirSync(join(folder, '.git', 'gut', 'uses'))
  assert.deepEqual(kept(second), kept(first.root))
})
