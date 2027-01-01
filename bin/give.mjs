// Gives the last commit of this clone out to everybody: node bin/give.mjs [clone]. The clone is the one everybody calls,
// this one if none is named. gut's own tests run first, on a copy of exactly that commit: open edits never go out.
//   --away   they run on the MacBook and none here, as `npm run give` has it
//   --github they ran on GitHub's machines, for the public repository: its last green run counts, for the same code alone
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
const isAway = args.includes('--away')
const isGithub = args.includes('--github')
const home = join(resolve(args.find((one) => !one.startsWith('--')) ?? top), '.given')
/** Tests about tools or settings that are not public. */
const PRIVATE = ['test/pretest-as-the-check.test.mjs']
const KEPT = 7 * 24 * 3600e3

const end = (text) => {
  print(text)
  process.exit(1)
}
/** What keeps the version in, or null. Each call has to end well and to say itself that as many were green as it was given. */
function redAway(trial, tests) {
  for (let n = 0; n < tests.length; n += 20) {
    const lot = tests.slice(n, n + 20)
    const run = spawnSync(process.execPath, [join(trial, 'sepher-tools', 'ci-runner', 'air.mjs'), ...lot], { cwd: trial, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true, maxBuffer: 256 * 1024 * 1024 })
    const isGreen = run.status === 0 && run.stdout.split(/\r?\n/).includes(`MacBook: green, ${lot.length} files`)
    if (!isGreen) return `${run.stdout.split('\n').slice(-80).join('\n')}\nNO  ${run.status === 1 ? "gut's own tests are red on the MacBook" : 'the MacBook gave no whole answer'}`
    print(`${n + lot.length} of ${tests.length} test files are green on the MacBook`)
  }
  return tests.length === 0 ? 'NO  there are no tests' : null
}
/** GitHub's green counts only for these very files of bin and lib, with no test file missing there. Who cannot be read was not green. */
function redGithub(trial, tests) {
  const [gh, ...words] = process.env.LANDING_GH ? JSON.parse(process.env.LANDING_GH) : ['gh']
  const ask = (path) => {
    const run = spawnSync(gh, [...words, 'api', `repos/Sepher-app/PF-gut/${path}`], { encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024 })
    return JSON.parse(run.status === 0 ? run.stdout : 'null')
  }
  const sha = ask('commits/main')?.sha
  const there = sha && ask(`git/trees/${sha}?recursive=1`)
  const last = sha && ask(`actions/workflows/tests.yml/runs?head_sha=${sha}&per_page=1`)?.workflow_runs?.[0]
  if (!there?.tree || there.truncated || !last) return 'NO  GitHub gave no whole answer'
  if (last.head_sha !== sha || last.status !== 'completed' || last.conclusion !== 'success') return `NO  gut's own tests are not green on GitHub: ${last.html_url}`
  const code = (lines) => lines.filter((line) => /^(bin|lib)\//.test(line)).sort().join('\n')
  const blobs = there.tree.filter((one) => one.type === 'blob')
  const here = git(['-C', trial, 'ls-tree', '-r', '-z', 'HEAD']).toString().split('\0').filter(Boolean).map((line) => line.replace(/^\d+ \w+ (\w+)\t(.*)$/s, '$2 $1'))
  if (code(here) !== code(blobs.map((one) => `${one.path} ${one.sha}`))) return 'NO  what is green on GitHub is not this code: bring the public repository up to it first'
  const missing = tests.filter((file) => !blobs.some((one) => one.path === file) && !PRIVATE.includes(file))
  return tests.length === 0 || missing.length > 0 ? `NO  GitHub was not asked ${missing.join(', ') || 'any test'}` : null
}
function redHere(trial, tests) {
  symlinkSync(join(top, 'node_modules'), join(trial, 'node_modules'), 'junction')
  const run = spawnSync(process.execPath, ['--test', '--test-concurrency=3', ...tests], { cwd: trial, encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024 })
  return run.status === 0 ? null : `${run.stdout.split('\n').slice(-80).join('\n')}\nNO  gut's own tests are red`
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
const first = read('now')
let red = null
const trial = mkdtempSync(join(tmpdir(), 'gut-give-'))
try {
  // A clone, as air.mjs sends what git knows of. It shares what git holds, and every byte is as it was committed.
  git(['clone', '-q', '--shared', '--no-checkout', '-c', 'core.autocrlf=false', top, trial])
  git(['-C', trial, 'checkout', '-q', '--detach', version])
  const tests = readdirSync(join(trial, 'test')).filter((name) => name.endsWith('.test.mjs')).sort().map((name) => `test/${name}`)
  red = (isGithub ? redGithub : isAway ? redAway : redHere)(trial, tests)
} finally {
  clearUp(() => {
    unlinkModules(trial)
    rmSync(trial, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })
}
if (red) end(`${red} at ${version}: nothing was given out`)
if (read('now') !== first) end(`NO  ${read('now')} was given out while ${version} was asked: nothing was given out. Look which is the newer, then give that`)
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
print(`everybody runs ${version} now${was ? `, before it was ${was}` : ''}${isAway ? '. Its tests were asked on the MacBook alone: Windows was not asked' : ''}`)
