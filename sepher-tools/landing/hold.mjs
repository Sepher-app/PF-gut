/* global process, console */
// One lock for this PC, for whoever starts a Check or measures something:
//   hold.mjs                       who holds it now
//   hold.mjs check <commit>        holds it until the Check of that commit has ended; 0 green, 1 not green
//   hold.mjs run "<why>" [--mac] -- <command> [words]   holds it while the command runs, and ends as it ends; --mac: the MacBook too
// Every run of gut waits meanwhile, and with --mac every run of air.mjs. A test started by hand with vitest does not ask: start it through gut.
import { spawn, spawnSync } from 'node:child_process'
import { heldBy, heldWords, hold } from '../../lib/hold.mjs'
import { checkOf } from './checks.mjs'

const [command, ...rest] = process.argv.slice(2)
const LOOK = Number(process.env.LANDING_LOOK ?? 60_000)
const MOST_LOOKS = 20
const say = (words) => console.log(`hold: ${words}`)
const pause = () => new Promise((done) => setTimeout(done, LOOK))

async function check(name) {
  const full = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${name}^{commit}`], { encoding: 'utf8', windowsHide: true }).stdout?.trim() || name
  if (!/^[0-9a-f]{40}$/.test(full)) return say(`${name} is no commit here: name all 40 signs`), 2
  const { free } = await hold(`the Check of ${full.slice(0, 9)}`, { say })
  try {
    let told = null
    for (let looks = 1; ; looks += 1) {
      const run = checkOf(full)
      if (!run && !told && looks > MOST_LOOKS) return say(`no Check of ${full.slice(0, 9)} was seen: push it first`), 1
      if (run && told !== run.page) say(`it holds for ${(told = run.page)}`)
      if (run?.status === 'completed') return say(`the Check ended: ${run.conclusion}`), run.conclusion === 'success' ? 0 : 1
      await pause()
    }
  } finally {
    await free()
  }
}

async function run(why, mac, words) {
  const { token, free } = await hold(why, { say, mac })
  try {
    return await new Promise((done) => {
      const child = spawn(words[0], words.slice(1), { stdio: 'inherit', env: { ...process.env, GUT_HELD: token } })
      child.once('error', (error) => (say(error.message), done(1)))
      child.once('exit', (code) => done(code ?? 1))
    })
  } finally {
    await free()
  }
}

if (command === undefined) {
  const held = heldBy()
  say(held ? heldWords(held) : 'nobody holds this PC')
} else if (command === 'check' && rest.length === 1) process.exitCode = await check(rest[0])
else {
  const [why, ...words] = rest
  const mac = words[0] === '--mac'
  if (mac) words.shift()
  if (command === 'run' && words[0] === '--' && words.length > 1) process.exitCode = await run(why, mac, words.slice(1))
  else {
    say('say nothing, check <commit>, or run "<why>" [--mac] -- <command>')
    process.exitCode = 2
  }
}
