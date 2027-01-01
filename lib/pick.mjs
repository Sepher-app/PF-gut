// Which tests can a change reach? In doubt: more tests, never fewer.
import { dirname, extname } from 'node:path'

// Words for people, and gut's own notes.
const HARMLESS_TO_TESTS = /\.md$/

/**
 * The file without what only its own functions can notice: their insides, their own plain
 * constants, types and comments. Equal before and after: only tests that ran a function of
 * the file can notice the change.
 */
export function outside(ts, text, name = 'x.ts', whole = () => true) {
  const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true)
  const kinds = ts.SyntaxKind
  const own = ownConstants(ts, file)
  const words = []
  const isFunctionBody = (n) => n.parent && ts.isFunctionLike(n.parent) && n.parent.body === n
  const isOwnConstant = (n) =>
    ts.isVariableDeclaration(n) &&
    n.parent.parent.parent === file &&
    own.has(n.name.getText(file))
  const walk = (n) => {
    if (ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n) || ts.isTypeNode(n)) return
    if (ts.isImportDeclaration(n) && n.importClause?.isTypeOnly) return
    if (isOwnConstant(n)) return void words.push(n.name.text, '…')
    if (isFunctionBody(n) && whole(n.parent)) return void words.push('{…}')
    if (n.getChildCount(file) === 0) {
      if (n.kind !== kinds.EndOfFileToken) words.push(n.getText(file))
      return
    }
    n.getChildren(file).forEach(walk)
  }
  walk(file)
  return words.join(' ')
}

/** The name V8 will know a function by, when that is certain. */
function sureName(ts, f) {
  if (ts.isFunctionDeclaration(f) || ts.isMethodDeclaration(f))
    return f.name && ts.isIdentifier(f.name) ? f.name.text : null
  const p = f.parent
  const given = (ts.isArrowFunction(f) || ts.isFunctionExpression(f)) && !f.name
  return given && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name) ? p.name.text : null
}

/**
 * The names of the only functions a change is inside of, or null when that cannot be said for sure.
 * Both texts are the same outside every function already.
 */
function changedFunctions(ts, before, after) {
  const sure = (f) => sureName(ts, f) !== null
  if (outside(ts, before, 'x.ts', sure) !== outside(ts, after, 'x.ts', sure)) return null
  const bodies = (text) => {
    const file = ts.createSourceFile('x.ts', text, ts.ScriptTarget.Latest, true)
    const own = new Map()
    const constants = ownConstants(ts, file)
    for (const s of file.statements)
      if (ts.isVariableStatement(s))
        for (const d of s.declarationList.declarations)
          if (constants.has(d.name.getText(file))) own.set(d.name.text, d.getText(file))
    const found = new Map()
    // Constants a function without a sure name uses.
    const unsure = new Set()
    const walk = (n) => {
      if (ts.isIdentifier(n) && own.has(n.text) && n.parent.name !== n) unsure.add(own.get(n.text))
      const name = ts.isFunctionLike(n) && n.body ? sureName(ts, n) : null
      if (name !== null) {
        const used = new Set()
        const see = (x) => {
          if (ts.isIdentifier(x) && own.has(x.text)) used.add(own.get(x.text))
          ts.forEachChild(x, see)
        }
        see(n.body)
        found.set(name, [found.get(name), n.body.getText(file), ...used].join('\n'))
        return
      }
      ts.forEachChild(n, walk)
    }
    walk(file)
    return { found, unsure: [...unsure].join('\n') }
  }
  const [a, b] = [bodies(before), bodies(after)]
  if (a.unsure !== b.unsure) return null
  const names = new Set([...a.found.keys(), ...b.found.keys()])
  return [...names].filter((name) => a.found.get(name) !== b.found.get(name))
}

/** Constants only the insides of the file's own functions use: not exported, a plain value. */
function ownConstants(ts, file) {
  const own = new Set()
  const usedOutside = new Set()
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement) || statement.modifiers?.length) continue
    if (!(statement.declarationList.flags & ts.NodeFlags.Const)) continue
    for (const { name, initializer } of statement.declarationList.declarations)
      if (ts.isIdentifier(name) && initializer && isPlain(ts, initializer)) own.add(name.text)
  }
  const walk = (n) => {
    if (n.parent && ts.isFunctionLike(n.parent) && n.parent.body === n) return
    const names = ts.isVariableDeclaration(n.parent ?? n) && n.parent?.name === n
    if (ts.isIdentifier(n) && !names) usedOutside.add(n.text)
    ts.forEachChild(n, walk)
  }
  walk(file)
  return new Set([...own].filter((name) => !usedOutside.has(name)))
}

