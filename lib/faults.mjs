/** Small planted faults in one TypeScript file: [{ line, was, now, text, inside }], text the whole file. */
export function plantFaults(ts, source) {
  const file = ts.createSourceFile('x.ts', source, ts.ScriptTarget.Latest, true)
  const k = ts.SyntaxKind
  const swaps = {
    [k.EqualsEqualsEqualsToken]: '!==',
    [k.ExclamationEqualsEqualsToken]: '===',
    [k.GreaterThanToken]: '>=',
    [k.GreaterThanEqualsToken]: '>',
    [k.LessThanToken]: '<=',
    [k.LessThanEqualsToken]: '<',
    [k.AmpersandAmpersandToken]: '||',
    [k.BarBarToken]: '&&',
    [k.PlusToken]: '-',
    [k.MinusToken]: '+',
  }
  const faults = new Map()
  const bodies = functionBodies(ts, file)
  const put = (n, now) => {
    const start = n.getStart(file)
    const was = source.slice(start, n.end)
    if (was === now) return
    const line = file.getLineAndCharacterOfPosition(start).line + 1
    const text = source.slice(0, start) + now + source.slice(n.end)
    const inside = bodies.findLastIndex((f) => f.pos <= start && n.end <= f.end)
    faults.set(text, { line, was, now, text, inside })
  }
  const unions = wordUnions(ts, file)
  const walk = (n) => {
    if (ts.isTypeNode(n) || ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n)) return
    if (ts.isImportDeclaration(n)) return
    if (ts.isBinaryExpression(n)) {
      const kind = n.operatorToken.kind
      if (swaps[kind]) put(n.operatorToken, swaps[kind])
      if (kind === k.AmpersandAmpersandToken || kind === k.BarBarToken) {
        put(n, n.left.getText(file))
        put(n, n.right.getText(file))
      }
    }
    if (ts.isStringLiteral(n)) {
      const union = unions.find((u) => u.includes(n.text))
      if (union) put(n, `'${union[(union.indexOf(n.text) + 1) % union.length]}'`)
    }
    if (ts.isNumericLiteral(n) && n.parent.name !== n) put(n, `(${n.text} + 1)`)
    if (n.kind === k.TrueKeyword) put(n, 'false')
    if (n.kind === k.FalseKeyword) put(n, 'true')
    if (ts.isPrefixUnaryExpression(n) && n.operator === k.ExclamationToken)
      put(n, n.operand.getText(file))
    if (ts.isIfStatement(n)) {
      put(n.expression, 'false')
      put(n.expression, 'true')
    }
    if (ts.isAwaitExpression(n) && ts.isExpressionStatement(n.parent)) put(n.parent, ';')
    if (ts.isPropertyAssignment(n) && n.parent.properties.some(ts.isSpreadAssignment)) put(n, '')
    ts.forEachChild(n, walk)
  }
  walk(file)
  return [...faults.values()]
}

/** Every function with a body, outer ones before the ones inside them. */
function functionBodies(ts, file) {
  const found = []
  const walk = (n) => {
    if (ts.isFunctionLike(n) && n.body) found.push(n)
    ts.forEachChild(n, walk)
  }
  walk(file)
  return found
}

/** The same file, with each function saying its number when it runs. */
export function markFunctions(ts, source, name) {
  const file = ts.createSourceFile('x.ts', source, ts.ScriptTarget.Latest, true)
  const put = []
  functionBodies(ts, file).forEach((f, i) => {
    const say = `globalThis.__gutHit?.(${JSON.stringify(`${name}#${i}`)})`
    const start = f.body.getStart(file)
    if (ts.isBlock(f.body)) put.push([start + 1, `${say};`])
    else put.push([start, `(${say}, `], [f.body.end, ')'])
  })
  // Later places first, and at one place the inner function's end before the outer's.
  return put
    .map((p, i) => [...p, i])
    .sort((a, b) => b[0] - a[0] || a[2] - b[2])
    .reduce((text, [at, more]) => text.slice(0, at) + more + text.slice(at), source)
}

function wordUnions(ts, file) {
  const unions = []
  const seek = (n) => {
    if (ts.isTypeAliasDeclaration(n) && ts.isUnionTypeNode(n.type)) {
      const words = n.type.types
        .filter((t) => ts.isLiteralTypeNode(t) && ts.isStringLiteral(t.literal))
        .map((t) => t.literal.text)
      if (words.length > 1) unions.push(words)
    }
    ts.forEachChild(n, seek)
  }
  seek(file)
  return unions
}
