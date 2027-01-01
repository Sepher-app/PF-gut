// Every part's promises once, one part after the other.
import assert from 'node:assert/strict'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

test('each part is asked once, a red one stops nobody, and a second call goes on where the first was stopped', (t) => {
  const lead = startedToy(t)
  const diary = join(lead.base, 'diary.txt')
  const says = (word, more = '') => `import { appendFileSync } from 'node:fs'
import { it } from 'vitest'
it('${word}', () => { appendFileSync(${JSON.stringify(diary)}, '${word} '); ${more} })
`
  lead.write('promises/price/diary.test.ts', says('price', "throw new Error('no')"))
  lead.write('promises/tax/diary.test.ts', says('tax'))
  lead.write('promises/loose.test.ts', says('loose'))
  const ran = () => (existsSync(diary) ? readFileSync(diary, 'utf8') : '')

  const { ok, out } = lead.gut('each')
  assert.equal(ok, false)
  assert.equal(ran(), 'price tax loose ')
  assert.match(out, /NO {2}price[^]*ok {2}tax[^]*ok {2}in no part[^]*2 of 3 green\nred: price\n {2}promises\/price\/diary\.test\.ts\n$/)
  assert.match(lead.gut('status', 'tax').out, /\[x\] its promises are green/)

  // Stopped after the first part: what it answered is kept.
  const kept = join(lead.root, '.gut', 'each.json')
  const { tree, answers } = JSON.parse(readFileSync(kept, 'utf8'))
  appendFileSync(diary, '| ')
  lead.write('.gut/each.json', JSON.stringify({ tree, answers: { price: answers.price } }))
  const second = lead.gut('each')
  assert.equal(second.ok, false)
  assert.equal(ran(), 'price tax loose | tax loose ')
  assert.match(second.out, /1 answered before on exactly these files[^]*2 of 3 green\nred: price/)

  lead.gut('each', '--again')
  assert.equal(ran(), 'price tax loose | tax loose price tax loose ')
  lead.write('promises/price/diary.test.ts', says('mended'))
  assert.match(lead.fine('each'), /3 of 3 green\n$/)
  assert.match(ran(), /mended tax loose $/)
})
