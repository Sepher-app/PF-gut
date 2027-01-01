// The attack on rule 9 of BUILD-367: each of these stands for a wrong version that kept every promise of
// drop-landed.test.mjs and took somebody's work, kept what had landed, or showed the wrong lines.
//
// Settled here, for the lead to overrule:
//   - Only what landed after the folder began counts: whoever puts a file back to what it was before that did something.
//   - A git repository inside a folder keeps it as long as anything lies in it, also when the version it stands on has
//     landed: git here knows that version by its number only, and nothing of what else is in there.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join, relative } from 'node:path'
import test from 'node:test'
import { bin, makeToy, startedToy } from './toy.mjs'

process.env.GUT_NO_SWEEP = '1'
const LINUX = process.platform !== 'win32'
const LIMIT = { timeout: 300_000 }

const walk = (folder) =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name)
    return lstatSync(path).isDirectory() ? walk(path) : [path]
  })
/** All that is not gut's own, as one word. Git writes the list of a repository inside anew when it only looks. */
const picture = (root) =>
  JSON.stringify(walk(root).map((path) => [relative(root, path).replaceAll('\\', '/'), path])
    .filter(([name]) => (!name.startsWith('.gut/') || name.startsWith('.gut/own/')) && !name.endsWith('/.git/index'))
    .map(([name, path]) => [name, lstatSync(path).isSymbolicLink() ? readlinkSync(path) : readFileSync(path, 'latin1')]))
/** As if nobody had been there for five hours. */
function rest(root) {
  const then = new Date(Date.now() - 5 * 3600e3)
  for (const path of walk(root)) for (const one of [path, dirname(path)]) if (!lstatSync(one).isSymbolicLink()) utimesSync(one, then, then)
}

/** cases: { name: { does(place), goes, names } }, as in drop-landed.test.mjs: each in a folder made before the work lands. */
function makeCases(lead, cases) {
  return Object.fromEntries(Object.entries(cases).map(([name, { does }]) => {
    const place = lead.place(name, 'builder', 'price')
    does(place)
    return [name, place]
  }))
}
/** Every wrong answer of gut places, gut drop and gut places --clear, not the first alone. */
function judge(lead, cases, places) {
  const wrong = []
  const before = {}
  for (const [name, { root }] of Object.entries(places)) {
    rest(root)
    before[name] = picture(root)
  }
  const isWhole = (name) => existsSync(places[name].root) && picture(places[name].root) === before[name]
  const lines = lead.fine('places').split(/\r?\n/)
  for (const [name, { goes, names = [] }] of Object.entries(cases)) {
    const free = lines.find((line) => line.endsWith(`  ${places[name].root}`))?.startsWith('can go')
    if (free !== goes) wrong.push(`${name}: gut places says ${free}`)
    const { ok, out } = lead.gut('drop', places[name].root)
    if (ok !== goes) wrong.push(`${name}: gut drop ${ok ? 'TOOK IT' : `refused it: ${out.trim().slice(0, 300)}`}`)
    if (goes) continue
    if (!isWhole(name)) wrong.push(`${name}: LOST by gut drop`)
    for (const word of names) if (!out.includes(word)) wrong.push(`${name}: the refusal does not show ${word}:\n${out}`)
  }
  for (const [name, { goes }] of Object.entries(cases)) if (!goes && existsSync(places[name].root)) rest(places[name].root)
  lead.fine('places', '--clear')
  for (const [name, { goes }] of Object.entries(cases)) if (!goes && !isWhole(name)) wrong.push(`${name}: LOST by the time of gut places --clear`)
  assert.deepEqual(wrong, [], wrong.join('\n'))
}
const text = (name, n = 1) => `${name}, version ${n}\n`
const gone = (place, file) => rmSync(join(place.root, file))

