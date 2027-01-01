/* global process, console */
// Runs a few test files, or the promises of one whole part, on the MacBook Air (Ubuntu) instead of this PC. From inside any clone:
//   node sepher-tools/ci-runner/air.mjs packages/engine/test/scrub.test.ts [more files]
//   node sepher-tools/ci-runner/air.mjs --part memory
//   node sepher-tools/ci-runner/air.mjs --free
// While the MacBook is held too (lib/hold.mjs, --mac) or a whole Check runs it waits by itself; --no-wait in front ends 75 instead.
// One of gut's places (a folder with .gut/git) counts as a clone too.
// From a clone of gut itself it runs gut's own tests: air.mjs test/slots.test.mjs, or --all for every one in test/.
// It sends the clone as it is now, uncommitted and new files too, without what git ignores.
// While ~/.sepher-air-lent stands the MacBook is lent to other work and is not called: 75.
// AIR_EACH=1, for gut: it also says one line of JSON for each test file (air-each.mjs), and when its input ends it
// gives the MacBook back and ends 75. Such a call counts as the night's, which goes after all others, unless AIR_NIGHT=0.
// Nothing in the clone changes. Ends 0 green, 1 red, 64 refused, 75 no answer: use the PC then.
// The limits are in air-serve.sh, on the MacBook. One whole part may run there; all parts
// together, planted faults and Check never do.
import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { heldByOther, heldWords, slotsFolder } from '../../lib/hold.mjs'
import { runningCheck } from '../landing/checks.mjs'
import { eachFile } from './air-each.mjs'

const NO_ANSWER = 75
const REFUSED = 64
// The address in the house network stays out of the repository.
const where = join(homedir(), '.sepher-air-address')
const address = process.env.AIR_ADDRESS ?? (existsSync(where) ? readFileSync(where, 'utf8').trim() : '')
const key = join(homedir(), '.ssh', 'sepher-air')
// AIR_SSH, a JSON list, stands in for ssh when this script is tried.
const [program, ...first] = process.env.AIR_SSH
  ? JSON.parse(process.env.AIR_SSH)
  : ['ssh', '-i', key, '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=3',
      '-o', 'StrictHostKeyChecking=yes', '-o', 'ServerAliveInterval=10', '-o', 'ServerAliveCountMax=3',
      `sepher-test@${address}`]

const end = (code, words) => {
  console.error(words)
  process.exit(code)
}

// While this file stands the MacBook does something else, and its words say what. Whoever lent it takes the file away.
const lent = join(homedir(), '.sepher-air-lent')
if (!process.env.AIR_SSH && existsSync(lent)) end(NO_ANSWER, `air: the MacBook is lent (${readFileSync(lent, 'utf8').trim()}); use the PC`)

