// Gives the last commit of this clone out to everybody: node bin/give.mjs [clone]. The clone is the one everybody calls,
// this one if none is named. gut's own tests run first, on a copy of exactly that commit: open edits never go out.
//   --back   the version before is everybody's again
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { unlinkModules } from '../lib/modules.mjs'
import { print } from '../lib/says.mjs'
import { clearUp } from '../lib/take.mjs'

const top = dirname(dirname(fileURLToPath(import.meta.url)))
const args = process.argv.slice(2)
const isBack = args.includes('--back')
const home = join(resolve(args.find((one) => !one.startsWith('--')) ?? top), '.given')
const KEPT = 7 * 24 * 3600e3

const end = (text) => {
  print(text)
  process.exit(1)
}
const git = (words, more = {}) => {
  const run = spawnSync('git', ['-C', top, ...words], { windowsHide: true, maxBuffer: 256 * 1024 * 1024, ...more })
  if (run.status !== 0) end(`NO  git ${words[0]}: ${run.stderr}`)
  return run.stdout
}
const read = (name) => (existsSync(join(home, name)) ? readFileSync(join(home, name), 'utf8').trim() : '')
/** In one step: whoever starts gut at this moment reads the old name or the new one, never half of it. */
const point = (name, version) => {
  writeFileSync(join(home, `${name}.new`), `${version}\n`)
  // Windows refuses for a moment while somebody reads it.
  for (let n = 0; ; n++)
    try {
      return renameSync(join(home, `${name}.new`), join(home, name))
    } catch (error) {
      if (n > 100 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
    }
}
/** A version's week begins when it is replaced, not when it came: until then runs begin on it. */
const touch = (version) => existsSync(join(home, version)) && utimesSync(join(home, version), new Date(), new Date())
const isWhole = (version) => version && existsSync(join(home, version, 'lib', 'commands.mjs'))

function unpack(version, folder, paths) {
  mkdirSync(folder, { recursive: true })
  for (const file of git(['ls-tree', '-r', '--name-only', '-z', version, '--', ...paths]).toString().split('\0').filter(Boolean)) {
    mkdirSync(dirname(join(folder, file)), { recursive: true })
    writeFileSync(join(folder, file), git(['show', `${version}:${file}`]))
  }
}

if (isBack) {
  const before = read('before')
  if (!isWhole(before)) end('NO  there is no version before this one')
  const now = read('now')
  point('now', before)
  point('before', now)
  touch(now)
  print(`everybody runs ${before} again`)
  process.exit(0)
}

const version = git(['rev-parse', '--short=10', 'HEAD']).toString().trim()
if (read('now') === version) {
  print(`everybody runs ${version} already`)
  process.exit(0)
}
let red = null
const trial = mkdtempSync(join(tmpdir(), 'gut-give-'))
try {
  unpack(version, trial, ['bin', 'lib', 'test', 'briefs', 'package.json'])
  symlinkSync(join(top, 'node_modules'), join(trial, 'node_modules'), 'junction')
  const tests = readdirSync(join(trial, 'test')).filter((name) => name.endsWith('.test.mjs')).map((name) => join('test', name))
  const run = spawnSync(process.execPath, ['--test', '--test-concurrency=3', ...tests], { cwd: trial, encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024 })
  if (run.status !== 0) red = `${run.stdout.split('\n').slice(-80).join('\n')}\nNO  gut's own tests are red at ${version}: nothing was given out`
} finally {
  clearUp(() => {
    unlinkModules(trial)
    rmSync(trial, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })
}
if (red) end(red)
mkdirSync(home, { recursive: true })
writeFileSync(join(home, '.gitignore'), '*\n')
if (!isWhole(version)) {
  const half = join(home, `${version}.new`)
  rmSync(half, { recursive: true, force: true })
  unpack(version, half, ['bin', 'lib', 'package.json'])
  rmSync(join(home, version), { recursive: true, force: true })
  renameSync(half, join(home, version))
}
touch(version)
const was = read('now')
if (was) point('before', was)
point('now', version)
if (was) touch(was)
// A run that began on an older version may still load a file of it, so it stays a week.
for (const entry of readdirSync(home, { withFileTypes: true }))
  if (entry.isDirectory() && ![version, was].includes(entry.name) && Date.now() - statSync(join(home, entry.name)).mtimeMs > KEPT)
    clearUp(() => rmSync(join(home, entry.name), { recursive: true, force: true }))
print(`everybody runs ${version} now${was ? `, before it was ${was}` : ''}`)
