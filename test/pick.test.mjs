import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { pick } from '../lib/pick.mjs'

const ts = createRequire(import.meta.url)('typescript')
const FILE = 'src/shop.ts'
const before = `const LEAST = 5
const names = ['a']
const DAY = 24
export class Shop {
  price(h: number) { return h < LEAST ? LEAST : h }
  name() { return names.map((n) => n + '!').join() }
  get open() { return true && DAY > 1 }
}
export const tax = (sum: number) => sum / 10
register('x', () => 1)
`
const use = (fns) => ({ ran: [FILE], fns: { [FILE]: fns }, loaded: [FILE], read: [], starts: [] })
const uses = {
  price: use(['price']),
  name: use(['name']),
  both: use(['price', 'name']),
  tax: use(['tax']),
  open: use(['get open']),
}
const project = { typescript: () => ts, isTest: () => false, isCode: () => true, isWhole: () => false, list: [] }
const picked = (from, to) => {
  assert.ok(before.includes(from))
  return [...pick(project, [{ file: FILE, before, after: before.replace(from, to) }], uses).go.keys()].sort().join()
}
const all = 'both,name,open,price,tax'

test('a change inside a function reaches only what runs that function', () => {
  assert.equal(picked('h < LEAST', 'h <= LEAST'), 'both,price')
  assert.equal(picked("n + '!'", "n + '?'"), 'both,name')
  assert.equal(picked('sum / 10', 'sum / 20'), 'tax')
})
test('a constant of the file reaches the functions that use it', () => {
  assert.equal(picked('LEAST = 5', 'LEAST = 6'), 'both,price')
  assert.equal(picked("['a']", "['b']"), 'both,name')
})
test('in doubt the whole file counts', () => {
  assert.equal(picked('true &&', 'false &&'), all, 'a getter')
  assert.equal(picked("'x', () => 1", "'x', () => 2"), all, 'a function without a name')
  assert.equal(picked('DAY = 24', 'DAY = 12'), all, 'a constant a getter uses')
  assert.equal(picked('h: number', 'h = 3'), all, 'what a function takes')
})
test('a changed function that nobody was seen to run counts as the whole file', () => {
  const { tax: _tax, ...rest } = uses
  const got = pick(project, [{ file: FILE, before, after: before.replace('sum / 10', 'sum / 20') }], rest)
  assert.equal([...got.go.keys()].sort().join(), 'both,name,open,price')
})
test('a test of the whole product is reached by every change of code', () => {
  const some = { ...project, isTest: (f) => f === 'whole/one.test.ts', isWhole: (f) => f.startsWith('whole/'), list: ['whole/one.test.ts'] }
  const known = { ...uses, 'whole/one.test.ts': { ran: [], loaded: [], read: [], starts: [] } }
  const { go } = pick(some, [{ file: FILE, before, after: before.replace('sum / 10', 'sum / 20') }], known)
  assert.equal([...go.keys()].sort().join(), 'both,name,open,price,tax,whole/one.test.ts'.split(',').filter((n) => n === 'tax' || n.startsWith('whole')).join())
})

test('a helper beside the promises of one part reaches no other part through the programs its tests start', () => {
  const none = { ran: [], fns: {}, loaded: [], read: [], starts: ['git'] }
  const parts = { ask: { promises: ['promises/ask'] }, fence: { promises: ['promises/fence'] } }
  const some = { ...project, isCode: (f) => f.startsWith('src/'), config: { parts }, part: (name) => parts[name] }
  const known = { 'promises/ask/a.test.ts': none, 'promises/fence/b.test.ts': none, 'promises/c.test.ts': none }
  const go = (file) => [...pick(some, [{ file, before: 'export const a = 1\n', after: 'export const a = 2\n' }], known).go.keys()].join()
  assert.equal(go('src/shop.ts'), Object.keys(known).join(), 'the product itself')
  const kit = pick(some, [{ file: 'promises/ask/kit.ts', before: null, after: 'export const a = 2\n' }], known).go
  assert.deepEqual([...kit.keys()], ['promises/ask/a.test.ts'])
  const looks = { ...none, starts: [], read: ['promises'] }
  const page = pick(some, [{ file: 'promises/ask/kit.ts', before: null, after: '' }, { file: 'promises/ask/PROMISES.md', before: null, after: '' }], { 'promises/ask/a.test.ts': looks, 'promises/fence/b.test.ts': looks, 'promises/c.test.ts': looks }).go
  assert.deepEqual([...page.keys()], ['promises/ask/a.test.ts', 'promises/c.test.ts'], 'who only looks through the folder above')
})

test('a text loaded by its folder reaches its tests when it changes and when one comes beside it', () => {
  const loads = (name) => ({ ran: [], fns: {}, loaded: [name], read: [], starts: [] })
  const known = { texts: loads('prompts/land/a.md?raw'), other: loads('prompts/ask/b.md') }
  const texts = { ...project, isCode: (f) => f.startsWith('src/') }
  const go = (file, was) => [...pick(texts, [{ file, before: was, after: 'new' }], known).go.keys()].join()
  assert.equal(go('prompts/land/a.md', 'old'), 'texts')
  assert.equal(go('prompts/land/new.md', null), 'texts')
  assert.equal(go('prompts/ask/new.md', null), 'other')
  assert.equal(go('docs/new.md', null), '')
})
