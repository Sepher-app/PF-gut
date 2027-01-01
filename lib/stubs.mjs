// Today's files with their names and types and nothing inside, for a builder who must not see how it was done.
import { posix } from 'node:path'

const LEFT = "{\n  throw new Error('not built')\n}"

/** Names that code outside these files uses: { file: Set(names) }; '*' when somebody takes them all. */
export function namesUsedOutside(ts, files, read, all) {
  const inside = new Set(files)
  const used = Object.fromEntries(files.map((f) => [f, new Set()]))
  const known = new Set(all)
  const target = (from, to) => {
    if (!to.startsWith('.')) return files.find((f) => f.replace(/\.tsx?$/, '').endsWith('/' + to.split('/').slice(2).join('/'))) ?? null
    const path = posix.join(posix.dirname(from), to).replace(/\.(js|ts|tsx)$/, '')
    return [path + '.ts', path + '.tsx', path + '/index.ts'].find((p) => known.has(p)) ?? null
  }
  for (const from of all) {
    if (inside.has(from) || !/\.(ts|tsx|mts|mjs)$/.test(from)) continue
    const text = read(from)
    if (!/import|export|require/.test(text)) continue
    const file = ts.createSourceFile(from, text, ts.ScriptTarget.Latest, false)
    const see = (n) => {
      const spec = (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier
      const later = ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0]
      const word = spec || (later && ts.isStringLiteral(later) ? later : null)
      const to = word ? target(from, word.text) : null
      if (to && inside.has(to)) {
        const list = ts.isImportDeclaration(n) ? n.importClause?.namedBindings : n.exportClause
        if (ts.isImportDeclaration(n) && n.importClause?.name) used[to].add('default')
        if (list && (ts.isNamedImports(list) || ts.isNamedExports(list)))
          for (const e of list.elements) used[to].add((e.propertyName ?? e.name).text)
        else if (!(ts.isImportDeclaration(n) && n.importClause && !list)) used[to].add('*')
      }
      ts.forEachChild(n, see)
    }
    see(file)
  }
  return used
}

const isPlain = (ts, n) => {
  const plain = (x) => isPlain(ts, x)
  if (!n || ts.isLiteralExpression(n) || ts.isIdentifier(n)) return true
  if ([ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(n.kind)) return true
  if (ts.isPrefixUnaryExpression(n)) return plain(n.operand)
  if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n)) return plain(n.expression)
  if (ts.isBinaryExpression(n)) return plain(n.left) && plain(n.right)
  if (ts.isArrayLiteralExpression(n)) return n.elements.every(plain)
  if (ts.isObjectLiteralExpression(n)) return n.properties.every((p) => ts.isPropertyAssignment(p) && plain(p.initializer))
  if (ts.isNewExpression(n)) return /^(Set|Map|WeakMap)$/.test(n.expression.getText()) && (n.arguments ?? []).every(plain)
  if (ts.isTemplateExpression(n)) return n.templateSpans.every((s) => plain(s.expression))
  return false
}

/**
 * What TypeScript works out for names whose type nobody wrote down: { file: { name: type } }.
 * A method stands as Class.method, a function's entry is what it returns.
 */
export function workedOutTypes(ts, config, files) {
  const { options, fileNames } = ts.parseJsonConfigFileContent(
    ts.readConfigFile(config, ts.sys.readFile).config,
    ts.sys,
    posix.dirname(config),
  )
  const program = ts.createProgram(fileNames, {
    ...options,
    noEmit: false,
    declaration: true,
    emitDeclarationOnly: true,
    incremental: false,
    composite: false,
    declarationMap: false,
  })
  const all = {}
  for (const file of files) {
    const source = program.getSourceFile(file)
    if (!source) continue
    program.emit(
      source,
      (name, text) => {
        if (!name.endsWith('.d.ts')) return
        const told = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true)
        const types = (all[file] = {})
        const note = (key, node) => node.type && (types[key] = node.type.getText(told))
        for (const n of told.statements) {
          if (ts.isFunctionDeclaration(n) && n.name) note(n.name.text, n)
          if (ts.isVariableStatement(n))
            for (const d of n.declarationList.declarations) note(d.name.getText(told), d)
          if (ts.isClassDeclaration(n) && n.name)
            for (const m of n.members) if (m.name) note(`${n.name.text}.${m.name.getText(told)}`, m)
        }
      },
      undefined,
      true,
    )
  }
  return all
}

