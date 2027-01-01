// One line of JSON for each test file, for who asks air.mjs for it (AIR_EACH=1): read from what Vitest's own reporter says,
// so nothing on the MacBook has to change for it. A file that is green is told as it ends. What is wrong in a red one
// Vitest says only at the end, so that is told then, and not at all when the run broke off before: it has no answer.

// eslint-disable-next-line no-control-regex
const COLOURS = /\u001b\[[0-9;]*m/g
/** " ✓ test/a.test.ts (3 tests | 1 skipped) 12ms": green or left out (↓), or red (❯). */
const ENDED = /^ ([✓↓❯]) (?:.* )?(\S+\.test\.\w+) \((\d+) tests?((?: \| \d+ \w+)*)\)/
/** " FAIL  test/a.test.ts > a group > a test", or " FAIL  test/a.test.ts [ test/a.test.ts ]" for the file itself. */
const FAIL = /^ FAIL {2}(?:\|[^|]*\| )?(\S+\.test\.\w+)(?: > (.*)| {1,2}\[ .* \])?$/
const LINES = 10

/** files: as they were asked for; Vitest names them from a folder further down. tell: gets each line, without its end. */
export function eachFile(files, tell) {
  const reds = new Map()
  const fileOf = (path) => {
    const all = files.filter((file) => file === path || file.endsWith(`/${path}`))
    return all.length === 1 ? all[0] : null
  }
  const say = (file, passed, failed) => tell(JSON.stringify({ file, passed, failed }))
  /** The reds whose words come next: several may have the same. */
  let named = []
  let isNaming = false
  return {
    hear(line) {
      const text = line.replace(COLOURS, '').trimEnd()
      const [, sign, path, tests, others] = ENDED.exec(text) ?? []
      const file = path && fileOf(path)
      if (file) {
        const passed = Number(tests) - [...others.matchAll(/\d+/g)].reduce((sum, [count]) => sum + Number(count), 0)
        if (sign === '❯') reds.set(file, { passed, failed: [] })
        else say(file, passed, [])
        return
      }
      const [isFail, where, name = '(the file itself)'] = FAIL.exec(text) ?? []
      if (isFail) {
        if (!isNaming) named = []
        isNaming = true
        const red = { name, error: '' }
        named.push(red)
        reds.get(fileOf(where))?.failed.push(red)
        return
      }
      isNaming = false
      // Where the place in the code or the next red begins, its words are over.
      if (text === '' || /^ ❯ |^⎯/.test(text) || named[0]?.error.split('\n').length >= LINES) named = []
      for (const red of named) red.error += `${red.error ? '\n' : ''}${text}`
    },
    /** The run came to its end: now every red has said why. */
    end() {
      for (const [file, { passed, failed }] of reds) say(file, passed, failed.length > 0 ? failed : [{ name: '(the file itself)', error: 'red, and it did not say why' }])
    },
  }
}
