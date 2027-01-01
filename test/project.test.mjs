import assert from 'node:assert/strict'
import test from 'node:test'
import { SHORT, STEPS } from '../lib/notes.mjs'
import { openProject } from '../lib/project.mjs'

const files = Object.fromEntries(['src/work/a.ts', 'src/words/b.ts', 'promises/slow/x.test.ts', 'promises/quick/y.test.ts', 'old/z.test.ts'].map((f) => [f, '1']))
const project = openProject('/x', {
  seldom: [{ promises: ['promises/slow'], code: ['src/work'] }],
  harmless: ['old', 'promises'],
  parts: { small: { short: true }, big: {} },
}, files)

test('slow promises run when their code or they themselves changed, and quick ones are never skipped', () => {
  assert.equal(project.canSkip('promises/slow/x.test.ts', ['src/words/b.ts']), true)
  assert.equal(project.canSkip('promises/slow/x.test.ts', ['src/words/b.ts', 'src/work/a.ts']), false)
  assert.equal(project.canSkip('promises/slow/x.test.ts', ['promises/slow/x.test.ts']), false)
  assert.equal(project.canSkip('promises/quick/y.test.ts', ['src/words/b.ts']), false)
})
test('a promise file is never harmless, an old test is', () => {
  assert.equal(project.isHarmless('old/z.test.ts'), true)
  assert.equal(project.isHarmless('promises/quick/y.test.ts'), false)
})
test('a short part still needs promises, an attack and a reader', () => {
  assert.equal(project.part('small').short, true)
  assert.equal(project.part('big').short, false)
  assert.deepEqual(SHORT.filter((s) => s in STEPS), ['promises', 'wrong', 'read'])
})
test('new code in no part is named, only where the settings ask for it', () => {
  const at = (partless) => openProject('/x', { partless, parts: { work: { code: ['src/work'] } } }, files)
  assert.deepEqual(at([]).homeless(Object.keys(files)), ['src/words/b.ts'])
  assert.deepEqual(at(['src/words']).homeless(Object.keys(files)), [])
  assert.deepEqual(at(['src/word']).homeless(Object.keys(files)), ['src/words/b.ts'])
  assert.deepEqual(project.homeless(Object.keys(files)), [])
})