test('a file put back to what it was before the folder began, a link, an empty file or a name in other letters keeps a folder, and what landed lets it go however many landings came after', LIMIT, (t) => {
  const lead = startedToy(t)
  const HIDDEN = 'test/hidden/price.test.ts'
  const hidden = lead.read(HIDDEN)
  const land = (what) => assert.match(lead.fine('land', what), /landed as/)
  for (const name of ['was', 'dropped', 'box']) lead.write(`data/${name}.txt`, text(name, 0))
  land('what was there before')
  lead.write('data/was.txt', text('was'))
  gone(lead, 'data/dropped.txt')
  land('further, before any folder')
  lead.write('data/dropped.txt', text('dropped', 2))
  land('back, before any folder')

  const writes = (name, words = text(name)) => (p) => p.write(`data/${name}.txt`, words)
  const boxed = (box, inner) => (p) => (gone(p, `data/${box}.txt`), p.write(`data/${box}.txt/${inner}.txt`, text(inner)))
  const ODD = ' data/a "b"\n\'c\' ö.txt'
  const cases = {
    'second-of-three': { goes: true, does: writes('trio', text('trio', 2)) },
    'empty-and-landed': { goes: true, does: writes('filled', '') },
    'a-file-became-a-folder': { goes: true, does: boxed('box', 'inner') },
    // ---- stays
    'put-back-to-before': { goes: false, does: writes('was', text('was', 0)), names: ['data/was.txt'] },
    'deleted-as-once-before': { goes: false, does: (p) => gone(p, 'data/dropped.txt'), names: ['data/dropped.txt'] },
    'a-version-of-its-own-as-long-as-theirs': { goes: false, does: writes('trio', text('trio', 7)), names: ['data/trio.txt'] },
    'in-other-letters': { goes: false, does: writes('Trio', text('trio')), names: ['data/Trio.txt'] },
    'written-where-theirs-was-deleted': { goes: false, does: writes('brief', 'mine\n'), names: ['data/brief.txt'] },
    empty: { goes: false, does: writes('nothing in it', ''), names: ['data/nothing in it.txt'] },
    'a-folder-with-more-in-it': { goes: false, does: (p) => (boxed('box', 'inner')(p), p.write('data/box.txt/mine.txt', 'mine\n')), names: ['mine.txt'] },
    // A hidden test is told as it was at the beginning, whatever lies there.
    'a-hidden-file-that-went-forth-and-back': { goes: false, does: (p) => p.write(HIDDEN, '// mine\n'), names: ['price.test.ts'] },
    // Windows makes a link of a file for few, and knows no such name.
    ...(LINUX && {
      'a-link-where-theirs-was-deleted': { goes: false, does: (p) => symlinkSync('words.txt', join(p.root, 'data', 'brief.txt')), names: ['data/brief.txt'] },
      'an-odd-name': { goes: true, does: (p) => p.write(ODD, 'odd\n') },
      'an-odd-name-with-more': { goes: false, does: (p) => p.write(ODD, 'odd\nmore\n'), names: ['1 files'] },
    }),
  }
  const places = makeCases(lead, cases)

  for (const name of ['trio', 'brief']) writes(name)(lead)
  writes('filled', '')(lead)
  boxed('box', 'inner')(lead)
  if (LINUX) lead.write(ODD, 'odd\n')
  lead.write(HIDDEN, `${hidden}// looked at again\n`)
  land('one')
  lead.write('data/trio.txt', text('trio', 2))
  lead.write(HIDDEN, hidden)
  gone(lead, 'data/brief.txt')
  land('two')
  // A file again, so that it is asked what became of it.
  rmSync(join(lead.root, 'data', 'box.txt'), { recursive: true })
  for (const name of ['trio', 'filled', 'box']) lead.write(`data/${name}.txt`, text(name, 3))
  if (LINUX) lead.write(ODD, 'even\n')
  land('three')
  // Three hundred more, by plain git: a day has had over two hundred.
  const many = Array.from({ length: 300 }, (_, n) => `commit refs/heads/day\ncommitter toy <toy@example.test> ${1_900_000_000 + n} +0000\ndata 4\nmore\n${n === 0 ? 'from refs/heads/day^0\n' : ''}\n`)
  assert.equal(spawnSync('git', ['fast-import', '--quiet'], { cwd: lead.clone.root, input: many.join('') }).status, 0)
  judge(lead, cases, places)
})