function isPlain(ts, n) {
  const k = ts.SyntaxKind
  const sums = [k.PlusToken, k.MinusToken, k.AsteriskToken, k.SlashToken]
  const plain = (x) => isPlain(ts, x)
  if (ts.isLiteralExpression(n)) return true
  if ([k.TrueKeyword, k.FalseKeyword, k.NullKeyword].includes(n.kind)) return true
  if (ts.isPrefixUnaryExpression(n)) return plain(n.operand)
  if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n))
    return plain(n.expression)
  if (ts.isBinaryExpression(n))
    return sums.includes(n.operatorToken.kind) && plain(n.left) && plain(n.right)
  if (ts.isArrayLiteralExpression(n)) return n.elements.every(plain)
  if (ts.isObjectLiteralExpression(n))
    return n.properties.every(
      (p) =>
        ts.isPropertyAssignment(p) && !ts.isComputedPropertyName(p.name) && plain(p.initializer),
    )
  return false
}

/**
 * changed: [{ file, before, after }], null where the file was not there.
 * uses: { test: { ran, loaded, read, starts } } from the recorder.
 */
export function pick(project, changed, uses) {
  const ts = project.typescript()
  const tests = Object.keys(uses)
  const homes = Object.keys(project.config?.parts ?? {}).map((name) => [name, project.part(name).promises])
  const homeOf = (file) => homes.find(([, folders]) => folders.some((folder) => file.startsWith(folder + '/')))?.[0]
  const go = new Map()
  const blind = []
  const add = (test, why) => {
    if (!go.has(test)) go.set(test, why)
  }
  for (const { file, before, after } of changed) {
    if (project.isTest(file)) {
      if (after !== null) add(file, 'changed itself')
      for (const test of tests) if (uses[test].read.includes(file)) add(test, `reads ${file}`)
      continue
    }
    const isCode = /\.(ts|tsx|mts|mjs|js)$/.test(file)
    const cameOrWent = before === null || after === null
    const inner =
      isCode && !cameOrWent && outside(ts, before, file) === outside(ts, after, file)
    const names = inner ? changedFunctions(ts, before, after) : null
    // A name no test ever ran: maybe V8 calls it something else, so the whole file counts.
    const sure = names?.every((name) => tests.some((t) => uses[t].fns?.[file]?.includes(name)))
    let known = false
    const home = homeOf(file)
    const reach = (test, why, needed = true) => {
      known = true
      if (needed) add(test, why)
    }
    for (const test of tests) {
      const { ran, fns, read, starts } = uses[test]
      const loaded = uses[test].loaded.map((f) => f.replace(/\?.*$/, '')) // records from before 25 Dec keep "?raw"
      if (ran.includes(file))
        reach(test, `runs ${file}`, !sure || names.some((name) => fns[file].includes(name)))
      if (loaded.includes(file)) reach(test, `loads ${file}`, !inner)
      if (read.includes(file)) reach(test, `reads ${file}`)
      // Whoever looks through a folder further up does not mean what comes and goes beside another part's promises.
      const others = home && homeOf(test) && home !== homeOf(test)
      if (cameOrWent && !others && read.some((r) => r === dirname(file) || (r && file.startsWith(r + '/'))))
        reach(test, `looks into ${dirname(file)}`)
      // Texts are loaded by the folder (import.meta.glob): a new one reaches whoever loaded those beside it.
      if (cameOrWent && !isCode && loaded.some((f) => dirname(f) === dirname(file) && extname(f) === extname(file)))
        reach(test, `loads the texts of ${dirname(file)}`)
      // What a test starts may load anything of the product, but not what stands beside the promises of another part.
      if (starts.length > 0 && !HARMLESS_TO_TESTS.test(file) && (!home || home === homeOf(test))) add(test, `starts ${starts[0]}`)
    }
    if (project.isCode(file))
      for (const test of project.list.filter((f) => project.isTest(f) && project.isWhole(f)))
        reach(test, 'runs the whole product')
    if (known || HARMLESS_TO_TESTS.test(file) || project.isHarmless?.(file)) continue
    // A new file reaches others only through a file that changed too.
    if (before === null && isCode) continue
    if (project.isCode(file)) blind.push(file)
    else for (const test of tests) add(test, `nobody knows who needs ${file}`)
  }
  // A test nobody has recorded yet always runs.
  for (const test of project.list.filter(project.isTest))
    if (!uses[test]) add(test, 'not recorded yet')
  return { go, blind }
}
