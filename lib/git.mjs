// The few git calls gut makes. Git holds every version; nobody who works in a place sees it.
import { spawnSync } from 'node:child_process'

export class GitError extends Error {}

export function git(args, { cwd, env, input, raw = false, allow = [] } = {}) {
  const run = spawnSync('git', args, {
    cwd,
    input,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env },
    encoding: raw ? 'buffer' : 'utf8',
    maxBuffer: 1 << 30,
    windowsHide: true,
  })
  if (run.error) throw run.error
  if (run.status !== 0 && !allow.includes(run.status))
    throw new GitError(`git ${args.find((a) => !a.startsWith('-')) ?? ''}: ${String(run.stderr).trim()}`)
  return raw ? run.stdout : { out: run.stdout, code: run.status }
}

export const gitText = (args, options) => git(args, options).out.trim()
