/* global process */
// What GitHub says about the whole Checks of Sepher, which run on this computer and on the MacBook.
import { spawnSync } from 'node:child_process'

export const REPO_NAME = 'example/project'

/** LANDING_GH, a JSON list, stands in for gh when these scripts are tried. */
export function gh(words, { timeout = 20_000 } = {}) {
  const [program, ...first] = process.env.LANDING_GH ? JSON.parse(process.env.LANDING_GH) : ['gh']
  const run = spawnSync(program, [...first, ...words], { encoding: 'utf8', windowsHide: true, timeout, maxBuffer: 64 * 1024 * 1024 })
  return run.status === 0 ? run.stdout : null
}

const asJson = (text) => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
export const api = (path) => asJson(gh(['api', `repos/${REPO_NAME}/actions/${path}`]))

/** The branch whose Check runs now, or null. A GitHub that does not answer holds nobody up. */
export function runningCheck(ask = api) {
  const runs = ask('workflows/check.yml/runs?status=in_progress&per_page=5')?.workflow_runs ?? []
  return runs[0]?.head_branch ?? null
}

/** The Check of one commit: { id, status, conclusion, page }, or null while there is none. */
export function checkOf(commit, ask = api) {
  const run = (ask(`workflows/check.yml/runs?head_sha=${commit}&per_page=5`)?.workflow_runs ?? [])[0]
  return run ? { id: run.id, status: run.status, conclusion: run.conclusion, page: run.html_url } : null
}
