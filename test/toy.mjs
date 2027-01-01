// A small project in git, with a package of its own beside it, for gut's own tests.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { unlinkModules } from '../lib/modules.mjs'
import { dropPlace } from '../lib/store.mjs'

// Each test file has a temp folder of its own: what a neighbour makes at the same moment would be told as left behind here.
const ownTemp = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
for (const name of ['TMPDIR', 'TEMP', 'TMP']) process.env[name] = ownTemp
// On Windows a toy would else sweep the real temp folder of Sepher's test runner.
process.env.GUT_RUNNER_TEMP ??= join(ownTemp, 'no-runner')
process.once('exit', () => {
  try {
    rmSync(ownTemp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  } catch {
    // something in it is still held: the sweep takes it later
  }
})

const gutFolder = dirname(dirname(fileURLToPath(import.meta.url)))
export const bin = join(gutFolder, 'bin', 'gut.mjs')

const CONFIG = {
  lanes: 2,
  slots: 2,
  vitest: 'vitest.config.ts',
  hidden: ['test/hidden'],
  beside: 'promises/history.ts',
  code: ['src', 'packages/shared'],
  checks: [{ name: 'no tabs', run: ['tabs.mjs'], files: '\\.ts$' }],
  parts: {
    price: { code: ['src/price.ts', 'src/rate.ts'], promises: 'price', exam: ['test/hidden/price.test.ts'] },
    tax: { code: ['src/tax.ts'], promises: 'tax' },
  },
}
const FILES = {
  '.gitattributes': '* text=auto eol=lf\nlists/*.txt merge=union\n',
  '.gitignore': 'node_modules/\n',
  'package.json': JSON.stringify({ name: 'toy', type: 'module' }),
  'tsconfig.json': JSON.stringify({
    compilerOptions: { strict: true, noEmit: true, module: 'preserve', target: 'es2022', skipLibCheck: true, types: [] },
    include: ['src'],
  }),
  'vitest.config.ts': 'export default { test: { testTimeout: 9000 } }\n',
  'tabs.mjs': `import { readFileSync } from 'node:fs'
if (process.argv.slice(2).some((f) => readFileSync(f, 'utf8').includes('\\t'))) { console.log('a tab'); process.exit(1) }
`,
  'packages/shared/package.json': JSON.stringify({ name: '@toy/shared', type: 'module', main: 'index.ts' }),
  'packages/shared/index.ts': 'export const TAX = 10\n',
  'lists/names.txt': 'one\n',
  'src/rate.ts': 'export const RATE = 2\n',
  'src/price.ts': `import { RATE } from './rate'
const LEAST = 5
export function price(hours: number): number {
  const sum = hours * RATE
  if (sum < LEAST) return LEAST
  return sum
}
`,
  'src/tax.ts': `import { TAX } from '@toy/shared'
export const withTax = (sum: number): number => sum + (sum * TAX) / 100
`,
  'src/name.ts': "export const name = () => 'toy'\n",
  'data/words.txt': 'hello\n',
  'promises/price/price.test.ts': `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('a price is two for each hour and never under five', () => {
  for (let h = 0; h < 50; h++) expect(price(h)).toBe(Math.max(5, h * 2))
})
`,
  'promises/tax/tax.test.ts': `import { expect, it } from 'vitest'
import { withTax } from '../../src/tax'
it('tax is a tenth on top', () => { expect(withTax(100)).toBe(110) })
`,
  'promises/history.ts': `import { price } from '../src/price'
export async function history(seed: number) {
  return [['asked', seed], ['price', price(seed)]]
}
`,
  'test/name.test.ts': `import { expect, it } from 'vitest'
import { name } from '../src/name'
it('has a name', () => { expect(name()).toBe('toy') })
`,
  'test/words.test.ts': `import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
it('says hello', () => { expect(readFileSync('data/words.txt', 'utf8')).toContain('hello') })
`,
  'test/hidden/price.test.ts': `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('a hundred hours are 200', () => { expect(price(100)).toBe(200) })
`,
}

export function makeToy(t) {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'gut-toy-')))
  const root = join(base, 'clone')
  const env = { ...process.env, GUT_SLOTS: join(base, 'slots'), GUT_MOST: '0', GUT_OWN: '1' }
  t.after(() => {
    for (const name of readdirSync(base))
      if (existsSync(join(base, name, '.gut', 'place.json'))) dropPlace(join(base, name))
    // The clone's own links go first: nothing behind them may be deleted.
    unlinkModules(root)
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })
  const at = (folder) => ({
    root: folder,
    base,
    write(file, text) {
      mkdirSync(dirname(join(folder, file)), { recursive: true })
      writeFileSync(join(folder, file), text)
    },
    read: (file) => readFileSync(join(folder, file), 'utf8'),
    change(file, from, to) {
      const text = this.read(file)
      if (!text.includes(from)) throw new Error(`${file} does not hold ${from}`)
      this.write(file, text.replace(from, to))
    },
    gut(...args) {
      const run = spawnSync(process.execPath, [bin, ...args], { cwd: folder, encoding: 'utf8', env })
      return { ok: run.status === 0, out: run.stdout + run.stderr }
    },
    /** The same, but it has to be fine. */
    fine(...args) {
      const run = this.gut(...args)
      if (!run.ok) throw new Error(`gut ${args.join(' ')}:\n${run.out}`)
      return run.out
    },
    later(...args) {
      return this.heard(() => {}, ...args)
    },
    /** The same, and `hear` gets all that was said so far, each time something comes. */
    heard(hear, ...args) {
      return new Promise((done) => {
        const child = spawn(process.execPath, [bin, ...args], { cwd: folder, env })
        let out = ''
        child.stdout.on('data', (d) => hear((out += d)))
        child.stderr.on('data', (d) => (out += d))
        child.on('close', (code) => done({ ok: code === 0, out }))
      })
    },
    git: (...args) => {
      const run = spawnSync('git', args, { cwd: folder, encoding: 'utf8' })
      if (run.status !== 0) throw new Error(run.stderr)
      return run.stdout.trim()
    },
    place(name, role, ...more) {
      this.fine('place', join(base, name), role, ...more)
      return at(join(base, name))
    },
  })
  const clone = at(root)
  for (const [file, text] of Object.entries(FILES)) clone.write(file, text)
  const link = (target, name) => {
    mkdirSync(dirname(join(root, 'node_modules', name)), { recursive: true })
    symlinkSync(target, join(root, 'node_modules', name), 'junction')
  }
  for (const name of ['typescript', 'vitest']) link(realpathSync(join(gutFolder, 'node_modules', name)), name)
  link(join(root, 'packages', 'shared'), '@toy/shared')
  clone.git('init', '-q', '-b', 'main')
  clone.git('config', 'user.name', 'toy')
  clone.git('config', 'user.email', 'toy@example.test')
  clone.git('add', '-A')
  clone.git('commit', '-qm', 'the start')
  writeFileSync(join(base, 'gut.json'), JSON.stringify(CONFIG))
  return Object.assign(clone, {
    begin: () => clone.gut('begin', 'day', join(base, 'lead'), '--with', join(base, 'gut.json')),
    lead: at(join(base, 'lead')),
  })
}

/** The lead's folder on a day branch that started green. */
export function startedToy(t) {
  const clone = makeToy(t)
  const begun = clone.begin()
  if (!begun.ok) throw new Error(begun.out)
  return Object.assign(clone.lead, { clone })
}
