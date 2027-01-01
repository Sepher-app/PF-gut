// BUILD-367, rule 9: a folder goes when all that was done in it has landed, whatever became of it since; and whatever
// stands nowhere is shown and keeps the folder. `gut places` says "can go" by the same answer, and --clear takes by it.
//
// Fixed names: none new. Settled here, for the lead to overrule:
//   - What landed after the folder began and was changed, taken back or deleted later stands in the history of the tip, so
//     it is not lost: the folder may go. What landed only on a branch that no longer leads to it does not count.
//   - A file is looked for under its own path: the same text under another name keeps the folder. So does the same text
//     with other rights.
//   - A file with other line ends, where git makes them one, is no change.
// "Stays" and "(today)": true before anything was built; it has to stay true, as this deletes work when it is wrong.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

process.env.GUT_NO_SWEEP = '1'
const LINUX = process.platform !== 'win32'
const HOUR = 3600e3

/** Every file and link below, never through a link. */
const walk = (folder) =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name)
    return lstatSync(path).isDirectory() ? walk(path) : [path]
  })
const picture = (root) =>
  JSON.stringify(walk(root).map((path) => [relative(root, path).replaceAll('\\', '/'), path])
    // Git writes the list of a repository inside anew when it only looks.
    .filter(([name]) => (!name.startsWith('.gut/') || name === '.gut/place.json' || name.startsWith('.gut/own/')) && !name.endsWith('/.git/index'))
    .map(([name, path]) => [name, lstatSync(path).isSymbolicLink() ? readlinkSync(path) : readFileSync(path, 'latin1')]))
/** As if nobody had been there for five hours. */
function rest(root) {
  const then = new Date(Date.now() - 5 * HOUR)
  for (const path of walk(root)) if (!lstatSync(path).isSymbolicLink()) utimesSync(path, then, then)
}
/** { name: may it go } as gut places says it. */
function canGo(lead, places) {
  const lines = lead.fine('places').split(/\r?\n/)
  return Object.fromEntries(Object.entries(places).map(([name, { root }]) => {
    const line = lines.find((one) => one.endsWith(`  ${root}`))
    assert.ok(line, `${name} is not in gut places`)
    return [name, line.startsWith('can go')]
  }))
}

/**
 * cases: { name: { does(place), goes, names: words that a refusal has to hold } }. Each in a folder of its own, made
 * before the work lands. Asked of gut places, of --clear and of gut drop; every wrong answer is told, not the first alone.
 */
function makeCases(lead, cases) {
  const places = {}
  for (const [name, { does, role = 'builder' }] of Object.entries(cases)) {
    places[name] = lead.place(name, role, 'price')
    does(places[name])
  }
  return places
}
function judge(lead, cases, places) {
  for (const { root } of Object.values(places)) rest(root)
  const wrong = []
  const free = canGo(lead, places)
  const before = Object.fromEntries(Object.entries(places).map(([name, { root }]) => [name, picture(root)]))
  const isAsItWas = (name, what) => {
    const { root } = places[name]
    if (!existsSync(root) || picture(root) !== before[name]) wrong.push(`${name}: LOST by ${what}`)
  }
  for (const [name, { goes, names = [] }] of Object.entries(cases)) {
    if (free[name] !== goes) wrong.push(`${name}: gut places says it ${free[name] ? 'can go' : 'stays'}`)
    const { ok, out } = lead.gut('drop', places[name].root)
    if (ok !== goes) wrong.push(`${name}: gut drop ${ok ? 'took it' : `refused it: ${out.trim().slice(0, 300)}`}`)
    if (goes) continue
    isAsItWas(name, 'gut drop')
    for (const word of names) if (!out.includes(word)) wrong.push(`${name}: the refusal does not show ${word}:\n${out}`)
    if (!/--anyway/.test(out)) wrong.push(`${name}: the refusal does not name --anyway`)
  }
  // A refused drop was no change: whoever clears everything that can go does not take them either.
  for (const [name, { goes }] of Object.entries(cases)) if (!goes && existsSync(places[name].root)) rest(places[name].root)
  lead.fine('places', '--clear')
  for (const [name, { goes }] of Object.entries(cases)) if (!goes) isAsItWas(name, 'gut places --clear')
  assert.deepEqual(wrong, [], wrong.join('\n'))
}

