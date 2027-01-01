// What a run leaves on the record of what each test touches: fewer tests are never asked because of it.
import assert from 'node:assert/strict'
import test from 'node:test'
import { recordAfter } from '../lib/greens.mjs'

const use = (...files) => ({ ran: files, fns: Object.fromEntries(files.map((f) => [f, [`of ${f}`]])), loaded: files, read: [], starts: [] })
const red = (file) => ({ file, name: 'x' })

test('a file that was wholly green has its new record, and one that did not run keeps its old one', () => {
  const now = recordAfter({ a: use('1', '2'), b: use('3') }, { uses: { a: use('2') }, failed: [red('b')] })
  assert.deepEqual(now, { a: use('2'), b: use('3') })
})

test('a file with a red in it still counts for all that it touched before', () => {
  for (const run of [{ failed: [red('a')] }, { waited: [red('a')] }, { failed: [red('')] }]) {
    const { a } = recordAfter({ a: use('1', '2') }, { uses: { a: use('2', '3') }, ...run })
    assert.deepEqual([a.ran, a.loaded].map((list) => list.toSorted()), [['1', '2', '3'], ['1', '2', '3']])
    assert.deepEqual(a.fns, use('1', '2', '3').fns)
  }
})

test('a file that nobody saw green stays off the record when it is red, and is on it when it only waits for its part', () => {
  assert.deepEqual(recordAfter({}, { uses: { a: use('1') }, failed: [red('a')] }), {})
  assert.deepEqual(recordAfter({}, { uses: { a: use('1') }, waited: [red('a')] }), { a: use('1') })
})
