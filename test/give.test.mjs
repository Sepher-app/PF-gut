// Everybody runs what was given out, not what somebody is changing.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const own = dirname(dirname(fileURLToPath(import.meta.url)))

test('open edits and red commits reach nobody, and the version before can come back', (t) => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))
  const { GUT_OWN: _own, NODE_TEST_CONTEXT: _context, ...env } = process.env
  const node = (...args) => {
    const run = spawnSync(process.execPath, args.map((one, n) => (n === 0 ? join(root, one) : one)), { cwd: root, encoding: 'utf8', env })
    return { ok: run.status === 0, out: run.stdout + run.stderr }
  }
  const git = (...args) => assert.equal(spawnSync('git', args, { cwd: root }).status, 0)
  const commit = () => (git('add', '-A'), git('commit', '-qm', 'x'))
  const says = (word) => writeFileSync(join(root, 'lib', 'commands.mjs'), `console.log('${word}')\n`)
  const check = (green) => writeFileSync(join(root, 'test', 'one.test.mjs'), `import test from 'node:test'\ntest('one', () => { if (!${green}) throw new Error('no') })\n`)
  cpSync(join(own, 'bin'), join(root, 'bin'), { recursive: true })
  cpSync(join(own, 'lib'), join(root, 'lib'), { recursive: true })
  for (const name of ['test', 'node_modules']) mkdirSync(join(root, name))
  writeFileSync(join(root, 'node_modules', 'keep.txt'), 'kept')
  writeFileSync(join(root, 'package.json'), '{"type":"module"}')
  git('init', '-q')
  git('config', 'user.name', 'toy')
  git('config', 'user.email', 'toy@example.test')
  says('first')
  check(true)
  writeFileSync(join(root, '.gitignore'), 'node_modules/\n')
  commit()
  assert.match(node('bin/gut.mjs').out, /first/, 'nothing given out: its own files')
  says('open edit')
  const given = node('bin/give.mjs')
  assert.equal(given.ok, true, given.out)
  assert.match(node('bin/gut.mjs').out, /first/)
  assert.ok(existsSync(join(root, 'node_modules', 'keep.txt')), 'the packages behind the link stay')
  commit()
  check(false)
  commit()
  const red = node('bin/give.mjs')
  assert.equal(red.ok, false)
  assert.match(red.out, /tests are red[^]*nothing was given out/)
  assert.match(node('bin/gut.mjs').out, /first/)
  check(true)
  says('second')
  commit()
  assert.equal(node('bin/give.mjs').ok, true)
  assert.match(node('bin/gut.mjs').out, /second/)
  assert.match(node('bin/give.mjs').out, /already/)
  assert.equal(node('bin/give.mjs', '--back').ok, true)
  // One that everybody ran until a moment ago stays, however long ago it was given out.
  const old = new Date(Date.now() - 30 * 24 * 3600e3)
  const versions = () => readdirSync(join(root, '.given'), { withFileTypes: true }).filter((one) => one.isDirectory()).map((one) => one.name)
  for (const name of versions()) utimesSync(join(root, '.given', name), old, old)
  for (const word of ['third', 'fourth']) {
    says(word)
    commit()
    assert.equal(node('bin/give.mjs').ok, true)
  }
  assert.equal(versions().length, 3, 'the first, the third and the fourth; the second was left behind a month ago')
  assert.equal(node('bin/give.mjs', '--back').ok, true)
  assert.match(node('bin/gut.mjs').out, /third/)
  const now = readFileSync(join(root, '.given', 'now'), 'utf8')
  writeFileSync(join(root, '.given', 'now'), readFileSync(join(root, '.given', 'before'), 'utf8'))
  assert.match(node('bin/gut.mjs').out, /fourth/)
  writeFileSync(join(root, '.given', 'now'), now)
  assert.equal(readdirSync(tmpdir()).some((name) => name.startsWith('gut-give-') && existsSync(join(tmpdir(), name, 'test', 'one.test.mjs'))), false, 'no trial folder stays')
})
