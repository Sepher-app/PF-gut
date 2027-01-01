// BUILD-366, rule 4, read by somebody who wrote none of it. No test here can reach a real remote: GitHub is a folder, and
// git may talk to folders alone.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

process.env.GIT_ALLOW_PROTOCOL = 'file'
delete process.env.GUT_REMOTE_WAIT
for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete process.env[name]

const last = (out) => out.trimEnd().split('\n').at(-1)

function withGithub(t) {
  const lead = startedToy(t)
  const github = join(lead.base, 'github.git')
  const { git } = lead.clone
  git('init', '-q', '--bare', '-b', 'main', github)
  git('remote', 'add', 'origin', github)
  git('push', '-q', 'origin', 'main', 'day')
  const hub = (...args) => git('--git-dir', github, ...args)
  const file = join(lead.base, 'gut.json')
  return Object.assign(lead, {
    github,
    hub,
    here: () => git('rev-parse', 'refs/heads/day'),
    there: () => hub('rev-parse', 'refs/heads/day'),
    settings(more) {
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), remote: 'origin', ...more }))
      lead.fine('settings', file)
    },
  })
}

test('a landing that began before another one was pushed goes to GitHub too, and nobody is said to have set the branch back', async (t) => {
  const lead = withGithub(t)
  const second = lead.place('second', 'lead')
  const at = lead.base.replaceAll('\\', '/')
  // The second looks at GitHub, then is asked for so long that the first has landed and its push is through.
  const script = join(lead.base, 'slow.mjs')
  writeFileSync(script, `import { existsSync, writeFileSync } from 'node:fs'
const until = async (file) => { for (let n = 0; n < 300 && !existsSync(file); n++) await new Promise((done) => setTimeout(done, 100)) }
if (existsSync('b.md')) {
  writeFileSync('${at}/second-began', '')
  await until('${at}/first-ended')
}
`)
  lead.settings({ checks: [{ name: 'slow', run: [script] }] })
  second.write('b.md', 'b')
  let hasBegun = false
  const began = new Promise((done) => {
    const look = setInterval(() => {
      try {
        readFileSync(`${at}/second-began`)
        hasBegun = true
      } catch {
        return
      }
      clearInterval(look)
      done()
    }, 50)
    setTimeout(() => (clearInterval(look), done()), 60_000).unref()
  })
  const late = second.later('land', 'another page')
  await began
  assert.ok(hasBegun, 'the second is being asked')
  lead.write('a.md', 'a')
  const early = await lead.later('land', 'a page')
  assert.equal(early.ok, true, early.out)
  assert.match(last(early.out), /pushed to GitHub/)
  writeFileSync(`${at}/first-ended`, '')
  const { ok, out } = await late
  assert.equal(ok, true, out)
  assert.ok(lead.clone.git('show', 'day:b.md'))
  assert.doesNotMatch(out, /set origin\/day back/)
  assert.equal(lead.there(), lead.here(), out)
})

test('a main of another name is not pushed either when GitHub gave no answer to what it calls its main', (t) => {
  const lead = withGithub(t)
  lead.settings({})
  lead.hub('symbolic-ref', 'HEAD', 'refs/heads/day')
  // It answers no question, and takes the push.
  lead.clone.git('config', 'remote.origin.uploadpack', 'false')
  const stood = lead.there()
  lead.write('a.md', 'a')
  const { ok, out } = lead.gut('land', 'a page')
  assert.equal(ok, true, out)
  assert.equal(lead.there(), stood, out)
})
