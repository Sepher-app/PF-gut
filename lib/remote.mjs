// The day branch and the one GitHub has (`remote` in gut.json): looked at before a landing begins, pushed when it is
// through. Only that branch, only forward, never by force and never main. What stands in the way is said, never pushed over.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { git, gitText } from './git.mjs'
import { killTree } from './run.mjs'

/** How long GitHub may take to answer, in milliseconds (a guess); GUT_REMOTE_WAIT sets both. */
const LOOK_MS = Number(process.env.GUT_REMOTE_WAIT ?? 20_000)
const PUSH_MS = Number(process.env.GUT_REMOTE_WAIT ?? 120_000)
/** Nobody is there to type a password, also not into a window. */
const ALONE = { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' }
const MOST_SHOWN = 5

/** One question to GitHub: { ok, out, why }. What gives no answer in time is ended with all it started. */
function ask(store, args, most) {
  const { top } = store.home
  return new Promise((done) => {
    const child = spawn('git', ['--git-dir', store.gitDir, ...args], {
      cwd: existsSync(top) ? top : store.gitDir,
      env: { ...process.env, ...ALONE },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      detached: process.platform !== 'win32',
    })
    let [out, said] = ['', '']
    child.stdout.on('data', (piece) => (out += piece))
    child.stderr.on('data', (piece) => (said += piece))
    const kill = () => child.pid && killTree(child.pid)
    process.once('exit', kill)
    const end = (ok, why) => {
      clearTimeout(late)
      process.removeListener('exit', kill)
      child.stdout.destroy()
      child.stderr.destroy()
      done({ ok, out, why })
    }
    const late = setTimeout(() => {
      kill()
      end(false, `${said.trim()}\nit gave no answer in ${Math.round(most / 1000)} s`.trim())
    }, most)
    child.once('error', (error) => end(false, error.message))
    // Something git started may live on and hold the line open: what it said by then is enough.
    child.once('exit', (code) => setTimeout(() => end(code === 0, said.trim() || `git ended with ${code}`), 1000).unref())
    child.once('close', (code) => end(code === 0, said.trim() || `git ended with ${code}`))
  })
}

/** { isOn, look(joined), push(commit) } of a day branch; without `remote`, or in a clone with no remote, nothing is done or said. */
export function openRemote(store, say) {
  const name = store.config().remote ?? null
  const day = store.home.branch
  const g = (...args) => gitText(['--git-dir', store.gitDir, ...args])
  const remotes = name === null ? [] : g('remote').split('\n').filter(Boolean)
  if (remotes.length === 0) return { isOn: false, look: async () => true, push: async () => {} }
  const isKnown = remotes.includes(name)
  const there = `${name}/${day}`
  const isHere = (sha) => git(['--git-dir', store.gitDir, 'cat-file', '-e', `${sha}^{commit}`], { allow: [1, 128] }).code === 0
  const isIn = (sha, tip) => isHere(sha) && store.isIn(sha, tip)
  const clone = `git -C "${existsSync(store.home.top) ? store.home.top : store.gitDir}"`
  /** Branches no landing is pushed to, also when one of them is the day branch. */
  const mains = new Set(['main', 'master', store.config().main ?? 'main'])
  const isMain = (ref) => ref?.startsWith('refs/heads/') && mains.add(ref.slice('refs/heads/'.length))
  // What GitHub's day branch stood at when any command here last saw it, held by a name of gut's own: of each GitHub.
  const seenAt = isKnown ? `refs/gut/seen/${createHash('sha1').update(g('remote', 'get-url', name)).digest('hex').slice(0, 8)}/${day}` : null
  const refOf = (ref) => git(['--git-dir', store.gitDir, 'rev-parse', '--verify', '--quiet', ref], { allow: [1, 128] }).out.trim() || null
  const seen = () => refOf(seenAt)
  /** Only forward: another landing may have seen more meanwhile. */
  function remember(sha) {
    const was = seen()
    if (isHere(sha) && !(was && isIn(sha, was))) git(['--git-dir', store.gitDir, 'update-ref', seenAt, sha], { allow: [1, 128] })
  }
  const setBackWords = (was, sha) =>
    `somebody ${sha === null ? `took ${there} away` : `set ${there} back or wrote it anew`}, and it lacks what it had: ${listed(sha === null ? [was] : [was, `^${sha}`]).join('; ')}. When all of that may go there again: ${clone} update-ref -d ${seenAt}, and the next landing takes it along. When it was taken back on purpose: take it off ${day} here first, or it goes up again`

  /**
   * Where GitHub's day branch stands: { sha, back }, null when it has none, or { why } when GitHub gave no answer. back: the
   * words when it no longer holds what it had before it was asked. What another landing pushes meanwhile is none of that.
   */
  async function where() {
    const was = seen()
    const at = await asked()
    const isBack = at.why === undefined && was !== null && (at.sha === null || (isHere(at.sha) && !isIn(was, at.sha)))
    if (isBack) at.back = setBackWords(was, at.sha)
    else if (at.sha) remember(at.sha)
    return at
  }
  async function asked() {
    const full = `refs/heads/${day}`
    const said = await ask(store, ['ls-remote', '--symref', '--', name, 'HEAD', full], LOOK_MS)
    if (!said.ok) return { why: said.why }
    const lines = said.out.split('\n').map((line) => line.trim().split('\t'))
    isMain(lines.find(([what, ref]) => ref === 'HEAD' && what.startsWith('ref: '))?.[0].slice(5))
    const sha = lines.find(([, ref]) => ref === full)?.[0] ?? null
    if (sha === null || isIn(sha, store.head())) return { sha }
    // Only this one branch is fetched, to the name it has here for GitHub's: no branch of anybody is moved.
    const own = `refs/remotes/${name}/${day}`
    const quiet = ['-c', 'gc.auto=0', '-c', 'maintenance.auto=false']
    const got = await ask(store, [...quiet, 'fetch', '--quiet', '--no-tags', '--no-prune', '--no-recurse-submodules', '--no-write-fetch-head', '--refmap=', '--', name, `+${full}:${own}`], PUSH_MS)
    // It may have moved on since it was asked. Without its commits it still is something this PC lacks.
    return { sha: got.ok ? g('rev-parse', '--verify', own) : sha }
  }

  function listed(range) {
    const list = gitText(['--git-dir', store.gitDir, 'log', '--format=%h %s', `--max-count=${MOST_SHOWN + 1}`, ...range]).split('\n')
    return list.length > MOST_SHOWN ? [...list.slice(0, MOST_SHOWN), 'and more'] : list
  }
  const lacking = (sha) => {
    if (!isHere(sha)) return [`${store.short(sha)}, which could not be fetched`]
    return listed([sha, `^${store.head()}`])
  }
  const wayOut = (sha, joined) =>
    isIn(store.head(), sha)
      ? `${clone} fetch ${name} ${day}:${day}`
      : `in a lead's folder with no changes of its own: ${joined ? 'gut join --off, then ' : ''}gut join ${there}, then gut land "<why>"`

  return {
    isOn: true,
    /** Before anything is asked: false when GitHub has landings this PC lacks. joined: what this landing brings in itself. */
    async look(joined) {
      if (!isKnown) return true
      const at = await where()
      if (at.why !== undefined) {
        say(`GitHub (${name}) gives no answer, so it is not known whether it has more: ${at.why.split('\n').at(-1)}. The landing goes on`)
        return true
      }
      if (at.back) say(`this landing will not go to GitHub: ${at.back}`)
      if (at.sha === null || isIn(at.sha, store.head()) || (joined && isIn(at.sha, joined.commit))) return true
      say(`NO  GitHub has landings on ${there} that this PC lacks, so nothing was asked and nothing landed:`)
      for (const line of lacking(at.sha)) say(`    ${line}`)
      say(`  bring them here, then land again. What you made stays in your folder:\n    ${wayOut(at.sha, joined)}`)
      process.exitCode = 1
      return false
    },
    /** The last words of a landing, which has landed whatever happens here. */
    async push(commit) {
      if (!isKnown) return say(`landed here only, NOT on GitHub: the settings name the remote "${name}", and this clone has ${remotes.join(', ')}`)
      isMain(git(['--git-dir', store.gitDir, 'symbolic-ref', '--quiet', `refs/remotes/${name}/HEAD`], { allow: [1, 128] }).out.trim().replace(`refs/remotes/${name}/`, 'refs/heads/'))
      const only = ['--no-force', '--no-mirror', '--no-follow-tags', '--recurse-submodules=no']
      const onlyHere = (why) => say(`landed here only, NOT on GitHub: ${why}`)
      for (let before; ; ) {
        // Asked anew each time: another landing of this PC may have been pushed since.
        const at = await where()
        if (at.why !== undefined) return onlyHere(`${there} gives no answer, so nobody knows where it stands and which branch is its main: ${at.why.split('\n').at(-1)}. The next landing takes it along`)
        if (mains.has(day)) return onlyHere(`gut never pushes ${day}`)
        if (at.back) return onlyHere(at.back)
        // It may have arrived though the answer was lost, or have come there with a landing on top of it.
        if (at.sha && isIn(commit, at.sha)) return say(`on GitHub: ${there} has ${store.short(commit)}`)
        if (at.sha && !isIn(at.sha, commit)) return onlyHere(`${there} has landings this PC lacks (${lacking(at.sha).join('; ')}). First ${wayOut(at.sha)}`)
        if (before && before.sha === at.sha) {
          for (const line of before.why) say(`    ${line.trim()}`)
          return onlyHere(`${there} did not take it. The next landing takes it along, or ${clone} push ${name} ${store.short(commit)}:refs/heads/${day}`)
        }
        // Forward only, and GitHub takes it only while its branch still stands where it was just seen.
        const asSeen = `--force-with-lease=refs/heads/${day}:${at.sha ?? ''}`
        const said = await ask(store, ['-c', `remote.${name}.mirror=false`, 'push', ...only, asSeen, '--', name, `${commit}:refs/heads/${day}`], PUSH_MS)
        if (said.ok) {
          remember(commit)
          return say(`pushed to GitHub: ${there} has ${store.short(commit)}`)
        }
        before = { sha: at.sha, why: said.why.split('\n').filter((l) => l.trim() && !l.startsWith('hint:')).slice(-8) }
      }
    },
  }
}
