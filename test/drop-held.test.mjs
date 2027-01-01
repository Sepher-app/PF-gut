// Folders of a day branch: when they were last used, and what happens when one is dropped while a program holds it.
//
// Fixed names, for whoever builds it: none new. GUT_NO_SWEEP=1 stands for everything here, as these tests are not about
// the sweep; a folder that was noted is taken with it all the same.
// "Held": on Windows a program stands in the folder. Elsewhere the folder around it may not be written to, so that it
// can be emptied but neither moved nor taken away, which is what Windows does too; the system then answers EACCES.
// `gut log` in the lead's folder is "the next gut command" here.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import nodeTest, { after } from 'node:test'
import { unlinkModules } from '../lib/modules.mjs'
import { startedToy } from './toy.mjs'

const NEST = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
for (const name of ['TMPDIR', 'TEMP', 'TMP']) process.env[name] = NEST
process.env.GUT_NO_SWEEP = '1'
// These ask what the next command does, not how long a held folder is left alone: that has its own promise (found-369-more).
process.env.GUT_HELD_AGAIN = '0'
after(() => rmSync(NEST, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

const HOUR = 3600e3
/** Every file and link below, never through a link. */
const walk = (folder) =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name)
    return lstatSync(path).isDirectory() ? walk(path) : [path]
  })
/** What a person has in a folder, gut's own lists left out: what they wrote, their notes, and that it is still a place. */
const picture = (root) =>
  Object.fromEntries(
    walk(root)
      .map((path) => [relative(root, path).replaceAll('\\', '/'), path])
      .filter(([name]) => !name.startsWith('.gut/') || name.startsWith('.gut/own/') || name === '.gut/place.json')
      .map(([name, path]) => [name, lstatSync(path).isSymbolicLink() ? 'a link' : readFileSync(path, 'latin1')]),
  )
