// The same made-up histories through the old code and the new, and the first step where they differ.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { openRunner } from './run.mjs'
import { withSlot } from './slots.mjs'

const LIVES = (file) => `import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
import { history } from ${JSON.stringify(file)}
const sha = (t) => createHash('sha256').update(t).digest('hex')
const { seeds, out, full } = JSON.parse(process.env.GUT_BESIDE)
it('lives through every history', async () => {
  const lives = []
  for (const seed of seeds) {
    const steps = []
    let broke = false
    try {
      for (const step of await history(seed)) steps.push(JSON.stringify(step) ?? 'null')
    } catch (error) {
      broke = true
      steps.push(JSON.stringify(['broke', String(error?.message ?? error)]))
    }
    lives.push({ seed, broke, steps: full ? steps : steps.map(sha) })
  }
  writeFileSync(out, JSON.stringify(lives))
}, 1_200_000)
`

const slashes = (path) => path.replaceAll('\\', '/')

async function live(project, side, seeds, old, full) {
  const own = join(project.at, '.gut')
  mkdirSync(own, { recursive: true })
  const test = join(own, 'beside.test.ts')
  writeFileSync(test, LIVES(slashes(join(project.root, project.config.beside))))
  const out = join(own, `beside-${side}-${seeds[0]}-${full ? 'full' : 'short'}.json`)
  const runner = await openRunner(project, 'promises', { lanes: 1, old, freeze: true, env: { GUT_BESIDE: JSON.stringify({ seeds, out, full }), GUT_CODE: old ?? project.root } })
  try {
    const got = await runner.job({ files: [slashes(relative(project.root, test))] })
    if (got.failed.length > 0) throw new Error(`the ${side} code did not get through:\n${got.failed[0].error.slice(0, 1500)}`)
    return JSON.parse(readFileSync(out, 'utf8'))
  } finally {
    await runner.close()
  }
}

/** Where two values differ, in a few short lines. */
function apart(x, y, at = '') {
  if (JSON.stringify(x) === JSON.stringify(y)) return []
  if (x && y && typeof x === 'object' && typeof y === 'object')
    return [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap((k) => apart(x[k], y[k], `${at}.${k}`))
  if (typeof x === 'string' && typeof y === 'string') {
    let i = 0
    while (x[i] === y[i]) i++
    const near = (t) => JSON.stringify(t.slice(Math.max(0, i - 60), i + 120))
    return [`${at || '.'}\n      old ${near(x)}\n      new ${near(y)}`]
  }
  const short = (v) => (JSON.stringify(v) ?? 'nothing').slice(0, 240)
  return [`${at || '.'}\n      old ${short(x)}\n      new ${short(y)}`]
}

export async function runBeside(project, oldFolder, { count, first, show = 3, say }) {
  const seeds = Array.from({ length: count }, (_, i) => first + i)
  const both = (seeds, full) =>
    withSlot(project.config.slots, () => Promise.all([live(project, 'old', seeds, oldFolder, full), live(project, 'new', seeds, null, full)]), { say })
  const [old, now] = await both(seeds, false)
  const wrong = old.flatMap((o, i) => {
    const n = now[i].steps
    const at = o.steps.findIndex((s, j) => s !== n[j])
    return at < 0 && o.steps.length === n.length ? [] : [{ seed: o.seed, at: at < 0 ? o.steps.length : at }]
  })
  const steps = old.reduce((sum, o) => sum + o.steps.length, 0)
  const lines = []
  if (wrong.length > 0) {
    const [fullOld, fullNew] = await both(wrong.slice(0, show).map((w) => w.seed), true)
    wrong.slice(0, show).forEach(({ seed, at }, i) => {
      const [a, b] = [fullOld, fullNew].map((s) => (s[i].steps[at] === undefined ? null : JSON.parse(s[i].steps[at])))
      const name = Array.isArray(a ?? b) ? (a ?? b)[0] : ''
      lines.push(`  history ${seed}, step ${at + 1}: ${typeof name === 'string' ? name : ''}`, ...apart(a, b).slice(0, 3).map((l) => `    ${l}`))
    })
  }
  // A history that broke on both sides, or had no step, shows nothing alike.
  const lived = old.filter((o, i) => o.steps.length > 0 && !(o.broke && now[i].broke)).length
  return { wrong, steps, lines, lived }
}
