// Gut is given out on GitHub's green only when that green is about exactly this code.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const own = dirname(dirname(fileURLToPath(import.meta.url)))

test('the green of GitHub gives out exactly the code it ran on, and nothing else does', (t) => {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))
  const root = join(base, 'gut')
  mkdirSync(join(root, 'test'), { recursive: true })
  for (const name of ['bin', 'lib', 'package.json']) cpSync(join(own, name), join(root, name), { recursive: true })
  // Red wherever it is asked: only GitHub's word can give this out.
  writeFileSync(join(root, 'test', 'one.test.mjs'), "throw new Error('asked here')\n")
  const git = (...args) => {
    const run = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    return run.stdout
  }
  git('init', '-q')
  for (const [name, value] of [['user.name', 'toy'], ['user.email', 'toy@example.test'], ['core.autocrlf', 'false']]) git('config', name, value)
  git('add', '-A')
  git('commit', '-qm', 'x')
  const sha = 'a'.repeat(40)
  const tree = git('ls-tree', '-r', 'HEAD').trim().split('\n').map((line) => /^\d+ (\w+) (\w+)\t(.*)$/.exec(line)).map(([, type, one, path]) => ({ type, sha: one, path }))
  const run = { head_sha: sha, status: 'completed', conclusion: 'success', html_url: 'https://example.test/7' }
  writeFileSync(join(base, 'gh.mjs'), `import { readFileSync } from 'node:fs'
const said = JSON.parse(readFileSync(${JSON.stringify(join(base, 'said.json'))}, 'utf8'))
const path = process.argv.at(-1)
const answer = path.endsWith('commits/main') ? said.commit : path.includes('/git/trees/') ? said.tree : said.runs
if (!answer) process.exit(1)
console.log(JSON.stringify(answer))
`)
  const give = (more) => {
    writeFileSync(join(base, 'said.json'), JSON.stringify({ commit: { sha }, tree: { tree }, runs: { workflow_runs: [run] }, ...more }))
    const { NODE_TEST_CONTEXT: _context, ...env } = process.env
    const ended = spawnSync(process.execPath, ['bin/give.mjs', '--github'], { cwd: root, encoding: 'utf8', env: { ...env, LANDING_GH: JSON.stringify([process.execPath, join(base, 'gh.mjs')]) } })
    return { ok: ended.status === 0, out: ended.stdout + ended.stderr }
  }
  const now = join(root, '.given', 'now')
  const refused = {
    'a red run': { runs: { workflow_runs: [{ ...run, conclusion: 'failure' }] } },
    'a run at work': { runs: { workflow_runs: [{ ...run, status: 'in_progress', conclusion: null }] } },
    'a run of another version': { runs: { workflow_runs: [{ ...run, head_sha: 'b'.repeat(40) }] } },
    'no run': { runs: { workflow_runs: [] } },
    'no answer': { commit: null },
    'half a list of files': { tree: { tree, truncated: true } },
    'other code': { tree: { tree: tree.map((one) => (one.path === 'lib/store.mjs' ? { ...one, sha } : one)) } },
    'a file less': { tree: { tree: tree.filter((one) => one.path !== 'lib/store.mjs') } },
    'a file more': { tree: { tree: [...tree, { type: 'blob', path: 'lib/more.mjs', sha }] } },
    'a test nobody asked': { tree: { tree: tree.filter((one) => one.path !== 'test/one.test.mjs') } },
  }
  for (const [what, more] of Object.entries(refused)) {
    const got = give(more)
    assert.equal(got.ok, false, `${what}: ${got.out}`)
    assert.match(got.out, /NO .*[^]*nothing was given out/, what)
    assert.equal(existsSync(now), false, what)
  }
  const got = give({})
  assert.equal(got.ok, true, got.out)
  assert.equal(readFileSync(now, 'utf8').trim(), git('rev-parse', '--short=10', 'HEAD').trim())
})