/** Whole as it was: a red names the files, not their texts. */
function isWhole(root, before, words = root) {
  const now = existsSync(root) ? picture(root) : {}
  const names = [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((name) => before[name] !== now[name])
  assert.deepEqual(names, [], `not as they were: ${words}`)
}
/** As if nobody had changed a file there for so many hours. */
function rest(root, hours) {
  const then = new Date(Date.now() - hours * HOUR)
  for (const path of walk(root)) if (!lstatSync(path).isSymbolicLink()) utimesSync(path, then, then)
}
const told = (out, root) => {
  const lines = out.split(/\r?\n/)
  const at = lines.findIndex((line) => line.endsWith(`  ${root}`))
  assert.ok(at >= 0, `${root} is not in:\n${out}`)
  return { canGo: lines[at].startsWith('can go'), text: lines[at + 1] }
}

async function hold(root) {
  if (process.platform !== 'win32') {
    chmodSync(dirname(root), 0o555)
    return async () => chmodSync(dirname(root), 0o755)
  }
  const child = spawn(process.execPath, ['-e', 'console.log(1); setInterval(() => {}, 1000)'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
  await new Promise((done) => child.stdout.once('data', done))
  return () => new Promise((done) => (child.exitCode !== null || child.signalCode !== null ? done() : (child.once('exit', done), child.kill())))
}
/** A day with a few folders in `held/`, which programs can hold; whatever happens, they let go in the end. */
const heldTest = (name, work) =>
  nodeTest(name, { skip: process.getuid?.() === 0 ? 'nothing holds a folder against root' : false }, async (t) => {
    const lead = startedToy(t)
    const places = []
    let holders = []
    const release = async () => {
      for (const free of holders) await free()
      holders = []
    }
    const make = (short, role = 'reader') => {
      const place = lead.place(`held/${short}`, role, 'price')
      places.push(place.root)
      return place
    }
    const grip = async (...held) => {
      for (const { root } of held) holders.push(await hold(root))
    }
    try {
      await work({ lead, make, grip, release, next: () => lead.fine('log') })
    } finally {
      await release()
      for (const root of places) if (existsSync(root) && !lstatSync(root).isSymbolicLink()) unlinkModules(root)
    }
  })
const byHand = (root) => (unlinkModules(root), rmSync(root, { recursive: true }))

// ---- 7: the last use

nodeTest('a folder was last used when somebody last changed a file in it, however often it was looked into since; within an hour of a look it cannot go, and after that it can', (t) => {
  const lead = startedToy(t)
  const looks = [['log'], ['status'], ['diff'], ['places']]
  // 36 minutes, and as much more as a full computer takes for the looks (39 on Windows, 1 January 2027); by the looks it would be a few.
  const ages = { half: [0.6, /last used (3[6-9]|[45]\d) min ago/], three: [3, /last used 3 h ago/], thirty: [30, /last used 30 h ago/], days: [100, /last used 4 days ago/] }
  const places = Object.fromEntries(Object.keys(ages).map((name) => [name, lead.place(name, 'reader', 'price')]))
  for (const [name, [hours]] of Object.entries(ages)) rest(places[name].root, hours)
  const ask = (isFree) => {
    const out = lead.fine('places')
    for (const [name, [hours, words]] of Object.entries(ages)) {
      const { canGo, text } = told(out, places[name].root)
      assert.match(text, words)
      assert.equal(canGo, isFree && hours > 1, `${name}: ${text}`)
    }
  }
  ask(true)
  for (const place of Object.values(places)) for (const look of looks) place.gut(...look)
  ask(false)
  lead.fine('places', '--clear')
  ask(false)
  // The hour has passed: whatever a look left behind is as old as the rest.
  for (const [name, [hours]] of Object.entries(ages)) rest(places[name].root, hours)
  ask(true)
})

nodeTest('one file changed later than all others, the project\'s or a helper\'s note, is the last use of its folder', (t) => {
  const lead = startedToy(t)
  const [code, note] = ['code', 'note'].map((name) => lead.place(name, 'reader', 'price'))
  note.write('.gut/own/found.md', 'what I found')
  code.change('src/name.ts', "'toy'", "'to' + 'y'")
  for (const place of [code, note]) rest(place.root, 100)
  const then = new Date(Date.now() - 3 * HOUR)
  utimesSync(join(code.root, 'src', 'name.ts'), then, then)
  utimesSync(join(note.root, '.gut', 'own', 'found.md'), then, then)
  const out = lead.fine('places')
  for (const place of [code, note]) assert.match(told(out, place.root).text, /last used 3 h ago/)
})

nodeTest('a folder with anything that has not landed can never go, however long nobody touched it', (t) => {
  const lead = startedToy(t)
  const kinds = {
    changed: (p) => p.change('src/price.ts', 'return sum\n', 'return 0 + sum\n'),
    new: (p) => p.write('src/deep/er/new one é.ts', 'export const more = 1\n'),
    gone: (p) => rmSync(join(p.root, 'src', 'name.ts')),
    promise: (p) => p.write('promises/price/more.test.ts', '// not yet\n'),
    note: (p) => p.write('.gut/own/deep/found.md', 'what I found'),
  }
  const places = Object.fromEntries(Object.keys(kinds).map((name) => [name, lead.place(name, 'promises', 'price')]))
  const empty = lead.place('empty', 'promises', 'price')
  for (const [name, work] of Object.entries(kinds)) work(places[name])
  for (const { root } of [...Object.values(places), empty]) rest(root, 2000)
  const before = Object.fromEntries(Object.entries(places).map(([name, { root }]) => [name, picture(root)]))
  const out = lead.fine('places')
  for (const [name, { root }] of Object.entries(places)) assert.equal(told(out, root).canGo, false, name)
  assert.equal(told(out, empty.root).canGo, true)
  lead.fine('places', '--clear')
  assert.equal(existsSync(empty.root), false)
  for (const [name, { root }] of Object.entries(places)) {
    isWhole(root, before[name])
    assert.equal(lead.gut('drop', root).ok, false, name)
    isWhole(root, before[name])
  }
})

// ---- 8: a folder some program holds

heldTest('a folder that some program holds stays whole when it is dropped, is not said to be gone, and goes at the first command after the program let go', async ({ lead, make, grip, release, next }) => {
  const one = make('one')
  const before = picture(one.root)
  assert.ok(Object.keys(before).length > 15)
  await grip(one)
  const { out } = lead.gut('drop', one.root)
  isWhole(one.root, before, out)
  assert.doesNotMatch(out, /is gone/)
  // Still held: whole after every command, also after those that look into it.
  next()
  lead.fine('places')
  isWhole(one.root, before)
  await release()
  next()
  assert.equal(existsSync(one.root), false)
  for (const kept of ['packages/shared/index.ts', 'node_modules/vitest/package.json', 'node_modules/@toy/shared/index.ts']) assert.ok(existsSync(join(lead.clone.root, kept)), kept)
  assert.doesNotMatch(lead.fine('places'), /held.one/)
})

heldTest('a folder written to after its drop was noted stays with all that is in it, and is not taken later either', async ({ lead, make, grip, release, next }) => {
  const long = new Date(Date.now() - 5000 * HOUR)
  const written = {
    changed: ['src/price.ts', (p) => p.change('src/price.ts', 'return sum\n', 'return 0 + sum\n')],
    new: ['src/new one.ts', (p) => p.write('src/new one.ts', 'export const more = 1\n')],
    // Copied here with its old time.
    dated: ['src/old.ts', (p) => (p.write('src/old.ts', 'export const old = 1\n'), utimesSync(join(p.root, 'src', 'old.ts'), long, long))],
    gone: ['src/name.ts', (p) => rmSync(join(p.root, 'src', 'name.ts'))],
    note: ['.gut/own/found.md', (p) => p.write('.gut/own/found.md', 'what I found')],
    // What git leaves out is somebody's all the same.
    unseen: ['.wrangler/state.txt', (p) => p.write('.wrangler/state.txt', 'mine')],
  }
  const places = Object.fromEntries(Object.keys(written).map((name) => [name, make(name)]))
  const untouched = make('untouched')
  await grip(untouched, ...Object.values(places))
  for (const { root } of [untouched, ...Object.values(places)]) {
    const before = picture(root)
    lead.gut('drop', root)
    isWhole(root, before)
  }
  // The clock of a file system may be coarse.
  await new Promise((done) => setTimeout(done, 1100))
  const first = {}
  const after = {}
  for (const [name, [file, work]] of Object.entries(written)) {
    const path = join(places[name].root, file)
    first[name] = existsSync(path) ? readFileSync(path) : null
    work(places[name])
    after[name] = picture(places[name].root)
  }
  await release()
  next()
  assert.equal(existsSync(untouched.root), false, 'the one nobody wrote to goes')
  for (const [name, { root }] of Object.entries(places)) isWhole(root, after[name], name)
  // The note is gone: a folder put back to what it was is not taken by it.
  for (const [name, [file]] of Object.entries(written)) {
    const path = join(places[name].root, file)
    if (first[name] === null) rmSync(path)
    else writeFileSync(path, first[name])
  }
  next()
  next()
  assert.deepEqual(Object.entries(places).filter(([, { root }]) => !existsSync(root)).map(([name]) => name), [])
})

heldTest('a drop that was refused for work that has not landed notes nothing, so the folder is never taken', async ({ lead, make, grip, release, next }) => {
  const [work, notes] = [make('work', 'promises'), make('notes')]
  work.write('promises/price/more.test.ts', '// not yet\n')
  notes.write('.gut/own/found.md', 'what I found')
  const before = [work, notes].map(({ root }) => picture(root))
  await grip(work, notes)
  for (const { root } of [work, notes]) assert.match(lead.gut('drop', root).out, /^NO {2}/m)
  await release()
  next()
  next()
  for (const [n, { root }] of [work, notes].entries()) isWhole(root, before[n])
})

heldTest('a held folder whose work somebody threw away for good goes later with that work, but not with what was written after', async ({ lead, make, grip, release, next }) => {
  const [thrown, more] = [make('thrown', 'promises'), make('more', 'promises')]
  for (const place of [thrown, more]) place.write('promises/price/more.test.ts', '// not wanted\n')
  await grip(thrown, more)
  for (const { root } of [thrown, more]) {
    const before = picture(root)
    lead.gut('drop', root, '--anyway')
    isWhole(root, before)
  }
  await new Promise((done) => setTimeout(done, 1100))
  more.write('promises/price/more.test.ts', '// wanted after all\n')
  await release()
  next()
  assert.equal(existsSync(thrown.root), false)
  assert.equal(more.read('promises/price/more.test.ts'), '// wanted after all\n')
})

heldTest('what stands later where a noted folder stood is never taken: a new folder of gut, one of somebody\'s own, or a link', async ({ lead, make, grip, release, next }) => {
  const [again, own, link] = ['again', 'own', 'link'].map((name) => make(name))
  await grip(again, own, link)
  for (const { root } of [again, own, link]) lead.gut('drop', root)
  await release()
  for (const { root } of [again, own, link]) byHand(root)
  mkdirSync(own.root)
  writeFileSync(join(own.root, 'thesis.txt'), 'mine')
  const mine = join(lead.base, 'mine')
  mkdirSync(mine)
  writeFileSync(join(mine, 'work.txt'), 'mine')
  symlinkSync(mine, link.root, 'junction')
  lead.fine('place', again.root, 'reader', 'price')
  next()
  next()
  assert.ok(existsSync(join(again.root, 'src', 'price.ts')))
  assert.equal(readFileSync(join(own.root, 'thesis.txt'), 'utf8'), 'mine')
  assert.equal(readFileSync(join(mine, 'work.txt'), 'utf8'), 'mine')
})

heldTest('a command given inside a noted folder does not take that folder away from under itself', async ({ lead, make, grip, release }) => {
  const one = make('one')
  await grip(one)
  lead.gut('drop', one.root)
  const before = picture(one.root)
  await release()
  one.fine('log')
  isWhole(one.root, before)
})

heldTest('several commands at the same moment take a noted folder once, and none of them fails', async ({ lead, make, grip, release }) => {
  const one = make('one')
  await grip(one)
  lead.gut('drop', one.root)
  assert.ok(existsSync(join(one.root, 'src', 'price.ts')))
  await release()
  const runs = await Promise.all(Array.from({ length: 5 }, () => lead.later('log')))
  assert.deepEqual(runs.filter((run) => !run.ok).map((run) => run.out), [])
  assert.equal(existsSync(one.root), false)
})

heldTest('clearing the folders that can go leaves one that some program holds whole, and still takes the others', async ({ lead, make, grip }) => {
  const one = make('one')
  const free = lead.place('zero', 'reader', 'price')
  for (const { root } of [one, free]) rest(root, 5)
  const before = picture(one.root)
  await grip(one)
  const { out } = lead.gut('places', '--clear')
  isWhole(one.root, before, out)
  assert.doesNotMatch(out, /held.one is gone/)
  assert.equal(existsSync(free.root), false)
})
