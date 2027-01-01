// What a second reader of BUILD-369 found in its mends: each test was red when it was written. See found-369.test.mjs for
// the stand-ins. Each test about a list asks first with the right list, so that it fails only for the list that is gone.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import nodeTest, { after } from 'node:test'
import { pathToFileURL } from 'node:url'
import { unlinkModules } from '../lib/modules.mjs'
import { bin, startedToy } from './toy.mjs'

const isRoot = process.getuid?.() === 0
const test = (name, work) => nodeTest(name, { skip: isRoot && 'not as root' }, work)
// A folder that may not be written to stands for "held": Windows knows no such rights.
const unixTest = (name, work) => nodeTest(name, { skip: (isRoot || process.platform === 'win32') && 'not on Windows, and not as root' }, work)

const NEST = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
for (const name of ['TMPDIR', 'TEMP', 'TMP']) process.env[name] = NEST
process.env.GUT_NO_SWEEP = '1'
process.env.GUT_RUNNER_TEMP = join(NEST, 'no-runner')
delete process.env.GUT_SWEEP
after(() => rmSync(NEST, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

/** Runs gut with a module of this text loaded first; `fs` can be changed in it. Windows tells of a killed program only that it ended 1. */
function gutWith(lead, text, args, more = {}) {
  const module = join(lead.base, `first-${Math.random().toString(36).slice(2)}.mjs`)
  writeFileSync(module, `import fs from 'node:fs'\nimport { syncBuiltinESMExports } from 'node:module'\n${text}\nsyncBuiltinESMExports()\n`)
  const env = { ...process.env, GUT_SLOTS: join(lead.base, 'slots'), GUT_MOST: '0', GUT_OWN: '1', NODE_OPTIONS: `--import=${pathToFileURL(module).href}`, ...more }
  const run = spawnSync(process.execPath, [bin, ...args], { cwd: lead.root, encoding: 'utf8', env })
  return { ok: run.status === 0, signal: run.signal ?? (process.platform === 'win32' && run.status === 1 ? 'SIGKILL' : null), out: run.stdout + run.stderr }
}
const asides = (folder) => readdirSync(folder).filter((name) => name.includes('.gone-'))
const tidy = (folder) => {
  for (const name of existsSync(folder) ? readdirSync(folder) : []) if (existsSync(join(folder, name, '.gut'))) unlinkModules(join(folder, name))
}
const settle = (lead, more) => {
  const file = join(lead.base, 'more.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(join(lead.base, 'gut.json'), 'utf8')), ...more }))
  lead.fine('settings', file)
}
const listOf = (lead) => join(lead.clone.root, '.git', 'gut', 'uses', `${lead.clone.git('rev-parse', 'day')}.json.gz`)

/** Red with the list of its version, and as red when that list is gone. */
function stillAsks(lead, file) {
  const right = lead.gut('try', '--reach', '--again')
  assert.ok(!right.ok && right.out.includes(file), `with the right list it has to be red: ${right.out}`)
  rmSync(listOf(lead))
  const { ok, out } = lead.gut('try', '--reach', '--again')
  assert.match(out, /the list of what each test touches is gone/)
  assert.ok(!ok && out.includes(file), `${file} was not asked any more:\n${out}`)
}

test('with its list gone a version still asks the test that loads a whole folder of code when a file that came into that folder since is changed', (t) => {
  const lead = startedToy(t)
  lead.write('src/kinds/one.ts', "export const word = 'one'\n")
  lead.write('promises/tax/kinds.test.ts', `import { expect, it } from 'vitest'
const all = import.meta.glob('../../src/kinds/*.ts', { eager: true }) as Record<string, { word: string }>
it('every kind has a short word', () => { for (const { word } of Object.values(all)) expect(word.length).toBeLessThan(6) })
`)
  lead.fine('land', 'kinds', '--part', 'tax')
  // Nothing but this file comes: only the list of this landing knows that the test loads it.
  lead.write('src/kinds/two.ts', "export const word = 'two'\n")
  lead.fine('land', 'a second kind', '--part', 'tax')
  lead.change('src/kinds/two.ts', "'two'", "'much too long'")
  stillAsks(lead, 'promises/tax/kinds.test.ts')
})

test('an older list that was written before the night asked a test does not hide what that test needs since its own landing', (t) => {
  const lead = startedToy(t)
  settle(lead, { trains: true, nightOn: 'here' })
  lead.write('promises/tax/word.test.ts', `import { expect, it } from 'vitest'
import * as rate from '../../src/rate'
it('the word is toy', () => { expect((rate as { word?: string }).word ?? 'toy').toBe('toy') })
`)
  lead.fine('land', 'the word', '--part', 'tax')
  lead.fine('night')
  // This landing makes the test of the other part need src/word.ts, and leaves asking it to the night.
  lead.write('src/word.ts', "export const WORD = 'toy'\n")
  lead.write('src/rate.ts', "import { WORD } from './word'\nexport const RATE = 2\nexport const word = WORD\n")
  lead.fine('land', 'a word beside the rate', '--part', 'price')
  lead.write('src/more.ts', 'export const more = 1\n')
  lead.fine('land', 'something else')
  lead.fine('night')
  lead.change('src/word.ts', "'toy'", "'boy'")
  stillAsks(lead, 'promises/tax/word.test.ts')
})

unixTest('a held folder that somebody works in again is not moved away from under them by another command', (t) => {
  const lead = startedToy(t)
  const { root, write } = lead.place('held/one', 'reader', 'price')
  const around = dirname(root)
  t.after(() => tidy(around))
  chmodSync(around, 0o555)
  try {
    assert.match(lead.gut('drop', root).out, /a program holds/)
  } finally {
    chmodSync(around, 0o755)
  }
  write('src/mine.ts', 'export const mine = 1\n')
  // Their program saves the next file, and makes its folder when it is not there, as most do.
  const { out } = gutWith(lead, `
const { renameSync } = fs
fs.renameSync = (from, to) => {
  renameSync(from, to)
  if (String(to).includes('.gone-')) { fs.mkdirSync(from + '/src', { recursive: true }); fs.writeFileSync(from + '/src/next.ts', 'next') }
}
`, ['log'])
  assert.deepEqual({ mine: existsSync(join(root, 'src', 'mine.ts')), asides: asides(around).length }, { mine: true, asides: 0 }, out)
})

test('two commands that bring the same folder back at once do not tell anybody to move it by hand', (t) => {
  const lead = startedToy(t)
  const { root } = lead.place('far/one', 'reader', 'price')
  const far = dirname(root)
  t.after(() => tidy(far))
  gutWith(lead, `
const { renameSync } = fs
fs.renameSync = (from, to) => { renameSync(from, to); if (String(to).includes('.gone-')) process.kill(process.pid, 'SIGKILL') }
`, ['drop', root])
  assert.equal(asides(far).length, 1)
  // The other command is quicker by a moment.
  const { out } = gutWith(lead, `
const { renameSync } = fs
fs.renameSync = (from, to) => { if (String(from).includes('.gone-')) renameSync(from, to); return renameSync(from, to) }
`, ['log'])
  assert.ok(existsSync(join(root, 'src', 'price.ts')))
  assert.doesNotMatch(out, /NOT BACK/)
})