const text = (name, n = 1) => `${name}, version ${n}\n`
const gone = (place, file) => rmSync(join(place.root, file))
/** A branch made by plain git: each step is a commit. */
function branch(lead, name, ...steps) {
  const folder = join(lead.base, `git-${name}`)
  const git = (...args) => lead.clone.git('-C', folder, ...args)
  lead.clone.git('worktree', 'add', '-q', folder, '-b', name, 'main')
  for (const [n, step] of steps.entries()) {
    step((file, words) => (mkdirSync(dirname(join(folder, file)), { recursive: true }), writeFileSync(join(folder, file), words)))
    git('add', '-A')
    git('commit', '-qm', `${name} ${n}`)
  }
  lead.clone.git('worktree', 'remove', '--force', folder)
}

test('a folder goes when each thing done in it has landed in that form, also when it was changed, taken back or deleted later, and not for anything that did not', { timeout: 300_000 }, (t) => {
  const lead = startedToy(t)
  const OLD = ['mended', 'back', 'deleted', 'again', 'moved', 'kept', 'half', 'other', 'touched']
  for (const name of OLD) lead.write(`data/${name}.txt`, text(name, 0))
  lead.fine('land', 'what was there before')

  const writes = (file, words = text(file)) => (p) => p.write(`data/${file}.txt`, words)
  const moves = (from, to) => (p) => renameSync(join(p.root, 'data', from), join(p.root, 'data', to))
  const cases = {
    // landed in the same form, and it still stands like that (today)
    same: { goes: true, does: writes('same') },
    'same-deleted': { goes: true, does: (p) => gone(p, 'data/deleted.txt') },
    // landed in the same form, and something became of it since
    further: { goes: true, does: writes('further') },
    'further-name': { goes: true, does: writes('ein Brot é 1') },
    mended: { goes: true, does: writes('mended') },
    back: { goes: true, does: writes('back') },
    'new-deleted': { goes: true, does: writes('brief') },
    'deleted-again-there': { goes: true, does: (p) => gone(p, 'data/again.txt') },
    moved: { goes: true, does: moves('moved.txt', 'moved on.txt') },
    several: { goes: true, does: (p) => ['same', 'further', 'mended'].forEach((name) => writes(name)(p)) },
    // ---- stays
    never: { goes: false, does: writes('never'), names: ['data/never.txt'] },
    'never-changed': { goes: false, does: writes('other'), names: ['data/other.txt'] },
    'after-it-landed': { goes: false, does: writes('same', `${text('same')}and one line more\n`), names: ['data/same.txt'] },
    'after-it-went-further': { goes: false, does: writes('further', `${text('further')}and one line more\n`), names: ['data/further.txt'] },
    'almost-the-same': { goes: false, does: writes('further', text('further').trimEnd()), names: ['data/further.txt'] },
    'never-deleted': { goes: false, does: (p) => gone(p, 'data/kept.txt'), names: ['data/kept.txt'] },
    // Somebody else changed it; that it was deleted here nobody took.
    'deleted-and-changed-there': { goes: false, does: (p) => gone(p, 'data/touched.txt'), names: ['data/touched.txt'] },
    'half-a-move': { goes: false, does: moves('half.txt', 'half on.txt'), names: ['data/half.txt'] },
    'another-name': { goes: false, does: writes('copy', text('further')), names: ['data/copy.txt'] },
    // To git's own search these letters can mean further.txt.
    'a-name-like-a-pattern': { goes: false, does: writes('[f]urther', text('further')), names: ['data/[f]urther.txt'] },
    'one-of-two': { goes: false, does: (p) => (writes('further')(p), writes('alone')(p)), names: ['data/alone.txt'] },
  }
  const places = makeCases(lead, cases)

  for (const name of ['same', 'further', 'ein Brot é 1', 'mended', 'back', 'brief', 'moved on', 'half on']) lead.write(`data/${name}.txt`, text(name))
  // Moved, so with the text it had.
  lead.write('data/moved on.txt', text('moved', 0))
  lead.write('data/half on.txt', text('half', 0))
  for (const name of ['deleted', 'again', 'moved']) gone(lead, `data/${name}.txt`)
  assert.match(lead.fine('land', 'all of it'), /landed as/)
  for (const name of ['further', 'ein Brot é 1', 'mended', 'moved on', 'touched']) lead.write(`data/${name}.txt`, text(name, 2))
  lead.write('data/back.txt', text('back', 0))
  lead.write('data/again.txt', text('again', 0))
  gone(lead, 'data/brief.txt')
  assert.match(lead.fine('land', 'further'), /landed as/)

  judge(lead, cases, places)
  // What has landed is not told as if it had not.
  const out = lead.gut('drop', places['one-of-two'].root).out
  assert.match(out, /\b1 files?\b/)
  assert.doesNotMatch(out, /further/)
})

