// BUILD-366, rule 4 after its attack: a day branch that somebody set back on GitHub, and a main of another name.
// No test here can reach a real remote: see land-remote-attack.test.mjs.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

process.env.GIT_ALLOW_PROTOCOL = 'file'
delete process.env.GUT_REMOTE_WAIT
for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete process.env[name]

const last = (out, count = 1) => out.trimEnd().split('\n').slice(-count).join('\n')

function withGithub(t, more = {}) {
  const lead = startedToy(t)
  const github = join(lead.base, 'github.git')
  const { git } = lead.clone
  git('init', '-q', '--bare', '-b', 'main', github)
  git('remote', 'add', 'origin', github)
  git('push', '-q', 'origin', 'main', 'day')
  const file = join(lead.base, 'gut.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), remote: 'origin', ...more }))
  lead.fine('settings', file)
  const hub = (...args) => git('--git-dir', github, ...args)
  return Object.assign(lead, {
    hub,
    here: () => git('rev-parse', 'refs/heads/day'),
    there: () => hub('rev-parse', 'refs/heads/day'),
    page(name) {
      lead.write(`${name}.md`, name)
      return lead.gut('land', `page ${name}`)
    },
  })
}
/** It landed here, and GitHub stands where it was. */
function keptHere(lead, { ok, out }, was, stood) {
  assert.equal(ok, true, out)
  assert.notEqual(lead.here(), was)
  assert.equal(lead.there(), stood)
  assert.match(last(out), /NOT on GitHub/)
}

test('a day branch that somebody set back on GitHub is not filled up again, and what is missing and how to go on is said', (t) => {
  const lead = withGithub(t)
  assert.equal(lead.page('a').ok, true)
  const [first, before] = [lead.here(), lead.hub('rev-parse', 'day~1')]
  lead.hub('update-ref', 'refs/heads/day', before)
  for (const name of ['b', 'c']) {
    const was = lead.here()
    const answer = lead.page(name)
    keptHere(lead, answer, was, before)
    assert.match(last(answer.out), new RegExp(first.slice(0, 7)))
    assert.match(last(answer.out), /page a/)
  }
  // Its own way out, word for word.
  const way = /-d (refs\/gut\/seen\/\S+), and/.exec(lead.page('d').out)[1]
  lead.clone.git('update-ref', '-d', way)
  assert.equal(lead.page('e').ok, true)
  assert.equal(lead.there(), lead.here())
})

test('a day branch that was written anew on GitHub is joined as any other, and what it lost still does not go up', (t) => {
  const lead = withGithub(t)
  lead.page('a')
  const tree = lead.hub('rev-parse', 'day~1^{tree}')
  const anew = lead.clone.git('-c', 'user.name=o', '-c', 'user.email=o@o', 'commit-tree', tree, '-p', lead.hub('rev-parse', 'day~1'), '-m', 'written anew')
  lead.clone.git('push', '-q', '--force', 'origin', `${anew}:refs/heads/day`)
  const was = lead.here()
  const { ok, out } = lead.page('b')
  assert.equal(ok, false, out)
  assert.equal(lead.here(), was)
  assert.equal(lead.there(), anew)
  assert.match(out, /written anew/)
  assert.match(out, /page a/)
})

test('a day branch that was taken away on GitHub is not made there again', (t) => {
  const lead = withGithub(t)
  lead.page('a')
  lead.hub('update-ref', '-d', 'refs/heads/day')
  const { ok, out } = lead.page('b')
  assert.equal(ok, true, out)
  assert.equal(lead.hub('for-each-ref', 'refs/heads/day'), '')
  assert.match(last(out), /NOT on GitHub/)
})

test('a set-back is not pushed over either when GitHub cannot be asked, and only takes the push', (t) => {
  const lead = withGithub(t)
  lead.page('a')
  const before = lead.hub('rev-parse', 'day~1')
  lead.hub('update-ref', 'refs/heads/day', before)
  lead.clone.git('config', 'remote.origin.uploadpack', 'false')
  const was = lead.here()
  keptHere(lead, lead.page('b'), was, before)
})

test('what somebody else pushed in between is no set-back: once it is here, landings go up again', (t) => {
  const lead = withGithub(t)
  lead.page('a')
  const { git } = lead.clone
  const theirs = git('-c', 'user.name=o', '-c', 'user.email=o@o', 'commit-tree', `${lead.there()}^{tree}`, '-p', lead.there(), '-m', 'theirs')
  git('push', '-q', 'origin', `${theirs}:refs/heads/day`)
  assert.equal(lead.page('b').ok, false)
  git('fetch', '-q', 'origin', 'day:day')
  const { ok, out } = lead.gut('land', 'page b')
  assert.equal(ok, true, out)
  assert.equal(lead.there(), lead.here())
})

for (const [how, more] of [['GitHub itself calls its first branch so', {}], ['the settings call it so', { main: 'day' }]])
  test(`a main under another name is never pushed: ${how}`, (t) => {
    const lead = withGithub(t, more)
    if (!more.main) lead.hub('symbolic-ref', 'HEAD', 'refs/heads/day')
    const [was, stood] = [lead.here(), lead.there()]
    keptHere(lead, lead.page('a'), was, stood)
  })
