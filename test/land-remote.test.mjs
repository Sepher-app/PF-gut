// BUILD-366, rule 4: `gut land` looks at GitHub first and pushes last, where the settings say so.
//
// Fixed names, and no others:
// - `remote` in gut.json: the name git has for GitHub in that clone ("origin"). Left out: as today, and nothing is asked.
// - GUT_REMOTE_WAIT: how many milliseconds one question to GitHub may take, a fetch or a push. Without it a *guess*: 20 s
//   for the look, 120 s for the push. Only the two promises about a GitHub that never answers set it.
// A landing that went in ends 0, also when it could not be pushed, as with a red rule after it. A refused one ends 1.
//
// No test here can reach a real remote: each has a clone and a "GitHub" of its own, both folders in its own temporary
// folder, and GIT_ALLOW_PROTOCOL lets git talk to folders alone, whoever starts it from here.
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

process.env.GIT_ALLOW_PROTOCOL = 'file'
delete process.env.GUT_REMOTE_WAIT
for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete process.env[name]

const slashes = (path) => path.replaceAll('\\', '/')
const settings = (lead, more) => {
  const file = join(lead.base, 'gut.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...more }))
  lead.fine('settings', file)
}
const hook = (folder, name, lines) => {
  mkdirSync(join(folder, 'hooks'), { recursive: true })
  writeFileSync(join(folder, 'hooks', name), ['#!/bin/sh', ...lines, ''].join('\n'))
  chmodSync(join(folder, 'hooks', name), 0o755)
}

/** A day that began, and a folder that plays GitHub and holds main and the day branch. `remote: null` leaves the setting out. */
function withGithub(t, { remote = 'origin', ...more } = {}) {
  const lead = startedToy(t)
  const github = join(lead.base, 'github.git')
  const pushes = join(lead.base, 'pushes')
  const { git } = lead.clone
  const hub = (...args) => git('--git-dir', github, ...args)
  git('init', '-q', '--bare', '-b', 'main', github)
  git('remote', 'add', 'origin', github)
  git('push', '-q', 'origin', 'main', 'day')
  // Every try to change anything there is on record, a refused one too.
  hook(github, 'pre-receive', [`cat >> '${slashes(pushes)}'`])
  settings(lead, { ...(remote !== null && { remote }), ...more })
  let other = null
  return Object.assign(lead, {
    github,
    hub,
    /** What GitHub was asked to change: [{ from, to, ref }]. */
    pushed: () => (existsSync(pushes) ? readFileSync(pushes, 'utf8').trim().split('\n') : []).filter(Boolean).map((line) => line.split(' ')).map(([from, to, ref]) => ({ from, to, ref })),
    here: (name = 'day') => git('rev-parse', `refs/heads/${name}`),
    there: (name = 'day') => hub('rev-parse', `refs/heads/${name}`),
    refs: () => hub('for-each-ref', '--format=%(refname) %(objectname)').split('\n'),
    /** The clone of somebody else, standing on GitHub's newest. */
    other() {
      other ??= join(lead.base, 'other')
      if (!existsSync(other)) git('clone', '-q', '-b', 'day', github, other)
      for (const [name, value] of [['user.name', 'other'], ['user.email', 'other@example.test']]) git('-C', other, 'config', name, value)
      git('-C', other, 'fetch', '-q', 'origin')
      git('-C', other, 'reset', '-q', '--hard', 'origin/day')
      return other
    },
    /** Somebody else commits and pushes to the day branch. */
    elsewhere(file, text, words) {
      const at = this.other()
      writeFileSync(join(at, file), text)
      git('-C', at, 'add', '-A')
      git('-C', at, 'commit', '-qm', words)
      git('-C', at, 'push', '-q', 'origin', 'day')
      return git('-C', at, 'rev-parse', 'HEAD')
    },
  })
}

/** A check of the project that leaves a mark, so that it shows whether anything was asked. */
function marking(lead) {
  const mark = join(lead.base, 'asked')
  const script = join(lead.base, 'mark.mjs')
  writeFileSync(script, `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(mark)}, '')\n`)
  settings(lead, { checks: [{ name: 'a mark', run: [script] }] })
  return { wasAsked: () => existsSync(mark), forget: () => rmSync(mark, { force: true }) }
}

const last = (out, count = 3) => out.trimEnd().split('\n').slice(-count).join('\n')
const GITHUB = /GitHub|origin/i
const NOT_THERE = /\bnot\b[^\n]*(?:push|GitHub|origin)|push[^\n]*(?:fail|refus|reject|\bnot\b)|(?:GitHub|origin)[^\n]*(?:refus|reject|\bnot\b)/i
const LANDED = /landed as \w+/
/** It went in here, and the last words are that it is not on GitHub. */
function landedOnlyHere(lead, { ok, out }, before) {
  assert.match(out, LANDED)
  assert.equal(ok, true, out)
  assert.notEqual(lead.here(), before, 'the landing stands on this PC')
  assert.match(last(out), GITHUB, out)
  assert.match(last(out), NOT_THERE, out)
}
function refused(lead, { ok, out }, before) {
  assert.equal(ok, false, out)
  assert.doesNotMatch(out, LANDED)
  assert.equal(lead.here(), before, 'nothing landed')
}

test('a landing is on GitHub when it ends, on the day branch and nowhere else, and the last words say so', (t) => {
  const lead = withGithub(t)
  const [main, was] = [lead.there('main'), lead.there()]
  lead.write('a.md', 'a')
  const out = lead.fine('land', 'a page')
  assert.equal(lead.there(), lead.here())
  assert.notEqual(lead.there(), was)
  assert.deepEqual(lead.pushed(), [{ from: was, to: lead.here(), ref: 'refs/heads/day' }])
  assert.equal(lead.there('main'), main)
  assert.match(out, LANDED)
  assert.match(last(out), GITHUB)
  assert.match(last(out), /push|is on|up to date/i)
  assert.doesNotMatch(last(out), NOT_THERE)
})

test('when GitHub has a landing this PC lacks, nothing is asked, landed or pushed, and the way out is said', (t) => {
  const lead = withGithub(t)
  const { wasAsked } = marking(lead)
  const before = lead.here()
  const theirs = lead.elsewhere('theirs.md', 'theirs', 'work of somebody else')
  lead.write('a.md', 'a')
  const answer = lead.gut('land', 'a page')
  refused(lead, answer, before)
  assert.equal(wasAsked(), false, 'it looks before it begins')
  assert.equal(lead.there(), theirs)
  assert.deepEqual(lead.pushed().filter((one) => one.to !== theirs), [])
  assert.match(answer.out, GITHUB)
  assert.match(answer.out, new RegExp(`${theirs.slice(0, 7)}|work of somebody else`), 'which landing is missing here')
  assert.match(answer.out, /\b(?:gut|git) (?:join|fetch|pull|take|merge|-C)\b/, 'what to type')
  assert.equal(lead.read('a.md'), 'a', 'what was made here is still in the folder')
  // Once this PC has it, the same landing goes in and up, on top of theirs.
  lead.clone.git('fetch', '-q', 'origin', 'day:day')
  lead.fine('land', 'a page')
  assert.equal(lead.there(), lead.here())
  assert.equal(lead.hub('show', 'day:theirs.md'), 'theirs')
  assert.equal(lead.hub('show', 'day:a.md'), 'a')
})

test('when both sides have landings of their own, nothing lands on top, and a landing that joins the two goes through', (t) => {
  const lead = withGithub(t, { remote: null })
  lead.write('ours.md', 'ours')
  lead.fine('land', 'ours, never pushed')
  settings(lead, { remote: 'origin' })
  const [ours, theirs] = [lead.here(), lead.elsewhere('theirs.md', 'theirs', 'work of somebody else')]
  lead.write('a.md', 'a')
  const answer = lead.gut('land', 'a page')
  refused(lead, answer, ours)
  assert.match(answer.out, GITHUB)
  assert.equal(lead.there(), theirs)
  // Joining is a landing too: it may not be refused for lacking what it brings.
  const second = lead.place('second', 'lead')
  second.fine('join', 'origin/day')
  second.fine('land', 'both sides')
  assert.equal(lead.there(), lead.here())
  for (const one of [ours, theirs]) lead.hub('merge-base', '--is-ancestor', one, 'day')
  lead.fine('land', 'a page')
  assert.equal(lead.there(), lead.here())
  for (const file of ['ours.md', 'theirs.md', 'a.md']) assert.ok(lead.hub('show', `day:${file}`))
})

test('a join of what GitHub had an hour ago is refused when more has come there since', (t) => {
  const lead = withGithub(t)
  lead.elsewhere('theirs.md', 'theirs', 'the first of them')
  lead.clone.git('fetch', '-q', 'origin')
  lead.fine('join', 'origin/day')
  const before = lead.here()
  const newest = lead.elsewhere('later.md', 'later', 'the second of them')
  refused(lead, lead.gut('land', 'both sides'), before)
  assert.equal(lead.there(), newest)
})

test('landings that were never pushed are no hindrance, and go up with the next one', (t) => {
  const lead = withGithub(t, { remote: null })
  const was = lead.there()
  for (const name of ['one', 'two']) {
    lead.write(`${name}.md`, name)
    lead.fine('land', name)
  }
  assert.equal(lead.there(), was)
  settings(lead, { remote: 'origin' })
  lead.write('three.md', 'three')
  lead.fine('land', 'three')
  assert.equal(lead.there(), lead.here())
  for (const name of ['one', 'two', 'three']) assert.equal(lead.hub('show', `day:${name}.md`), name)
})

test('a day branch GitHub does not know yet comes there with its first landing', (t) => {
  const lead = withGithub(t)
  lead.hub('update-ref', '-d', 'refs/heads/day')
  lead.clone.git('fetch', '-q', '--prune', 'origin')
  lead.write('a.md', 'a')
  lead.fine('land', 'a page')
  assert.equal(lead.there(), lead.here())
})

// True today but for the setting, which gut does not know yet.
test('a landing that is red pushes nothing, not even what waited here before', (t) => {
  const lead = withGithub(t, { remote: null })
  lead.write('one.md', 'one')
  lead.fine('land', 'one')
  settings(lead, { remote: 'origin' })
  const [before, was] = [lead.here(), lead.there()]
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 3')
  const answer = lead.gut('land', 'a wrong rate')
  refused(lead, answer, before)
  assert.match(answer.out, /a price is two/)
  assert.equal(lead.there(), was)
  assert.deepEqual(lead.pushed(), [])
})

test('when somebody pushes while it lands, their work stays, the landing stays here, and that it is not on GitHub is said last', (t) => {
  const lead = withGithub(t)
  // The clone's own settings push by force; gut may not.
  lead.clone.git('config', 'remote.origin.push', '+refs/heads/*:refs/heads/*')
  const other = lead.other()
  const script = join(lead.base, 'meanwhile.mjs')
  const done = join(lead.base, 'done')
  writeFileSync(script, `import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
for (const name of Object.keys(process.env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR)$/.test(name)) delete process.env[name]
const git = (...args) => execFileSync('git', args, { cwd: ${JSON.stringify(other)} })
if (!existsSync(${JSON.stringify(done)})) {
  writeFileSync(${JSON.stringify(done)}, '')
  git('commit', '-q', '--allow-empty', '-m', 'in the middle of it')
  git('push', '-q', 'origin', 'day')
}
`)
  settings(lead, { checks: [{ name: 'meanwhile', run: [script] }] })
  const before = lead.here()
  lead.write('a.md', 'a')
  const answer = lead.gut('land', 'a page')
  const theirs = lead.clone.git('-C', other, 'rev-parse', 'HEAD')
  assert.equal(lead.hub('log', '-1', '--format=%s', 'day'), 'in the middle of it')
  assert.equal(lead.there(), theirs)
  landedOnlyHere(lead, answer, before)
  // The next one sees that the two have parted.
  lead.write('b.md', 'b')
  refused(lead, lead.gut('land', 'another page'), lead.here())
  assert.equal(lead.there(), theirs)
})

test('a push that GitHub or the clone refuses leaves the landing as it is, its reason is said last, and the next landing takes it along', (t) => {
  const lead = withGithub(t)
  const was = lead.there()
  hook(lead.github, 'pre-receive', ['cat > /dev/null', 'echo "no entry today" >&2', 'exit 1'])
  let before = lead.here()
  lead.write('a.md', 'a')
  const byGithub = lead.gut('land', 'a page')
  landedOnlyHere(lead, byGithub, before)
  assert.match(last(byGithub.out, 12), /no entry today/)
  hook(lead.github, 'pre-receive', ['cat > /dev/null'])
  // A guard of the clone's own before each push is asked and obeyed.
  const hooks = join(lead.clone.root, '.git')
  hook(hooks, 'pre-push', ['echo "the guard says no" >&2', 'exit 1'])
  before = lead.here()
  lead.write('b.md', 'b')
  const byClone = lead.gut('land', 'another page')
  landedOnlyHere(lead, byClone, before)
  assert.match(last(byClone.out, 12), /the guard says no/)
  assert.equal(lead.there(), was)
  rmSync(join(hooks, 'hooks', 'pre-push'))
  lead.write('c.md', 'c')
  lead.fine('land', 'a third page')
  assert.equal(lead.there(), lead.here())
})

test('with GitHub out of reach a landing goes in, and that it is not there is said last; the next one takes it along', (t) => {
  const lead = withGithub(t)
  renameSync(lead.github, `${lead.github}.away`)
  const before = lead.here()
  lead.write('a.md', 'a')
  const answer = lead.gut('land', 'a page')
  landedOnlyHere(lead, answer, before)
  renameSync(`${lead.github}.away`, lead.github)
  lead.write('b.md', 'b')
  lead.fine('land', 'another page')
  assert.equal(lead.there(), lead.here())
  assert.equal(lead.hub('show', 'day:a.md'), 'a')
})

/** GitHub takes the question and never answers, until `hold` is gone. Counted in no seconds: it would wait for ever. */
async function neverAnswers(t, what) {
  process.env.GUT_REMOTE_WAIT = '1500'
  t.after(() => delete process.env.GUT_REMOTE_WAIT)
  const lead = withGithub(t)
  const [hold, reached, script] = ['hold', 'reached', 'hang.mjs'].map((name) => join(lead.base, name))
  writeFileSync(hold, '')
  writeFileSync(script, `import { existsSync, writeFileSync } from 'node:fs'
writeFileSync(${JSON.stringify(reached)}, '')
setInterval(() => existsSync(${JSON.stringify(hold)}) || process.exit(1), 100)
`)
  lead.clone.git('config', `remote.origin.${what}`, `'${slashes(process.execPath)}' '${slashes(script)}'`)
  const before = lead.here()
  lead.write('a.md', 'a')
  let isLate = false
  // Only the end of a landing that hangs for ever; one that gives up ends long before.
  const end = setTimeout(() => {
    isLate = true
    rmSync(hold, { force: true })
  }, 90_000)
  const answer = await lead.later('land', 'a page')
  clearTimeout(end)
  rmSync(hold, { force: true })
  assert.equal(existsSync(reached), true, `GitHub was never asked:\n${answer.out}`)
  assert.equal(isLate, false, 'it waited for an answer that never came')
  return { lead, answer, before }
}

test('a GitHub that takes the look and never answers stops no landing, and is said', async (t) => {
  const { lead, answer, before } = await neverAnswers(t, 'uploadpack')
  assert.equal(answer.ok, true, answer.out)
  assert.match(answer.out, LANDED)
  assert.notEqual(lead.here(), before)
  assert.match(answer.out, /(?:GitHub|origin)[^\n]*(?:\bnot\b|\bno\b|reach|answer|time)|(?:\bnot\b|\bno\b|reach|answer)[^\n]*(?:GitHub|origin)/i)
})

test('a GitHub that takes the push and never answers leaves the landing here, and that is said last', async (t) => {
  const { lead, answer, before } = await neverAnswers(t, 'receivepack')
  landedOnlyHere(lead, answer, before)
})

test('only the day branch ever goes up, by no force and with no tag, whatever git is told to push in this clone', (t) => {
  const lead = withGithub(t, { remote: null })
  const { git } = lead.clone
  lead.write('one.md', 'one')
  lead.fine('land', 'one')
  git('tag', '-a', 'v9', '-m', 'a release', 'day')
  // One name for a tag and the branch: git alone would not know which is meant.
  git('tag', 'day', 'main')
  git('branch', 'private', 'refs/heads/day')
  git('commit', '-q', '--allow-empty', '-m', 'main here, for nobody yet')
  git('config', 'push.followTags', 'true')
  git('config', 'push.default', 'matching')
  git('config', 'remote.origin.push', '+refs/heads/*:refs/heads/*')
  lead.hub('update-ref', 'refs/heads/theirs', 'refs/heads/main')
  settings(lead, { remote: 'origin' })
  const before = lead.refs()
  const mine = () => git('for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads').split('\n').filter((line) => !line.startsWith('refs/heads/day '))
  const own = mine()
  lead.write('a.md', 'a')
  lead.fine('land', 'a page')
  assert.equal(lead.there(), lead.here())
  assert.deepEqual(lead.pushed().map((one) => one.ref), ['refs/heads/day'])
  const others = (refs) => refs.filter((line) => !line.startsWith('refs/heads/day '))
  assert.deepEqual(others(lead.refs()), others(before))
  assert.deepEqual(mine(), own, 'and looking there moves no branch here')
})

test('main is never pushed, also where it is the day branch itself, and the last words say that it is only here', (t) => {
  const lead = withGithub(t)
  const { git } = lead.clone
  git('switch', '-q', '-c', 'aside')
  lead.clone.fine('begin', 'main', join(lead.base, 'on-main'), '--with', join(lead.base, 'gut.json'))
  const second = lead.clone.place('second', 'lead')
  const was = lead.there('main')
  second.write('a.md', 'a')
  const answer = second.gut('land', 'a page')
  assert.match(answer.out, LANDED)
  assert.notEqual(lead.here('main'), was)
  assert.equal(lead.there('main'), was)
  assert.deepEqual(lead.pushed(), [])
  assert.match(last(answer.out), /main/)
  assert.match(last(answer.out), NOT_THERE)
})

// True today, and has to stay true.
test('a project that names no remote lands as today: nothing is looked at, pushed or said', (t) => {
  const lead = withGithub(t, { remote: null })
  const theirs = lead.elsewhere('theirs.md', 'theirs', 'work of somebody else')
  const asked = lead.pushed().length
  lead.write('a.md', 'a')
  const out = lead.fine('land', 'a page')
  assert.match(last(out, 1), /landed as/)
  assert.doesNotMatch(out, GITHUB)
  assert.equal(lead.there(), theirs)
  assert.equal(lead.pushed().length, asked)
  assert.notEqual(lead.clone.git('rev-parse', 'refs/remotes/origin/day'), theirs)
})

// True today but for the setting, which gut does not know yet.
test('a clone with no remote at all lands as today, also where the settings name one', (t) => {
  const lead = withGithub(t)
  lead.clone.git('remote', 'remove', 'origin')
  lead.write('a.md', 'a')
  assert.match(lead.fine('land', 'a page'), LANDED)
  assert.deepEqual(lead.pushed(), [])
})

test('settings that name a remote this clone does not have push to no other, and that is said last', (t) => {
  const lead = withGithub(t, { remote: 'orign' })
  const [before, refs] = [lead.here(), lead.refs()]
  lead.write('a.md', 'a')
  const { ok, out } = lead.gut('land', 'a page')
  assert.equal(ok, true, out)
  assert.match(out, LANDED)
  assert.notEqual(lead.here(), before)
  assert.match(last(out), /orign/)
  assert.deepEqual(lead.refs(), refs)
  assert.deepEqual(lead.pushed(), [])
})

test('two landings at once both reach GitHub, whichever push comes first, and neither says it did not', async (t) => {
  const lead = withGithub(t)
  const second = lead.place('second', 'lead')
  // GitHub holds the first push until a second one is there, or for some seconds, and the second until the first is through.
  const at = slashes(lead.base)
  const until = (file) => [`n=0; while [ ! -e '${at}/${file}' ] && [ $n -lt 60 ]; do sleep 0.1; n=$((n+1)); done`]
  hook(lead.github, 'pre-receive', [
    'cat > /dev/null',
    `if mkdir '${at}/first' 2>/dev/null; then`,
    ...until('second-in'),
    'else',
    `  : > '${at}/second-in'`,
    ...until('first-out'),
    'fi',
  ])
  hook(lead.github, 'post-receive', ['cat > /dev/null', `: > '${at}/first-out'`])
  lead.write('a.md', 'a')
  second.write('b.md', 'b')
  const answers = await Promise.all([lead.later('land', 'a page'), second.later('land', 'another page')])
  for (const { ok, out } of answers) {
    assert.equal(ok, true, out)
    assert.match(out, LANDED)
    assert.match(last(out), GITHUB, out)
    assert.doesNotMatch(last(out), NOT_THERE, out)
  }
  assert.equal(lead.there(), lead.here())
  for (const file of ['a.md', 'b.md']) assert.ok(lead.hub('show', `day:${file}`))
})

test('what was tried green long ago lands unasked and goes up, but never past what came to GitHub since', (t) => {
  const lead = withGithub(t)
  const { wasAsked, forget } = marking(lead)
  lead.write('a.md', 'a')
  lead.fine('try')
  assert.equal(wasAsked(), true)
  forget()
  lead.fine('land', 'a page')
  assert.equal(wasAsked(), false, 'green already, on exactly these files')
  assert.equal(lead.there(), lead.here())
  lead.write('b.md', 'b')
  lead.fine('try')
  const before = lead.here()
  const theirs = lead.elsewhere('theirs.md', 'theirs', 'came while it lay there')
  refused(lead, lead.gut('land', 'another page'), before)
  assert.equal(lead.there(), theirs)
})

test('with a rule of the project red a landing is pushed like any other, and nobody is told to mend it before a push', (t) => {
  const lead = withGithub(t)
  const rule = join(lead.base, 'rule.mjs')
  writeFileSync(rule, "console.log('a page too many')\nprocess.exit(1)\n")
  settings(lead, { after: [{ name: 'pages', run: [rule] }] })
  lead.write('a.md', 'a')
  const out = lead.fine('land', 'a page')
  assert.equal(lead.there(), lead.here())
  assert.match(last(out), /pages/)
  assert.match(last(out), GITHUB)
  assert.doesNotMatch(out, /before you push/i)
  // Both went wrong: that it is only here still comes last.
  renameSync(lead.github, `${lead.github}.away`)
  const before = lead.here()
  lead.write('b.md', 'b')
  const answer = lead.gut('land', 'another page')
  landedOnlyHere(lead, answer, before)
  assert.match(answer.out, /a page too many/)
  assert.match(last(answer.out, 1), NOT_THERE)
})