test('rights, line ends, links, hidden and ignored files and a repository inside keep a folder when what they hold did not land', { timeout: 300_000 }, (t) => {
  const lead = startedToy(t)
  lead.write('.gitattributes', `${lead.read('.gitattributes')}raw/* -text\n`)
  lead.write('.gitignore', `${lead.read('.gitignore')}*.log\n`)
  lead.write('raw/ends.txt', 'one\ntwo\n')
  for (const name of ['run', 'walk', 'plain']) lead.write(`data/${name}.sh`, 'echo one\n')
  lead.fine('land', 'what was there before')

  const further = (p) => p.write('data/further.txt', text('further'))
  const rights = (file, words) => (p) => {
    if (words) p.write(file, words)
    chmodSync(join(p.root, file), 0o755)
  }
  const cases = {
    // git makes these line ends one (today)
    'other-line-ends': { goes: true, does: (p) => p.write('src/name.ts', p.read('src/name.ts').replaceAll('\n', '\r\n')) },
    // What the project leaves out is no work: as it is today, and so it stays beside something that landed.
    'an-ignored-file': { goes: true, does: (p) => (further(p), p.write('noise.log', 'noise')) },
    // ---- stays
    'line-ends-that-count': { goes: false, does: (p) => p.write('raw/ends.txt', 'one\r\ntwo\r\n'), names: ['raw/ends.txt'] },
    'ignored-by-its-own-rule': { goes: false, does: (p) => (further(p), p.write('.gitignore', `${p.read('.gitignore')}mine/\n`), p.write('mine/work.txt', 'mine')), names: ['.gitignore'] },
    'a-hidden-file': { goes: false, does: (p) => (further(p), p.write('test/hidden/price.test.ts', '// mine\n')), names: ['price.test.ts'] },
    'a-note': { goes: false, does: (p) => (further(p), p.write('.gut/own/found.md', 'what I found')), names: ['found.md'] },
    'a-repository-inside': {
      goes: false,
      names: ['inner'],
      does(p) {
        further(p)
        p.write('inner/work.txt', 'mine')
        for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=toy', '-c', 'user.email=toy@example.test', 'commit', '-qm', 'mine']])
          assert.equal(spawnSync('git', args, { cwd: join(p.root, 'inner') }).status, 0)
      },
    },
    // Windows knows no such rights, and makes a link of a file for few.
    ...(LINUX && {
      'rights-that-landed': { goes: true, does: rights('data/run.sh') },
      'only-rights': { goes: false, does: rights('data/walk.sh'), names: ['data/walk.sh'] },
      'text-that-landed-with-other-rights': { goes: false, does: rights('data/plain.sh', 'echo two\n'), names: ['data/plain.sh'] },
      'a-link': { goes: false, does: (p) => symlinkSync('further.txt', join(p.root, 'data', 'link.txt')), names: ['data/link.txt'] },
      // A link is kept as a text: where it leads to. That text landed here as an ordinary file.
      'a-link-with-the-text-of-a-file': { goes: false, does: (p) => symlinkSync(text('further'), join(p.root, 'data', 'further.txt')), names: ['data/further.txt'] },
    }),
  }
  const places = makeCases(lead, cases)
  further(lead)
  lead.write('data/plain.sh', 'echo two\n')
  if (LINUX) chmodSync(join(lead.root, 'data/run.sh'), 0o755)
  lead.fine('land', 'some of it')
  further({ write: (file) => lead.write(file, text('further', 2)) })
  lead.write('data/run.sh', 'echo three\n')
  lead.write('data/plain.sh', 'echo three\n')
  lead.fine('land', 'further')
  judge(lead, cases, places)
})

