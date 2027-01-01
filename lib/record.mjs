// Copied into the place's .gut folder. Writes down what each test file touches:
// ran = a function of the file ran; fns = the names of those that ran, by file; loaded = the file was loaded, so its constants count;
// read = opened as data; starts = other programs, whose work nobody here can see.
// A note beside it says which case of the file began last, for one that never ends (lib/cases.mjs).
// hits: which marked functions ran, for each test by name; always: those that ran outside any test.
import cp from 'node:child_process'
import { createHash } from 'node:crypto'
import fs, { appendFileSync, writeFileSync } from 'node:fs'
import { Session } from 'node:inspector'
import { syncBuiltinESMExports } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeEach, expect } from 'vitest'

const out = process.env.GUT_USES
if (out) {
  const root = process.env.GUT_ROOT
  const quiet = new RegExp(process.env.GUT_KNOWN_PROGRAMS || '(?!)')
  const read = new Set()
  const starts = new Set()
  const inside = (path) => {
    const short = relative(root, path).replaceAll('\\', '/')
    return /^(\.\.|\.gut|\.wrangler|[a-zA-Z]:)|(^|\/)node_modules(\/|$)/.test(short) ? null : short
  }
  const noteRead = (path) => {
    try {
      const short = inside(resolve(path instanceof URL ? fileURLToPath(path) : String(path)))
      if (short !== null) read.add(short)
    } catch {
      // not a path, for example a file number
    }
  }
  const noteStart = (program) => {
    if (!quiet.test(String(program))) starts.add(String(program).split(/[\\/ ]/).pop().slice(0, 40))
  }
  const watch = (object, names, see) => {
    for (const name of names) {
      const real = object[name]
      if (typeof real !== 'function') continue
      const seen = function (...args) {
        see(...args)
        return new.target ? Reflect.construct(real, args) : real.apply(this, args)
      }
      object[name] = Object.assign(seen, real)
    }
  }
  const files = ['readFile', 'readdir', 'open', 'stat', 'lstat', 'access', 'cp', 'copyFile']
  watch(fs, [...files, ...files.map((n) => n + 'Sync'), 'existsSync', 'createReadStream'], noteRead)
  watch(fs.promises, files, noteRead)
  const programs = ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']
  watch(cp, programs, noteStart)
  syncBuiltinESMExports()

  const hits = {}
  const always = new Set()
  let now = always
  globalThis.__gutHit = (mark) => void now.add(mark)
  // The name Vitest itself compares with a pattern; versions join the groups in different ways.
  const nameOf = (task) => task.fullTestName ?? (task.suite?.name ? `${nameOf(task.suite)} ${task.name}` : task.name)
  const apart = (task) => task.concurrent || (task.suite ? apart(task.suite) : false)
  // Written at once and by this process: one that spins sends nothing any more.
  const write = writeFileSync
  const test = relative(root, expect.getState().testPath).replaceAll('\\', '/')
  const beside = join(dirname(out), `${createHash('sha1').update(test).digest('hex')}.case`)
  const note = { limit: 0 }
  const tell = (more) => {
    try {
      write(beside, JSON.stringify(Object.assign(note, more)))
    } catch {
      // held by who reads it: no promise is red for that
    }
  }
  tell()
  // Of promises that run side by side the longest limit counts.
  beforeEach(({ task }) => tell({ began: nameOf(task), limit: Math.max(note.limit, task.timeout) }))
  beforeEach(({ task }) => {
    if (apart(task)) return
    now = new Set()
    hits[nameOf(task)] = now
  })
  afterEach(() => void (now = always))

  const session = new Session()
  session.connect()
  session.post('Profiler.enable')
  session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: false })
  afterAll(() => {
    session.post('Profiler.takePreciseCoverage', (_error, taken) => {
      const ran = new Set()
      const loaded = new Set()
      const fns = {}
      for (const { url, functions } of taken.result) {
        const address = url.replace(/\?.*$/, '')
        const path = address.startsWith('file:') ? fileURLToPath(address) : address
        if (!functions[0] || /^(node|evalmachine|wasm):/.test(address)) continue
        // Vite names a text it loads "file.md?raw", with the question mark inside the address.
        const short = inside(path)?.replace(/\?.*$/, '')
        if (!short) continue
        const whole = functions[0].ranges[0]
        if (whole.count > 0) loaded.add(short)
        // The file itself, and the wrapper Vitest puts round it, both end where the file ends.
        const inner = functions.some(
          ({ ranges: [r] }) => r.count > 0 && r.endOffset !== whole.endOffset,
        )
        if (!inner) continue
        ran.add(short)
        const names = functions.filter(({ ranges: [r] }) => r.count > 0).map((f) => f.functionName)
        fns[short] = [...new Set([...(fns[short] ?? []), ...names.filter(Boolean)])]
      }
      const uses = { ran: [...ran], fns, loaded: [...loaded], read: [...read], starts: [...starts] }
      const marked = Object.entries(hits).map(([name, set]) => [name, [...set]])
      if (always.size > 0 || marked.some(([, set]) => set.length > 0))
        Object.assign(uses, { hits: Object.fromEntries(marked), always: [...always] })
      appendFileSync(out, JSON.stringify({ test, ...uses }) + '\n')
    })
    session.disconnect()
  })
}
