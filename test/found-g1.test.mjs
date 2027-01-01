// Group 1 of package 158, its reading, 1 January 2027. What was red on that day stands first, under "found"; what was
// green already stands below it, under "holds", each against a wrong version that the promises before it let through.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { makeToy, startedToy } from './toy.mjs'

const noLinks = { skip: process.platform === 'win32' && 'a link needs a right here' }
const settingsOf = (toy) => join(toy.base, 'gut.json')
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
/** A day that began with more files, links and settings than the toy has. */
function dayWith(t, make, more = {}) {
  const clone = makeToy(t)
  make(clone)
  clone.git('add', '-A')
  clone.git('commit', '-qm', 'more')
  const settings = read(settingsOf(clone))
  writeFileSync(settingsOf(clone), JSON.stringify({ ...settings, ...more, parts: { ...settings.parts, ...more.parts } }))
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  return Object.assign(clone.lead, { clone })
}
const link = (place, to, path) => {
  mkdirSync(join(place.root, path, '..'), { recursive: true })
  symlinkSync(to, join(place.root, path))
}
const landed = (lead, path) => lead.clone.git('ls-tree', 'day', path).slice(0, 6)

// ---- found

test('found: a promise that asks git for something outside every project is as green in the folder of a helper as in that of the lead', (t) => {
  const lead = startedToy(t)
  lead.write('promises/price/git.test.ts', `import { spawnSync } from 'node:child_process'
import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('git reads its settings', () => {
  expect(price(3)).toBe(6)
  const { status, stderr } = spawnSync('git', ['config', '--list'], { encoding: 'utf8' })
  expect([status, stderr]).toEqual([0, ''])
})
`)
  lead.fine('land', 'a promise that starts git')
  const builder = lead.place('builder', 'builder', 'price')
  builder.change('src/price.ts', 'return sum\n', 'return sum * 1\n')
  const { ok, out } = builder.gut('try')
  assert.ok(ok, out)
})

test('found: what git leaves out in a folder is not deleted when another landing makes that folder a link', noLinks, (t) => {
  const lead = dayWith(t, (clone) => {
    clone.write('.gitignore', 'node_modules/\n*.log\n')
    clone.write('docs/new/a.md', 'new\n')
    clone.write('docs/old/a.md', 'old\n')
  })
  const behind = lead.place('behind', 'builder', 'price')
  behind.write('docs/old/notes.log', 'mine')
  rmSync(join(lead.root, 'docs/old'), { recursive: true })
  link(lead, 'new', 'docs/old')
  lead.fine('land', 'the old folder leads to the new one')
  behind.gut('take')
  assert.ok(existsSync(join(behind.root, 'docs/old/notes.log')), 'taken or refused, it is still there')
})

test('found: a helper who wrote after the lead did is named as left behind, also when a landing of somebody else came into the same file since', (t) => {
  const lead = startedToy(t)
  const file = 'promises/price/price.test.ts'
  const ago = (place, minutes) => utimesSync(join(place.root, file), new Date(Date.now() - minutes * 60_000), new Date(Date.now() - minutes * 60_000))
  const [helper, other] = [lead.place('helper', 'promises', 'price'), lead.place('other', 'lead')]
  lead.change(file, 'h < 50', 'h < 60')
  ago(lead, 120)
  helper.change(file, 'h < 50', 'h < 75')
  ago(helper, 60)
  other.write(file, `// a note\n${other.read(file)}`)
  other.fine('land', 'a note')
  const out = lead.fine('land', 'more hours')
  assert.match(out, /NOT IN THIS LANDING[^\n]*helper[^\n]*price\.test\.ts/, out)
})

test('found: --missed does not call the planted faults done by answers that older promises gave', (t) => {
  const promise = (words) => `import { expect, it } from 'vitest'\nimport { told } from '../../src/told'\nit('tells', () => { ${words} })\n`
  const lead = dayWith(t, (clone) => {
    clone.write('src/told.ts', 'export const told = (n: number) => (n > 3 ? 10 : 20)\n')
    clone.write('promises/say/say.test.ts', promise('expect([told(3), told(4)]).toEqual([20, 10])'))
  }, { parts: { say: { code: ['src/told.ts'], promises: 'say' } } })
  lead.fine('faults', 'say')
  assert.match(lead.gut('status', 'say').out, /\[x\] planted faults/)
  lead.write('promises/say/say.test.ts', promise('expect(typeof told(3)).toBe("number")'))
  assert.match(lead.gut('status', 'say').out, /\[[^x]\] planted faults/, 'other promises: not done')
  const { out } = lead.gut('faults', 'say', '--missed')
  assert.match(lead.gut('status', 'say').out, /\[[^x]\] planted faults/, `nobody asked the promises as they are now:\n${out}`)
})