/** One file with only the names in use outside, what their types need, and empty insides. */
export function stub(ts, text, used, types = {}) {
  const file = ts.createSourceFile('x.ts', text, ts.ScriptTarget.Latest, true)
  const of = (n) => text.slice(n.getStart(file), n.end)
  const declared = new Map()
  for (const n of file.statements) {
    if (ts.isVariableStatement(n))
      for (const d of n.declarationList.declarations) if (ts.isIdentifier(d.name)) declared.set(d.name.text, n)
    if (n.name?.text) declared.set(n.name.text, n)
  }
  const exported = (n) => n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  const keep = new Set()
  const add = (name) => {
    const n = declared.get(name)
    if (!n || keep.has(n)) return
    keep.add(n)
    const plain = !ts.isVariableStatement(n) || n.declarationList.declarations.every((d) => isPlain(ts, d.initializer))
    const walk = (x) => {
      if (x.parent && ts.isFunctionLike(x.parent) && x.parent.body === x) return
      if (!plain && ts.isVariableDeclaration(x.parent) && x.parent.initializer === x) return
      if (ts.isIdentifier(x)) add(x.text)
      ts.forEachChild(x, walk)
    }
    ts.forEachChild(n, walk)
  }
  for (const [name, n] of declared) if (used.has(name) || (used.has('*') && exported(n))) add(name)
  if (used.has('default')) for (const n of file.statements) if (ts.isExportAssignment(n)) keep.add(n)

  const empty = (n) => {
    const cuts = []
    const walk = (x) => {
      if (ts.isFunctionLike(x) && x.body) {
        const name = x.name?.getText(file)
        const type = types[ts.isClassLike(x.parent) ? `${x.parent.name?.text}.${name}` : name]
        const says = type && !x.type && !ts.isArrowFunction(x) && !ts.isConstructorDeclaration(x) && !ts.isSetAccessor(x)
        return void cuts.push([x.body.getStart(file), x.body.end, says ? `: ${type} ` : ''])
      }
      ts.forEachChild(x, walk)
    }
    walk(n)
    const start = n.getStart(file)
    return cuts.reverse().reduce((t, [a, b, type]) => t.slice(0, a - start) + type + LEFT + t.slice(b - start), of(n))
  }
  const out = file.statements.filter((n) => keep.has(n) || (ts.isExportDeclaration(n) && n.moduleSpecifier)).map((n) => {
    if (!ts.isVariableStatement(n)) return empty(n)
    const [d] = n.declarationList.declarations
    if (n.declarationList.declarations.every((x) => isPlain(ts, x.initializer))) return of(n)
    const word = exported(n) ? 'export ' : ''
    const type = d.type ? of(d.type) : types[of(d.name)]
    if (ts.isFunctionLike(d.initializer))
      return type ? `${word}const ${of(d.name)}: ${type} = () => ${LEFT}` : empty(n)
    return `${word}const ${of(d.name)}: ${type ?? 'any'} = undefined as never`
  })
  const body = out.join('\n\n')
  const imports = file.statements.filter(ts.isImportDeclaration).flatMap((n) => {
    const clause = n.importClause
    if (!clause) return []
    const has = (name) => new RegExp(`\\b${name}\\b`).test(body)
    const whole = clause.name && has(clause.name.text) ? clause.name.text : ''
    const list = clause.namedBindings
    if (list && ts.isNamespaceImport(list)) return has(list.name.text) ? [of(n)] : []
    const names = (list?.elements ?? []).filter((e) => has(e.name.text)).map(of)
    if (!whole && names.length === 0) return []
    const inner = [whole, names.length > 0 ? `{ ${names.join(', ')} }` : ''].filter(Boolean).join(', ')
    return [`import ${clause.isTypeOnly ? 'type ' : ''}${inner} from ${of(n.moduleSpecifier)}`]
  })
  if (body === '') return 'export {}\n'
  return `${imports.join('\n')}${imports.length > 0 ? '\n\n' : ''}${body}\n`
}