test('what was written in the same landing that joined a branch counts as landed, also when it went further since', LIMIT, (t) => {
  const lead = startedToy(t)
  const side = join(lead.base, 'git-side')
  lead.clone.git('worktree', 'add', '-q', side, '-b', 'side', 'main')
  mkdirSync(join(side, 'data'), { recursive: true })
  writeFileSync(join(side, 'data', 'side.txt'), text('side'))
  lead.clone.git('-C', side, 'add', '-A')
  lead.clone.git('-C', side, 'commit', '-qm', 'side')
  lead.clone.git('worktree', 'remove', '--force', side)
  const cases = {
    'with-the-join': { goes: true, does: (p) => p.write('data/with.txt', text('with')) },
    'not-with-the-join': { goes: false, does: (p) => p.write('data/with.txt', text('with', 7)), names: ['data/with.txt'] },
  }
  const places = makeCases(lead, cases)
  lead.fine('join', 'side')
  lead.write('data/with.txt', text('with'))
  lead.fine('land', 'join side, and put it right')
  lead.write('data/with.txt', text('with', 2))
  lead.fine('land', 'further')
  judge(lead, cases, places)
})

/** gut, with a git before the real one that writes down how long each call is, and breaks off at the call `breaksAt`. */
function countedGit(lead) {
  const folder = join(lead.base, 'counted')
  const log = join(folder, 'calls')
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim()
  mkdirSync(folder)
  writeFileSync(join(folder, 'git'), `#!/bin/sh
all="$*"
echo "\${#all}" >> '${log}'
if [ "$(wc -l < '${log}' | tr -d ' ')" = "$BREAKS_AT" ]; then echo 'fatal: git broke off' >&2; exit "$BREAKS_WITH"; fi
exec '${real}' "$@"
`)
  chmodSync(join(folder, 'git'), 0o755)
  return (args, breaksAt = 0, code = 128) => {
    writeFileSync(log, '')
    const env = { ...process.env, PATH: `${folder}${delimiter}${process.env.PATH}`, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', BREAKS_AT: String(breaksAt), BREAKS_WITH: String(code) }
    const { status, stdout, stderr } = spawnSync(process.execPath, [bin, ...args], { cwd: lead.root, encoding: 'utf8', env })
    return { ok: status === 0, out: stdout + stderr, calls: readFileSync(log, 'utf8').trim().split('\n').map(Number) }
  }
}

test('at whichever of its calls git breaks off, a folder with something that landed nowhere stays, whole', { ...LIMIT, skip: !LINUX && 'a git of our own in front of the real one' }, (t) => {
  const lead = startedToy(t)
  const place = lead.place('mine', 'builder', 'price')
  // Theirs is gone: whoever takes "git says nothing of it" for "it is deleted here" finds that in the history.
  place.write('data/brief.txt', 'mine\n')
  lead.write('data/brief.txt', text('brief'))
  lead.fine('land', 'brief')
  gone(lead, 'data/brief.txt')
  lead.fine('land', 'brief no more')
  const gut = countedGit(lead)
  const before = picture(place.root)
  for (const [args, codes] of [[['drop', place.root], [128, 1]], [['places', '--clear'], [128]]])
    for (const code of codes)
      for (let n = 1, calls = Infinity; n <= calls; n++) {
        rest(place.root)
        const run = gut(args, n, code)
        // One that broke off ends early; the longest way it ever went is the list of calls to break.
        calls = Math.max(run.calls.length, calls === Infinity ? 0 : calls)
        assert.ok(existsSync(place.root) && picture(place.root) === before, `LOST by gut ${args[0]} as git call ${n} ended with ${code}:\n${run.out}`)
        if (args[0] === 'drop') assert.equal(run.ok, false, run.out)
        assert.ok(n < 200)
        if (n === 1) calls = gut(args).calls.length
      }
})

test('four hundred files are asked in a few calls of git, none of them longer than Windows takes', { ...LIMIT, skip: !LINUX && 'a git of our own in front of the real one' }, (t) => {
  const lead = startedToy(t)
  const names = Array.from({ length: 400 }, (_, n) => `data/${'a-long-name-as-they-are-in-a-real-project-'.repeat(2)}${n}.txt`)
  const [landed, never] = ['landed', 'never'].map((name) => lead.place(name, 'builder', 'price'))
  for (const name of names) {
    for (const place of [landed, lead]) place.write(name, text(name))
    never.write(name, text(name, 7))
  }
  lead.fine('land', 'many')
  for (const name of names) lead.write(name, text(name, 2))
  lead.fine('land', 'many, further')
  const gut = countedGit(lead)
  for (const [{ root }, goes] of [[never, false], [landed, true]]) {
    const { ok, out, calls } = gut(['drop', root])
    assert.equal(ok, goes, out)
    assert.ok(calls.length <= 80, `${calls.length} calls of git`)
    assert.ok(Math.max(...calls) < 30_000, `a call of ${Math.max(...calls)} letters`)
  }
})

test('a refusal shows the lines that stand nowhere, and neither those the folder began with nor those that landed and went further', LIMIT, (t) => {
  const lead = startedToy(t)
  const numbered = (word, n) => Array.from({ length: n }, (_, i) => `${word} ${i + 1}.`)
  const old = numbered('old line', 200)
  lead.write('data/deep.txt', `${old.join('\n')}\n`)
  lead.fine('land', 'what was there before')
  const [deep, list] = ['deep', 'list'].map((name) => lead.place(name, 'builder', 'price'))
  deep.write('data/deep.txt', `${[...old.slice(0, 149), 'this one stands nowhere', ...old.slice(150)].join('\n')}\n`)
  list.write('data/list.txt', `${[...numbered('landed line', 12), 'this one came later'].join('\n')}\n`)
  list.write('data/further.txt', text('further'))
  lead.write('data/deep.txt', `${[...numbered('new line', 20), ...old.slice(20)].join('\n')}\n`)
  lead.write('data/list.txt', `${numbered('landed line', 12).join('\n')}\n`)
  lead.write('data/further.txt', text('further'))
  lead.fine('land', 'theirs')
  lead.write('data/list.txt', `${numbered('other line', 12).join('\n')}\n`)
  lead.write('data/further.txt', text('further', 2))
  lead.fine('land', 'further')
  // The overview counts as the refusal does.
  const lines = lead.fine('places').split(/\r?\n/)
  const told = lines[lines.findIndex((line) => line.endsWith(`  ${list.root}`)) + 1]
  assert.match(told, /\b1 files?\b/)
  const wrong = []
  for (const [{ root }, mine, theirs] of [[deep, 'this one stands nowhere', /old line|new line/], [list, 'this one came later', /landed line|other line/]]) {
    const { ok, out } = lead.gut('drop', root)
    assert.equal(ok, false, out)
    if (!out.includes(mine) || theirs.test(out)) wrong.push(out)
  }
  assert.deepEqual(wrong, [], wrong.join('\n'))
})

test('a repository inside keeps a folder as long as anything lies in it, and one that git cannot read is named', LIMIT, (t) => {
  const clone = makeToy(t)
  const inner = join(clone.root, 'inner')
  const plain = (cwd, ...args) => assert.equal(spawnSync('git', ['-c', 'user.name=toy', '-c', 'user.email=toy@example.test', ...args], { cwd }).status, 0, args.join(' '))
  clone.write('inner/work.txt', 'landed\n')
  plain(inner, 'init', '-q')
  plain(inner, 'add', '-A')
  plain(inner, 'commit', '-qm', 'landed')
  clone.git('add', '-A')
  clone.git('commit', '-qm', 'another repository inside')
  const begun = clone.begin()
  assert.ok(begun.ok, begun.out)
  const lead = Object.assign(clone.lead, { clone })
  const copied = (p) => cpSync(inner, join(p.root, 'inner'), { recursive: true })
  const cases = {
    untouched: { goes: true, does: () => {} },
    // Its version is the one that landed, so to git nothing is changed.
    'with-work-in-it': { goes: false, does: (p) => (copied(p), p.write('inner/work.txt', 'mine\n')), names: ['inner'] },
    'begun-here': { goes: false, does: (p) => (p.write('begun/work.txt', 'mine\n'), plain(join(p.root, 'begun'), 'init', '-q')), names: ['begun'] },
  }
  judge(lead, cases, makeCases(lead, cases))
})