test('found: gut part says that a file belongs to a part only when that stands in the settings', (t) => {
  const clone = makeToy(t)
  const begun = clone.gut('begin', 'day', clone.lead.root)
  assert.ok(begun.ok, begun.out)
  const { ok, out } = clone.lead.gut('part', 'src/tax.ts', 'tax', '--new')
  const live = join(clone.root, '.git', 'gut', 'gut.json')
  const parts = existsSync(live) ? read(live).parts : undefined
  if (ok) assert.deepEqual(parts?.tax?.code, ['src/tax.ts'], out)
})

// ---- holds

test('holds: a file that lands in a folder which is a link here is named, and nothing is written through the link', noLinks, (t) => {
  const lead = dayWith(t, (clone) => {
    clone.write('docs/new/a.md', 'new\n')
    clone.write('docs/old/a.md', 'old\n')
  })
  const [second, bringer] = ['second', 'bringer'].map((name) => lead.place(name, 'lead'))
  for (const place of [second, bringer]) {
    rmSync(join(place.root, 'docs/old'), { recursive: true })
    link(place, 'new', 'docs/old')
  }
  const helper = lead.place('helper', 'builder', 'price')
  for (const place of [lead, helper]) place.write('docs/old/b.md', 'more\n')
  lead.fine('land', 'one more in the old folder')
  for (const [place, ...words] of [[second, 'take'], [second, 'take', '--marked'], [second, 'land', 'a link'], [bringer, 'bring', helper.root]]) {
    const { ok, out } = place.gut(...words)
    assert.equal(ok, false, out)
    assert.match(out, /docs\/old\/b\.md/)
    assert.equal(readlinkSync(join(place.root, 'docs/old')), 'new')
    assert.ok(!existsSync(join(place.root, 'docs/new/b.md')))
  }
  assert.equal(landed(lead, 'docs/old'), '040000')
})

test('holds: a link that becomes a folder, and the folder a link again, comes and goes whole, and what it led to outside the project is as it was', noLinks, (t) => {
  const outside = mkdtempSync(join(tmpdir(), 'gut-outside-'))
  t.after(() => rmSync(outside, { recursive: true, force: true }))
  writeFileSync(join(outside, 'a.md'), 'outside\n')
  const lead = dayWith(t, (clone) => link(clone, outside, 'docs/x'))
  const behind = lead.place('behind', 'lead')
  const steps = [
    () => (unlinkSync(join(lead.root, 'docs/x')), lead.write('docs/x/a.md', 'inside\n'), lead.write('docs/x/b.md', 'inside\n')),
    () => (rmSync(join(lead.root, 'docs/x'), { recursive: true }), link(lead, outside, 'docs/x')),
    () => (unlinkSync(join(lead.root, 'docs/x')), lead.write('docs/x', 'a file\n')),
    () => (unlinkSync(join(lead.root, 'docs/x')), link(lead, outside, 'docs/x')),
  ]
  const kinds = ['040000', '120000', '100644', '120000']
  for (const [n, step] of steps.entries()) {
    step()
    lead.fine('land', `step ${n}`)
    // It lands something of its own, so that its copy takes the same way.
    behind.write('data/words.txt', `hello ${n}\n`)
    behind.fine('land', `beside ${n}`)
    lead.fine('take')
    assert.equal(landed(lead, 'docs/x'), kinds[n])
    const about = lstatSync(join(behind.root, 'docs/x'))
    assert.deepEqual([about.isDirectory(), about.isSymbolicLink(), about.isFile()], [n === 0, n % 2 === 1, n === 2])
    assert.equal(readFileSync(join(outside, 'a.md'), 'utf8'), 'outside\n')
    assert.ok(!existsSync(join(outside, 'b.md')))
  }
})

