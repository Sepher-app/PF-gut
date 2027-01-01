// Another branch into the lead's folder: nothing lost of either side, everything either side reaches is asked.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

/** A branch in the clone that changes some files, made by plain git in a folder beside it. */
function branch(lead, name, change) {
  const folder = join(lead.base, `git-${name}`)
  lead.clone.git('worktree', 'add', '-q', folder, ...(lead.clone.git('branch', '--list', name) ? [name] : ['-b', name, 'main']))
  change(Object.assign(Object.create(lead), {
    write: (file, text) => lead.write.call(null, join('..', `git-${name}`, file), text),
  }), folder)
  lead.clone.git('-C', folder, 'add', '-A')
  lead.clone.git('-C', folder, 'commit', '-qm', name)
  lead.clone.git('worktree', 'remove', '--force', folder)
}

test('a branch is joined with both sides in every file, asked by all it reaches, and brings only what is new the next time', (t) => {
  const lead = startedToy(t)
  lead.change('src/price.ts', 'const LEAST = 5', 'const LEAST = 2 + 3')
  lead.write('lists/names.txt', 'one\nours\n')
  lead.fine('land', 'ours')
  branch(lead, 'side', ({ write }) => {
    write('src/price.ts', lead.clone.git('show', 'main:src/price.ts').replace('return sum\n', 'return 0 + sum\n') + '\n')
    write('src/rate.ts', 'export const RATE = 3\n')
    write('lists/names.txt', 'one\ntheirs\n')
  })
  const out = lead.fine('join', 'side')
  assert.match(out, /side at \w+ is in this folder: 2 files of code, 0 promise files, 1 others/)
  assert.match(lead.read('src/price.ts'), /2 \+ 3[^]*0 \+ sum/)
  assert.match(lead.read('lists/names.txt'), /ours[^]*theirs|theirs[^]*ours/, 'the project says both sides of a list stay')
  assert.match(lead.gut('join', 'side').out, /joined here and has not landed/)
  assert.match(lead.gut('land', 'join side').out, /a price is two/, 'their rate breaks our promise')
  lead.write('src/rate.ts', 'export const RATE = 2\n')
  lead.fine('land', 'join side')
  assert.equal(lead.clone.git('log', '-1', '--format=%P', 'day').split(' ').length, 2)
  assert.match(lead.clone.git('log', '-1', '--format=%B', 'day'), /Joins: side at \w+/)
  assert.match(lead.fine('join', 'side'), /side is in day already/)
  branch(lead, 'side', ({ write }) => write('src/name.ts', "export const name = () => 'to' + 'y'\n"))
  assert.match(lead.fine('join', 'side'), /1 files of code, 0 promise files, 0 others/)
  lead.fine('join', '--off')
  assert.match(lead.read('src/name.ts'), /'toy'/)
  assert.match(lead.fine('land', 'nothing'), /nothing to land/)
})

test('the same lines on both sides come with marks, a file gone on one side is named, and neither lands unseen', (t) => {
  const lead = startedToy(t)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  lead.fine('land', 'ours')
  branch(lead, 'side', ({ write }, folder) => {
    write('src/rate.ts', 'export const RATE = 4 / 2\n')
    lead.clone.git('-C', folder, 'rm', '-q', 'src/name.ts', 'test/name.test.ts')
  })
  const { ok, out } = lead.gut('join', 'side')
  assert.equal(ok, false)
  assert.match(out, /where the marks stand: src\/rate\.ts\n[^]*gone or no text on the other, so look at each: src\/name\.ts/)
  assert.match(lead.gut('land', 'join').out, /marks of two sides still stand in src\/rate\.ts/)
  const own = lead.place('own', 'builder', 'tax')
  assert.match(own.gut('join', 'side').out, /the lead joins branches/)
})

test('what waits for its part on the other day branch waits here too, from another clone as well', (t) => {
  const lead = startedToy(t)
  const there = startedToy(t)
  const writer = there.place('writer', 'promises', 'price')
  writer.write('promises/price/most.test.ts', "import { expect, it } from 'vitest'\nimport { price } from '../../src/price'\nit('never over a hundred', () => { expect(price(90)).toBe(100) })\n")
  writer.fine('land', 'a most', '--until-built', 'nobody built it')
  // Two toys begin apart: the same history first.
  lead.clone.git('fetch', '-q', there.clone.root, 'day')
  lead.clone.git('update-ref', 'refs/heads/day', 'FETCH_HEAD~1')
  const own = lead.place('own', 'lead')
  own.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  own.fine('land', 'the same tax')
  assert.match(own.fine('join', 'day', '--from', there.clone.root), /1 promises there wait for price to be built/)
  assert.match(own.fine('land', 'join the other day'), /1 red as expected[^]*landed as/)
  assert.match(own.gut('status', 'price').out, /1 promises wait until it is built/)
  assert.ok(existsSync(join(own.root, 'promises/price/most.test.ts')))
})

test('a promise that was built here never waits again because the other branch still waits for it', (t) => {
  const lead = startedToy(t)
  const writer = lead.place('writer', 'promises', 'price')
  writer.write('promises/price/most.test.ts', "import { expect, it } from 'vitest'\nimport { price } from '../../src/price'\nit('never over a thousand', () => { expect(price(900)).toBe(1000) })\n")
  writer.fine('land', 'a most', '--until-built', 'nobody built it')
  lead.clone.git('branch', 'side', 'day')
  lead.fine('take')
  lead.change('src/price.ts', 'return sum\n', 'return Math.min(sum, 1000)\n')
  lead.change('promises/price/price.test.ts', 'h < 50', 'h < 40')
  lead.fine('land', 'the most is built', '--part', 'price')
  branch(lead, 'side', ({ write }) => write('src/name.ts', "export const name = () => 'to' + 'y'\n"))
  assert.doesNotMatch(lead.fine('join', 'side'), /wait for/)
  lead.fine('land', 'join')
  lead.change('src/price.ts', 'Math.min(sum, 1000)', 'sum')
  assert.match(lead.gut('land', 'the most is gone').out, /never over a thousand[^]*not green/)
})

test('where trains run, a try after a join asks both sides too, and what was made since the join is not undone unsaid', (t) => {
  const lead = startedToy(t)
  const settings = join(lead.base, 'gut.json')
  writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), trains: true }))
  lead.fine('settings', settings)
  branch(lead, 'side', ({ write }) => write('packages/shared/index.ts', 'export const TAX = 20\n'))
  lead.fine('join', 'side')
  assert.match(lead.gut('try').out, /tax is a tenth on top/)
  assert.equal(lead.gut('land', 'join').ok, false)
  lead.write('src/new.ts', 'export const one = 1\n')
  assert.match(lead.gut('join', '--off').out, /changed here since the join[^]*src\/new\.ts/)
  assert.ok(existsSync(join(lead.root, 'src/new.ts')))
  lead.fine('join', '--off', '--anyway')
  assert.match(lead.read('packages/shared/index.ts'), /10/)
})