function git(args, env = {}) {
  const r = spawnSync('git', args, { encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) end(REFUSED, `air: git ${args[0]} failed: ${r.stderr}`)
  return r.stdout.trim()
}

const asked = process.argv.slice(2)
const mayWait = asked[0] !== '--no-wait'
if (!mayWait) asked.shift()
if (asked.length === 0) end(REFUSED, 'air: name the test files, --part <name>, or --free')
if (!process.env.AIR_SSH && !address) end(NO_ANSWER, 'air: no address for the MacBook in ~/.sepher-air-address; use the PC')
if (!process.env.AIR_SSH && !existsSync(key))
  end(NO_ANSWER, 'air: this PC has no key for the MacBook yet (air-open.ps1); use the PC')

const PATIENCE = Number(process.env.AIR_PATIENCE ?? 3 * 3600_000)
const LOOK = Number(process.env.AIR_LOOK ?? 60_000)
/** A Check sends the MacBook a share of its files, and some measurements want it quiet: nobody else begins. */
async function untilFree() {
  const began = Date.now()
  for (let told = null; ; ) {
    const other = heldByOther()
    const held = other?.here ? null : other
    // Whoever holds the computer for its own Check is let through by its token, and asks GitHub nothing.
    const check = held || process.env.GUT_HELD ? null : runningCheck()
    const why = held ? heldWords(held) : check && `a whole Check of ${check} is running, and the MacBook takes a share of it`
    if (!why) return
    if (!mayWait) end(NO_ANSWER, `air: ${why}`)
    if (Date.now() - began > PATIENCE) end(NO_ANSWER, `air: it waited three hours, and still ${why}`)
    if (told !== why) console.error(`air: waiting: ${why}`)
    told = why
    await new Promise((done) => setTimeout(done, LOOK))
  }
}

const started = []
/** With AIR_EACH whole lines only, or one of ours would stand inside one of theirs. */
let each = null
const decoder = new TextDecoder()
let half = ''
const pass = (piece) => {
  if (!each) return process.stdout.write(piece)
  const lines = (half + decoder.decode(piece, { stream: true })).split('\n')
  half = lines.pop()
  for (const line of lines) {
    process.stdout.write(`${line}\n`)
    each.hear(line)
  }
}
if (process.env.AIR_EACH) {
  const calledBack = () => {
    for (const one of started) one.kill()
    end(NO_ANSWER, 'air: called back')
  }
  process.stdin.once('end', calledBack).once('error', calledBack).resume()
}

/** What ssh says when it gets no answer, and what that means. */
const REASONS = [
  [/connect to host .*(?:timed out|No route to host|Host is down|unreachable)/, 'the MacBook is off or asleep'],
  [/connect to host .*refused/, 'the MacBook is on and takes no ssh, as in macOS'],
  [/Host key verification failed/, 'another system answers there, as its key is not the one of the MacBook\'s Ubuntu'],
  [/Permission denied/, "the MacBook does not know this PC's key"],
]
/** In one line, which a landing takes into its words on GitHub: with ssh's own last words, and never with an address. */
function whyNoSsh(text) {
  const [, words] = REASONS.find(([sign]) => sign.test(text)) ?? [null, 'the line to the MacBook broke']
  const own = text.split('\n').map((line) => /(?:Connection|Host key|Permission|Timeout).*/.exec(line)?.[0]).findLast(Boolean)
  if (!own) return words
  const bare = (address ? own.replaceAll(address, 'it') : own).replace(/\d+(?:\.\d+){3}|(?:[\da-f]*:){2,}[\w%]*/gi, 'it')
  return `${words} (${bare.trim()})`
}

let said = ''
let complaint = ''
const far = (words, stdin) => {
  const run = spawn(program, [...first, words], { stdio: [stdin, 'pipe', 'pipe'], windowsHide: true })
  started.push(run)
  run.stderr.on('data', (piece) => {
    process.stderr.write(piece)
    complaint = (complaint + piece).slice(-2000)
  })
  run.stdout.on('data', (piece) => {
    pass(piece)
    said = (said + piece).slice(-2000)
  })
  return run
}
const finish = (code) => {
  // 255 is ssh's own end.
  if (code === 255 || code === null) end(NO_ANSWER, `air: ${whyNoSsh(complaint)}; use the PC`)
  // A red says so in words; a 1 without them is a crash, never a red.
  if (code === 1 && !said.includes('MacBook: RED'))
    end(NO_ANSWER, 'air: the run broke off before the tests, so it says nothing; use the PC')
  // Anything but its four endings is a crash on the way: neither green nor red.
  if (![0, 1, REFUSED, NO_ANSWER].includes(code))
    end(NO_ANSWER, `air: the run broke off (${code}), so it says nothing; run it again or use the PC`)
  if (half) process.stdout.write(`${half}\n`)
  if (code === 1) each?.end()
  process.exit(code)
}

if (asked[0] === '--free') far('free', 'ignore').on('close', finish)
else {
  let at = process.cwd()
  while (!existsSync(join(at, '.git')) && !existsSync(join(at, '.gut', 'git')) && dirname(at) !== at) at = dirname(at)
  // The .git of a helper's folder only says that git is not for them.
  if (!process.env.GIT_DIR && existsSync(join(at, '.gut', 'git')))
    Object.assign(process.env, { GIT_DIR: join(at, '.gut', 'git'), GIT_WORK_TREE: at })
  const root = git(['rev-parse', '--show-toplevel'])
  const about = join(root, 'package.json')
  const isGut = existsSync(about) && JSON.parse(readFileSync(about, 'utf8')).name === 'gut'
  if (asked[0] === '--all' && (!isGut || asked.length !== 1)) end(REFUSED, 'air: --all is for the tests of gut alone')
  const allOfGut = () => readdirSync(join(root, 'test')).filter((n) => n.endsWith('.test.mjs')).map((n) => `test/${n}`)
  const promisesOf = (part) => {
    const folder = `packages/engine/test/promises/${part}`
    if (!/^[a-z-]+$/.test(part ?? '') || !existsSync(join(root, folder))) end(REFUSED, `air: no such part: ${part}`)
    return readdirSync(join(root, folder)).filter((n) => n.endsWith('.test.ts')).map((n) => `${folder}/${n}`)
  }
  if (asked[0] === '--part' && asked.length !== 2) end(REFUSED, 'air: --part takes one part')
  const wanted = asked[0] === '--part' ? promisesOf(asked[1]) : asked[0] === '--all' ? allOfGut() : asked
  const files = wanted.map((f) => {
    const path = [resolve(f), join(root, f), join(root, 'packages/engine', f)].find((p) => existsSync(p))
    if (!path) end(REFUSED, `air: no such file: ${f}`)
    return relative(root, path).replaceAll('\\', '/')
  })
  if (process.env.AIR_EACH) each = eachFile(files, (line) => process.stdout.write(`${line}\n`))
  await untilFree()
  // Who takes the lock of the computer waits for this run, as for every other.
  mkdirSync(slotsFolder(), { recursive: true })
  const mark = join(slotsFolder(), `away-${process.pid}`)
  // A call of the night says so: another project's night goes on beside it.
  writeFileSync(mark, `${process.pid}\n${process.env.AIR_EACH && process.env.AIR_NIGHT !== '0' ? 'night\n' : ''}`)
  process.on('exit', () => rmSync(mark, { force: true }))
  // A second index and a second store of objects, so the clone's own stay as they are.
  const temp = mkdtempSync(join(tmpdir(), 'sepher-air-'))
  process.on('exit', () => rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }))
  const index = join(temp, 'index')
  const own = resolve(git(['rev-parse', '--git-path', 'index']))
  if (existsSync(own)) copyFileSync(own, index)
  const objects = resolve(git(['rev-parse', '--git-path', 'objects']))
  mkdirSync(join(temp, 'objects'))
  const env = {
    GIT_INDEX_FILE: index,
    GIT_OBJECT_DIRECTORY: join(temp, 'objects'),
    GIT_ALTERNATE_OBJECT_DIRECTORIES: objects,
  }
  git(['-C', root, 'add', '-A'], env)
  const tree = git(['-C', root, 'write-tree'], env)
  const run = far(`${isGut ? 'gut' : 'test'} ${files.join(' ')}`, 'pipe')
  const pack = spawn('git', ['-C', root, '-c', 'core.autocrlf=false', 'archive', '--format=tar.gz', '-1', tree], {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  })
  started.push(pack)
  // A refusal closes the line before all is sent; its own words say why.
  run.stdin.on('error', () => pack.kill())
  pack.stdout.pipe(run.stdin)
  run.on('close', finish)
}