test('holds: where the system makes no links, a landing keeps every link of the project a link, and a turned one is taken and brought', noLinks, (t) => {
  const lead = dayWith(t, (clone) => {
    link(clone, 'words.txt', 'data/link.txt')
    link(clone, 'words.txt', 'test/hidden/link.txt')
    clone.git('config', 'core.symlinks', 'false') // as git sets it on Windows
  })
  const [first, second, helper] = [lead.place('first', 'lead'), lead.place('second', 'lead'), lead.place('helper', 'builder', 'price')]
  assert.ok(lstatSync(join(first.root, 'data/link.txt')).isFile(), 'a small text there')
  first.write('data/words.txt', 'hello first\n')
  first.fine('land', 'something else')
  assert.equal(landed(lead, 'data/link.txt'), '120000')
  first.write('data/link.txt', 'one.txt')
  first.write('data/one.txt', 'one\n')
  first.fine('land', 'turned')
  second.write('data/two.txt', 'two\n')
  second.fine('land', 'two')
  helper.write('data/link.txt', 'two.txt')
  const both = second.gut('bring', helper.root)
  // The helper began before the first turned it, so here both did.
  assert.equal(both.ok, false, both.out)
  assert.match(both.out, /data\/link\.txt/)
  assert.deepEqual(['data/link.txt', 'test/hidden/link.txt'].map((path) => landed(lead, path)), ['120000', '120000'])
  assert.equal(lead.clone.git('cat-file', 'blob', 'day:data/link.txt'), 'one.txt')
  assert.match(lead.fine('drop', first.root), /./)
})

test('holds: a link where files are hidden stays when a builder lands, also one that came with another landing', noLinks, (t) => {
  const lead = dayWith(t, (clone) => link(clone, 'price.test.ts', 'test/hidden/link.ts'))
  const builder = lead.place('builder', 'builder', 'price')
  builder.change('src/price.ts', 'return sum\n', 'return sum * 1\n')
  builder.fine('land', 'the same', '--no-guesses')
  assert.equal(landed(lead, 'test/hidden/link.ts'), '120000')
  lead.fine('take')
  link(lead, 'price.test.ts', 'test/hidden/second.ts')
  lead.fine('land', 'one more link')
  builder.change('src/price.ts', 'return sum * 1\n', 'return sum\n')
  builder.fine('land', 'as it was', '--no-guesses')
  assert.deepEqual(['link.ts', 'second.ts'].map((name) => landed(lead, `test/hidden/${name}`)), ['120000', '120000'])
})

test('holds: bringing a new file or link writes over nothing that git leaves out here', noLinks, (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  helper.write('notes/one.log', 'theirs')
  link(helper, 'one.log', 'notes/two.log')
  lead.write('.gitignore', 'node_modules/\n*.log\n')
  for (const name of ['one', 'two']) lead.write(`notes/${name}.log`, 'mine')
  const { ok, out } = lead.gut('bring', helper.root)
  assert.equal(ok, false, out)
  for (const name of ['one', 'two']) {
    assert.match(out, new RegExp(`notes/${name}\\.log`))
    assert.equal(lead.read(`notes/${name}.log`), 'mine')
  }
})

test('holds: a link that one deleted and another turned is named, and a folder that both took away for the same link is no quarrel', noLinks, (t) => {
  const lead = dayWith(t, (clone) => {
    link(clone, 'words.txt', 'data/link.txt')
    clone.write('docs/new/a.md', 'new\n')
    clone.write('docs/old/a.md', 'old\n')
    clone.write('docs/old/b.md', 'old\n')
  })
  const [second, gone] = ['second', 'gone'].map((name) => lead.place(name, 'lead'))
  unlinkSync(join(second.root, 'data/link.txt'))
  unlinkSync(join(gone.root, 'docs/old/a.md'))
  unlinkSync(join(lead.root, 'data/link.txt'))
  link(lead, 'one.txt', 'data/link.txt')
  rmSync(join(lead.root, 'docs/old'), { recursive: true })
  link(lead, 'new', 'docs/old')
  lead.fine('land', 'two links')
  const taken = second.gut('take')
  assert.equal(taken.ok, false, taken.out)
  assert.match(taken.out, /data\/link\.txt/)
  gone.fine('take')
  assert.equal(readlinkSync(join(gone.root, 'docs/old')), 'new')
  assert.equal(gone.read('docs/new/a.md'), 'new\n')
})

test('holds: inside a lock of this computer only, nobody is told that the MacBook is quiet', (t) => {
  const slots = mkdtempSync(join(tmpdir(), 'gut-hold-'))
  t.after(() => rmSync(slots, { recursive: true, force: true }))
  writeFileSync(join(slots, 'held'), JSON.stringify({ pid: process.pid, token: 'mine', why: 'a Check', since: Date.now(), here: true }))
  const url = pathToFileURL(join(import.meta.dirname, '..', 'lib', 'hold.mjs')).href
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', `import { hold } from ${JSON.stringify(url)}\nawait hold('inner', { mac: true })\nconsole.log('HELD')`], { encoding: 'utf8', timeout: 20_000, env: { ...process.env, GUT_SLOTS: slots, GUT_HELD: 'mine' } })
  assert.notEqual(run.status, 0)
  assert.doesNotMatch(run.stdout, /HELD/)
  assert.match(run.stderr, /holds this computer only/)
})
