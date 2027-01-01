import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { SHORT, STEPS, openNotes, stateOf } from '../lib/notes.mjs'

const own = (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'notes-test-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return { at: (...path) => join(folder, ...path) }
}
const NOW = { code: 'c1', promises: 'p1' }
const line = (notes, step, state = NOW) => notes.lines(state).find((l) => l.step === step)

test('a part nobody worked on has every step as never, in order, and a short part only its own', (t) => {
  const notes = openNotes(own(t), 'price')
  assert.deepEqual(notes.all(), {})
  assert.deepEqual(notes.lines(NOW), Object.entries(STEPS).map(([step, words]) => ({ step, words, how: 'never', text: '' })))
  assert.deepEqual(notes.lines(NOW, true).map((l) => l.step), SHORT)
})

test('a green step is done until the code or the promises change, and done again when they are back', (t) => {
  const notes = openNotes(own(t), 'price')
  notes.write('wrong', NOW, true, '9 of 9 noticed')
  assert.deepEqual(line(notes, 'wrong'), { step: 'wrong', words: STEPS.wrong, how: 'done', text: '9 of 9 noticed' })
  assert.equal(line(notes, 'wrong', { ...NOW, code: 'c2' }).how, 'old')
  assert.equal(line(notes, 'wrong', { ...NOW, promises: 'p2' }).how, 'old')
  assert.equal(line(notes, 'wrong').how, 'done')
  assert.equal(line(notes, 'read').how, 'never', 'one step says nothing of another')
})

test('a red step stays red whatever changed since, until it is written green', (t) => {
  const notes = openNotes(own(t), 'price')
  notes.write('promises', NOW, false, '1 red')
  assert.equal(line(notes, 'promises').how, 'red')
  assert.equal(line(notes, 'promises', { ...NOW, code: 'c2' }).how, 'red')
  notes.write('promises', NOW, true, 'green')
  assert.deepEqual(line(notes, 'promises'), { step: 'promises', words: STEPS.promises, how: 'done', text: 'green' })
})

test('notes are kept on disk with their time, beside those of other steps and apart from other parts', (t) => {
  const store = own(t)
  const before = Date.now()
  openNotes(store, 'price').write('promises', NOW, true, 'green')
  openNotes(store, 'price').write('read', NOW, false, 'a question')
  const { promises, read } = openNotes(store, 'price').all()
  const { at, ...rest } = promises
  assert.deepEqual(rest, { ...NOW, ok: true, text: 'green' })
  assert.ok(Date.parse(at) >= before && Date.parse(at) <= Date.now(), at)
  assert.equal(read.text, 'a question')
  assert.deepEqual(openNotes(store, 'tax').all(), {})
})

test('the state of a part follows its own code and promises, each apart, and nothing else', () => {
  const project = { part: () => ({ code: ['src/price.ts', 'src/rate.ts'], promises: ['promises/price'] }) }
  const trees = { 'src/price.ts': 'a', 'src/rate.ts': 'b', 'promises/price': 'c', 'src/tax.ts': 'd' }
  const state = (more = {}) => stateOf({ treeOf: (tree, path) => tree[path] ?? null }, project, { ...trees, ...more }, 'price')
  const first = state()
  assert.match(first.code, /^[0-9a-f]{16}$/)
  assert.match(first.promises, /^[0-9a-f]{16}$/)
  assert.deepEqual(state({ 'src/tax.ts': 'x' }), first)
  const code = state({ 'src/rate.ts': 'x' })
  assert.notEqual(code.code, first.code)
  assert.equal(code.promises, first.promises)
  const promises = state({ 'promises/price': 'x' })
  assert.equal(promises.code, first.code)
  assert.notEqual(promises.promises, first.promises)
  assert.notEqual(state({ 'src/rate.ts': null }).code, first.code, 'a file that went counts as a change')
})