test('what came in by a joined branch counts as landed, but that a file was not there yet on that branch is no deletion', { timeout: 300_000 }, (t) => {
  const lead = startedToy(t)
  branch(lead, 'side', (write) => write('data/side.txt', text('side', 1)), (write) => write('data/side.txt', text('side', 2)))
  lead.write('data/later.txt', text('later'))
  lead.fine('land', 'a file the side never knew')
  const second = lead.place('second', 'lead')
  second.fine('join', 'side')
  const cases = {
    'landed-on-the-side': { goes: true, does: (p) => p.write('data/side.txt', text('side', 1)) },
    'deleted-here-alone': { goes: false, does: (p) => gone(p, 'data/later.txt'), names: ['data/later.txt'] },
  }
  const places = makeCases(lead, cases)
  // Joined and not landed: it stands on that branch and not on the day's.
  const before = picture(second.root)
  const no = lead.gut('drop', second.root)
  assert.equal(no.ok, false, no.out)
  assert.match(no.out, /data\/side\.txt/)
  assert.equal(picture(second.root), before)
  lead.fine('join', 'side')
  lead.fine('land', 'join side')
  lead.write('data/side.txt', text('side', 3))
  lead.fine('land', 'further')
  judge(lead, cases, places)
  lead.fine('drop', second.root)
  assert.equal(existsSync(second.root), false, 'joined elsewhere, landed here, changed further')
})

test('a folder of an earlier day is asked against the branch of that day, and a branch that is gone or was set back holds nothing', { timeout: 300_000 }, (t) => {
  const lead = startedToy(t)
  const start = lead.clone.git('rev-parse', 'day')
  const [further, never, late] = ['further', 'never', 'late'].map((name) => lead.place(name, 'builder', 'price'))
  for (const place of [further, late]) place.write('data/further.txt', text('further'))
  never.write('data/never.txt', text('never'))
  lead.write('data/further.txt', text('further'))
  lead.fine('land', 'landed')
  lead.write('data/further.txt', text('further', 2))
  lead.fine('land', 'further')
  const end = lead.clone.git('rev-parse', 'day')
  lead.clone.fine('begin', 'next', join(lead.base, 'next'))
  const stays = (place, why) => {
    const before = picture(place.root)
    const { ok, out } = lead.clone.gut('drop', place.root)
    assert.equal(ok, false, `${why}:\n${out}`)
    assert.ok(existsSync(place.root) && picture(place.root) === before, `${why}: LOST`)
  }
  stays(never, 'it never landed')
  // The landing is still among git's objects, and no branch leads to it.
  lead.clone.git('update-ref', 'refs/heads/day', start)
  stays(late, 'the branch was set back behind the landing')
  lead.clone.git('update-ref', '-d', 'refs/heads/day')
  stays(late, 'the branch is gone')
  lead.clone.git('update-ref', 'refs/heads/day', end)
  lead.clone.fine('drop', further.root)
  lead.clone.fine('drop', late.root)
  assert.deepEqual([further, never, late].map(({ root }) => existsSync(root)), [false, true, false])
})

test('a folder whose beginning git no longer knows, or that is no version, stays', { timeout: 300_000 }, (t) => { // (today)
  const lead = startedToy(t)
  const bases = { unknown: 'f'.repeat(40), empty: '', broken: 'no version' }
  const places = Object.fromEntries(Object.keys(bases).map((name) => [name, lead.place(name, 'builder', 'price')]))
  for (const place of Object.values(places)) place.write('data/further.txt', text('further'))
  lead.write('data/further.txt', text('further'))
  lead.fine('land', 'landed')
  lead.write('data/further.txt', text('further', 2))
  lead.fine('land', 'further')
  for (const [name, { root }] of Object.entries(places)) {
    const file = join(root, '.gut', 'place.json')
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), base: bases[name] }))
    rest(root)
  }
  lead.gut('places', '--clear')
  for (const [name, { root }] of Object.entries(places)) {
    assert.ok(existsSync(root), `${name} was cleared`)
    const { ok, out } = lead.gut('drop', root)
    assert.equal(ok, false, `${name}:\n${out}`)
    assert.ok(existsSync(join(root, 'data/further.txt')), name)
  }
})

