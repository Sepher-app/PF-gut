// The project's own Vitest settings with gut's recorder on top. Runs inside lib/runner.mjs.
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const { root, at, own, lanes, shuffle, bail, old, cache, code } = JSON.parse(process.env.GUT_RUN)
// Vite comes with Vitest: the project itself need not name it.
const fromVitest = createRequire(createRequire(join(at, 'package.json')).resolve('vitest/package.json'))
const { loadConfigFromFile, mergeConfig } = await import(
  pathToFileURL(join(dirname(fromVitest.resolve('vite/package.json')), 'dist', 'node', 'index.js')).href
)
const slashes = (path) => path.replaceAll('\\', '/')
const plain = (id) => slashes(id).split('?')[0].replace(/^\/@fs\//, '')

/** Files given other text for a moment: planted faults and wrong versions. The files never change. */
const swapped = {
  name: 'gut-swapped',
  enforce: 'pre',
  load(id) {
    return globalThis.__gutSwap?.get(plain(id))
  },
}

/** Old code in place of the new: every import that ends in the project's code goes to the old folder. */
const oldRoot = old && slashes(old)
const top = slashes(resolve(root))
const oldCode = {
  name: 'gut-old-code',
  enforce: 'pre',
  async resolveId(id, importer, options) {
    if (!oldRoot || id.startsWith('\0')) return null
    const from = importer && plain(importer)
    const fromOld = from?.startsWith(oldRoot + '/')
    const bare = !/^[./]|^[a-zA-Z]:/.test(id)
    const asIfNew = fromOld && bare ? top + from.slice(oldRoot.length) : importer
    const found = await this.resolve(id, asIfNew, { ...options, skipSelf: true })
    if (!found || found.external) return found
    const path = plain(found.id)
    if (path.startsWith(oldRoot + '/') || !path.startsWith(top + '/')) return found
    const short = path.slice(top.length + 1)
    if (!code.some((c) => short === c || short.startsWith(c + '/'))) return found
    const there = `${oldRoot}/${short}`
    return existsSync(there) ? there : found
  },
}

const theirs = typeof own === 'object' && own !== null
  ? own
  : own
  ? (await loadConfigFromFile({ command: 'serve', mode: 'test' }, join(at, own), at)).config
  : {}
const config = mergeConfig(theirs, {
  root: at,
  cacheDir: join(at, '.gut', 'vite'),
  plugins: [swapped, oldCode],
  server: { fs: { strict: false }, watch: null },
  test: { setupFiles: [join(at, '.gut', 'record.mjs')] },
})
Object.assign(config.test, {
  include: ['**/*.test.*'],
  maxWorkers: lanes,
  bail,
  watch: false,
  // Vitest's cache on disk does not see a planted fault and would give the last one again: only where nothing is planted.
  fsModuleCache: cache === true,
  ...(cache && { fsModuleCachePath: join(at, '.gut', 'modules') }),
  coverage: { enabled: false },
  // A full computer is slow, not wrong: a promise that hangs is ended by the runner, not by a few seconds.
  testTimeout: Math.max(config.test.testTimeout ?? 0, 180_000),
  hookTimeout: Math.max(config.test.hookTimeout ?? 0, 180_000),
  sequence: { ...config.test.sequence, ...(shuffle && { shuffle: { files: false, tests: true }, seed: shuffle }) },
})
delete config.test.root
export default config
