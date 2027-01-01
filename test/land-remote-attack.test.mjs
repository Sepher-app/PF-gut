// BUILD-366, rule 4 attacked: wrong versions of lib/remote.mjs that kept every promise of land-remote.test.mjs.
// No test here can reach a real remote: each has a clone and a "GitHub" of its own, both folders in its own temporary
// folder, and GIT_ALLOW_PROTOCOL lets git talk to folders alone, whoever starts it from here.
import assert from 'node:assert/strict'
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

process.env.GIT_ALLOW_PROTOCOL = 'file'
delete process.env.GUT_REMOTE_WAIT
for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete process.env[name]

const slashes = (path) => path.replaceAll('\\', '/')
const settings = (folder, more) => {
  const file = join(folder.base, 'gut.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...more }))
  return file
}

/** A day that began, and a folder that plays GitHub and holds main and the day branch. */
function withGithub(t) {
  const lead = startedToy(t)
  const github = join(lead.base, 'github.git')
  const { git } = lead.clone
  git('init', '-q', '--bare', '-b', 'main', github)
  git('remote', 'add', 'origin', github)
  git('push', '-q', 'origin', 'main', 'day')
  lead.fine('settings', settings(lead, { remote: 'origin' }))
  const hub = (...args) => git('--git-dir', github, ...args)
  return Object.assign(lead, {
    github,
    hub,
    here: (name = 'day') => git('rev-parse', `refs/heads/${name}`),
    there: (name = 'day') => hub('rev-parse', `refs/heads/${name}`),
    /** Somebody else commits and pushes to the day branch. */
    elsewhere(file, words) {
      const at = join(lead.base, 'other')
      if (!existsSync(at)) git('clone', '-q', '-b', 'day', github, at)
      for (const [name, value] of [['user.name', 'other'], ['user.email', 'other@example.test']]) git('-C', at, 'config', name, value)
      writeFileSync(join(at, file), words)
      git('-C', at, 'add', '-A')
      git('-C', at, 'commit', '-qm', words)
      git('-C', at, 'push', '-q', 'origin', 'day')
      return git('-C', at, 'rev-parse', 'HEAD')
    },
    /** GitHub gives no answer to a question, and takes a push all the same. */
    deaf: () => git('config', 'remote.origin.uploadpack', 'false'),
  })
}
const last = (out, count = 3) => out.trimEnd().split('\n').slice(-count).join('\n')

test('a GitHub that could not be asked is never pushed over, though this clone knows from a fetch what stands there', (t) => {
  const lead = withGithub(t)
  const theirs = lead.elsewhere('theirs.md', 'work of somebody else')
  lead.clone.git('fetch', '-q', 'origin')
  lead.deaf()
  const before = lead.here()
  lead.write('a.md', 'a')
  const { ok, out } = lead.gut('land', 'a page')
  assert.equal(ok, true, out)
  assert.notEqual(lead.here(), before, 'it landed here')
  assert.equal(lead.there(), theirs, 'and their work is still there')
  assert.match(last(out), /NOT on GitHub/)
})

// Turned round on 1 January 2027: it wanted the push. Unasked, nobody knows which branch GitHub calls its main.
test('a GitHub that gives no answer gets no push, also where it would take one; the last words say so, and the next landing takes it along', (t) => {
  const lead = withGithub(t)
  const before = lead.there()
  lead.deaf()
  lead.write('a.md', 'a')
  const { ok, out } = lead.gut('land', 'a page')
  assert.equal(ok, true, out)
  assert.equal(lead.there(), before)
  assert.match(last(out), /NOT on GitHub/)
  lead.clone.git('config', '--unset', 'remote.origin.uploadpack')
  lead.write('b.md', 'b')
  lead.fine('land', 'another page')
  assert.equal(lead.there(), lead.here())
})

test('a push that arrived though its answer was lost is told as on GitHub, and not as missing there', (t) => {
  const lead = withGithub(t)
  const script = join(lead.base, 'takes-and-fails.sh')
  writeFileSync(script, '#!/bin/sh\ngit-receive-pack "$@" || git receive-pack "$@"\nexit 1\n')
  chmodSync(script, 0o755)
  lead.clone.git('config', 'remote.origin.receivepack', slashes(script))
  lead.write('a.md', 'a')
  const { ok, out } = lead.gut('land', 'a page')
  assert.equal(ok, true, out)
  assert.equal(lead.there(), lead.here(), 'it is there')
  assert.match(last(out, 1), /GitHub/)
  assert.doesNotMatch(last(out, 1), /\bnot\b/i)
})

test('a main that is called master is never pushed either', (t) => {
  const lead = withGithub(t)
  const { git } = lead.clone
  git('branch', 'master')
  git('push', '-q', 'origin', 'master')
  lead.clone.fine('begin', 'master', join(lead.base, 'on-master'), '--with', join(lead.base, 'gut.json'))
  const second = lead.clone.place('second', 'lead')
  const was = lead.there('master')
  second.write('a.md', 'a')
  const { ok, out } = second.gut('land', 'a page')
  assert.equal(ok, true, out)
  assert.notEqual(lead.here('master'), was)
  assert.equal(lead.there('master'), was)
  assert.match(last(out), /NOT on GitHub/)
})

test('when GitHub says that it has more and then does not hand it over, nothing lands on top of what this PC lacks', (t) => {
  const lead = withGithub(t)
  const theirs = lead.elsewhere('theirs.md', 'work of somebody else')
  const [script, asked] = ['answers-once.sh', 'asked-once'].map((name) => join(lead.base, name))
  writeFileSync(script, `#!/bin/sh\n[ -e '${slashes(asked)}' ] && exit 1\n: > '${slashes(asked)}'\ngit-upload-pack "$@" || git upload-pack "$@"\n`)
  chmodSync(script, 0o755)
  lead.clone.git('config', 'remote.origin.uploadpack', slashes(script))
  const before = lead.here()
  lead.write('a.md', 'a')
  const { ok, out } = lead.gut('land', 'a page')
  assert.equal(existsSync(asked), true, 'it was asked')
  assert.equal(ok, false, out)
  assert.equal(lead.here(), before, 'nothing landed')
  assert.equal(lead.there(), theirs)
  assert.match(out, new RegExp(theirs.slice(0, 7)), 'which landing is missing here')
})