test('a refusal shows each file that stands nowhere with the first lines that do, short, and never as letters nobody can read', { timeout: 300_000 }, (t) => {
  const lead = startedToy(t)
  const numbered = (word, n) => Array.from({ length: n }, (_, i) => `${word} ${i + 1}.`)
  const deep = numbered('old line', 200)
  lead.write('data/deep.txt', `${deep.join('\n')}\n`)
  lead.write('data/gone.txt', text('gone'))
  lead.fine('land', 'what was there before')
  const make = (name, does) => {
    const place = lead.place(name, 'builder', 'price')
    does(place)
    return place
  }
  const refusal = ({ root }) => {
    const { ok, out } = lead.gut('drop', root)
    assert.equal(ok, false, out)
    assert.ok(existsSync(root))
    // eslint-disable-next-line no-control-regex
    assert.doesNotMatch(out, /[\0-\x08\x0e-\x1f]/, 'letters nobody can read')
    assert.ok(out.length < 20_000 && out.split('\n').length < 200, `${out.length} letters are no first lines`)
    return out
  }
  const changed = [...deep.slice(0, 29), 'this one landed', ...deep.slice(30, 149), 'this one stands nowhere', ...deep.slice(150)]
  const places = {
    long: make('long', (p) => p.write('data/long.txt', `${numbered('new line', 5000).join('\n')}\n`)),
    half: make('half', (p) => p.write('data/deep.txt', `${changed.join('\n')}\n`)),
    gone: make('gone', (p) => gone(p, 'data/gone.txt')),
    picture: make('picture', (p) => writeFileSync(join(p.root, 'data', 'picture.png'), Buffer.from(Array.from({ length: 4000 }, (_, n) => n % 256)))),
    wide: make('wide', (p) => p.write('data/wide.txt', `begins here ${'x'.repeat(300_000)}\n`)),
    twins: make('twins', (p) => ['one', 'two'].forEach((name) => p.write(`data/${name}/a/index.txt`, `I am ${name}\n`))),
    many: make('many', (p) => numbered('file', 60).forEach((name) => p.write(`data/${name}txt`, `${numbered(name, 40).join('\n')}\n`))),
  }
  lead.write('data/deep.txt', `${[...deep.slice(0, 29), 'this one landed', ...deep.slice(30)].join('\n')}\n`)
  lead.fine('land', 'one of two')

  const long = refusal(places.long)
  assert.match(long, /data\/long\.txt/)
  assert.match(long, /new line 1\./)
  assert.doesNotMatch(long, /new line 5000\./)
  const half = refusal(places.half)
  assert.match(half, /data\/deep\.txt/)
  assert.match(half, /this one stands nowhere/, 'a line far down in the file')
  assert.doesNotMatch(half, /this one landed/)
  assert.match(refusal(places.gone), /(deleted|gone|taken away|removed)[^\n]*data\/gone\.txt|data\/gone\.txt[^\n]*(deleted|gone|taken away|removed)/i)
  assert.match(refusal(places.picture), /data\/picture\.png/)
  assert.match(refusal(places.wide), /begins here/)
  const twins = refusal(places.twins)
  for (const name of ['one', 'two']) {
    assert.match(twins, new RegExp(`data/${name}/a/index\\.txt`), 'two of one name are told apart')
    assert.match(twins, new RegExp(`I am ${name}`))
  }
  assert.match(refusal(places.many), /\b60 files\b/)
  // The word for throwing away does so as ever. (today)
  lead.fine('drop', places.long.root, '--anyway')
  assert.equal(existsSync(places.long.root), false)
})
