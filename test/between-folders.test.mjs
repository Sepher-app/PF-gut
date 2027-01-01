// Group 3 of package 158: work handed from the lead to a helper and back, nothing lost, nothing seen that is hidden.
// What must be true stands in docs/package-158-rules.md, "Group 3".
//
// Names and words the builder takes from here:
//   gut place <folder> <role> [part] --with-mine   the lead's: a helper's folder that begins with what the lead's folder
//                                     holds and has not landed, on the version the lead's folder stands on
//   gut hand <folder>                 the lead's: what changed in the lead's folder since, into one that is there
//     handed <files>                  what came into that folder; "nothing new to hand" when there is nothing
//     both changed <files>            on a line with NO: these stay there as they are; "gut bring" stands in it as the way
//     hidden there: <files>           what that folder may not hold; place --with-mine says it too
//                                     A file that bring left to be put together by hand counts as both changed until the
//                                     lead's has changed since that bring and holds no marks
//     NO  only the lead ...           from any other folder, and from the clone
//     gut take                        stands in the refusal when the two folders stand on different versions
//   "handed" files                    those a folder holds as they were handed to it and that no landing has touched since.
//                                     gut diff tells each as  handed  <A|M|D>  <file>  and does not count it as changed there
//   still handed: <files>             in the refusal of gut land in such a folder, with "gut bring" in it
//   left there, a builder changes no promises: <files>   gut bring, which ends red and brings the rest
// "handed" is never said of a helper's own work. npm run give is another thing: it gives gut itself out.
// All were seen red on 1 January 2027, on the MacBook.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { startedToy } from './toy.mjs'

const promise = (name, hours, sum) => `import { expect, it } from 'vitest'
import { price } from '../../src/price'
it('${name}', () => { expect(price(${hours})).toBe(${sum}) })
`
const MORE = 'promises/price/more.test.ts'
const PRICE = 'src/price.ts'
const HIDDEN = 'test/hidden/price.test.ts'
const has = (place, file) => existsSync(join(place.root, file))
/** All that a folder holds for whoever works there, by name: not gut's own, nor what is installed. */
const holds = (place) =>
  Object.fromEntries(
    readdirSync(place.root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((path) => [path.slice(place.root.length + 1).replaceAll('\\', '/'), path])
      .filter(([name]) => !/^(\.git|\.gut|node_modules)(\/|$)/.test(name))
      .map(([name, path]) => [name, readFileSync(path, 'utf8')]),
  )
const lineWith = (out, words) => out.split('\n').find((line) => line.includes(words)) ?? assert.fail(`no line with "${words}" in:\n${out}`)
const gone = (place, file) => rmSync(join(place.root, file))

// ---- gut place --with-mine

test('a helper\'s folder made with mine holds all that the lead has not landed, on the lead\'s own version, and nothing of it counts as the helper\'s', (t) => {
  const lead = startedToy(t)
  // Somebody else lands meanwhile: what the lead's folder lacks of that must not look taken back.
  const other = lead.place('other', 'lead')
  other.change('src/tax.ts', '/ 100', '/ (10 * 10)')
  other.fine('land', 'the same tax')
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  lead.write(MORE, promise('one hour is five', 1, 5))
  gone(lead, 'test/words.test.ts')
  const helper = lead.place('helper', 'builder', 'price', '--with-mine')
  const expected = holds(lead)
  delete expected[HIDDEN]
  assert.deepEqual(holds(helper), expected)
  const before = helper.fine('diff')
  for (const line of [/^handed {2}M {2}src\/rate\.ts$/m, /^handed {2}A {2}promises\/price\/more\.test\.ts$/m, /^handed {2}D {2}test\/words\.test\.ts$/m, /^0 files changed since /m]) assert.match(before, line)
  helper.change('src/name.ts', "'toy'", "'to' + 'y'")
  assert.match(helper.fine('diff'), /^M {2}src\/name\.ts$[^]*^1 files changed since /m)
  lead.change('src/rate.ts', '1 + 1', '4 / 2')
  assert.match(lead.fine('bring', helper.root), /^brought src\/name\.ts$/m)
  assert.match(lead.read('src/rate.ts'), /4 \/ 2/, 'what the lead wrote since is not put back to what was handed')
  helper.fine('take')
  assert.match(helper.read('src/tax.ts'), /10 \* 10/)
  assert.match(helper.read('src/rate.ts'), /1 \+ 1/)
})

test('a helper never gets a hidden file or the lead\'s notes with what is handed, nor the insides of code where the folder is made empty', (t) => {
  const lead = startedToy(t)
  lead.change(HIDDEN, 'a hundred hours are 200', 'SECRET exam')
  lead.write('test/hidden/new.test.ts', '// SECRET new exam\n')
  lead.write('.gut/own/notes.md', 'SECRET note\n')
  lead.change(PRICE, 'return sum\n', "return sum + Number('0') // SECRET inside\n")
  const builder = lead.fine('place', join(lead.base, 'builder'), 'builder', 'price', '--with-mine')
  assert.match(lineWith(builder, 'hidden there: '), /test\/hidden\/(new|price)\.test\.ts.*test\/hidden\/(new|price)\.test\.ts/)
  const at = (name) => ({ root: join(lead.base, name) })
  assert.match(holds(at('builder'))[PRICE], /SECRET inside/)
  lead.place('writer', 'promises', 'price', '--empty', '--with-mine')
  assert.match(holds(at('writer'))[PRICE], /price/)
  lead.place('plain', 'attacker', 'price')
  const handed = lead.fine('hand', at('plain').root)
  assert.match(lineWith(handed, 'hidden there: '), /new\.test\.ts/)
  for (const [name, allowed] of [['builder', /SECRET inside/], ['plain', /SECRET inside/], ['writer', /(?!)/]]) {
    const root = at(name).root
    // Gut's own folder too, where a helper can read: but for the notes of git, which hold bytes of the whole version.
    const files = [root, join(root, '.gut')].flatMap((folder) =>
      readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)),
    ).filter((path) => !/node_modules/.test(path.slice(root.length)))
    const secrets = files.flatMap((path) => readFileSync(path, 'utf8').split('\n').filter((line) => line.includes('SECRET') && !allowed.test(line)))
    assert.deepEqual(secrets, [], name)
    assert.ok(!existsSync(join(root, 'test/hidden')), name)
  }
})

test('only the lead hands work on: from a helper\'s folder or from the clone nothing is made and nothing is written', (t) => {
  const lead = startedToy(t)
  const builder = lead.place('builder', 'builder', 'price')
  const writer = lead.place('writer', 'promises', 'price')
  builder.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  const was = holds(writer)
  for (const from of [builder, lead.clone]) {
    const made = from.gut('place', join(lead.base, 'made'), 'reader', 'price', '--with-mine')
    assert.equal(made.ok, false, made.out)
    assert.ok(!existsSync(join(lead.base, 'made')), 'no folder without what was asked for')
  }
  const no = builder.gut('hand', writer.root)
  assert.equal(no.ok, false)
  assert.match(no.out, /NO {2}only the lead/)
  assert.deepEqual(holds(writer), was)
})

// ---- gut hand

test('what the lead hands to a folder at work joins what was written there, and comes back with no quarrel', (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  helper.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  helper.write('src/own.ts', 'export const own = 1\n')
  lead.change(PRICE, 'const LEAST = 5', 'const LEAST = 4 + 1')
  lead.write(MORE, promise('one hour is five', 1, 5))
  gone(lead, 'data/words.txt')
  const out = lead.fine('hand', helper.root)
  for (const file of [PRICE, MORE, 'data/words.txt']) assert.ok(lineWith(out, 'handed ').includes(file), out)
  assert.match(helper.read(PRICE), /4 \+ 1[^]*0 \+ sum/)
  assert.ok(has(helper, MORE) && has(helper, 'src/own.ts') && !has(helper, 'data/words.txt'))
  assert.match(lead.fine('hand', helper.root), /nothing new to hand/)
  // Both go on, each in lines the other has too: what was handed is not the helper's word against the lead's.
  lead.change(PRICE, '4 + 1', '6 - 1')
  const back = lead.fine('bring', helper.root)
  assert.doesNotMatch(back, /more\.test|words\.txt|by hand/)
  assert.match(lead.read(PRICE), /6 - 1[^]*0 \+ sum/)
  assert.doesNotMatch(lead.read(PRICE), /<{7}/)
  assert.ok(lineWith(lead.fine('hand', helper.root), 'handed ').includes(PRICE))
  assert.equal(helper.read(PRICE), lead.read(PRICE))
  // What the lead takes back is taken back there too.
  gone(lead, MORE)
  lead.fine('hand', helper.root)
  assert.ok(!has(helper, MORE) && has(helper, 'src/own.ts'))
})

test('a file that both changed in the same place stays in the helper\'s folder to the letter, the rest is handed, and after a bring it goes', (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  // Each way two sides can differ: the same line, a new file of one name, gone on one side, no text.
  helper.change(PRICE, 'LEAST = 5', 'LEAST = 7')
  helper.write('src/new.ts', 'export const fresh = 7\n')
  helper.change('src/name.ts', "'toy'", "'theirs'")
  gone(helper, 'data/words.txt')
  helper.write('data/bytes.bin', 'a\0theirs')
  lead.change(PRICE, 'LEAST = 5', 'LEAST = 6')
  lead.write('src/new.ts', 'export const fresh = 6\n')
  gone(lead, 'src/name.ts')
  lead.write('data/words.txt', 'hello you\n')
  lead.write('data/bytes.bin', 'a\0mine')
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  const was = holds(helper)
  const mine = holds(lead)
  // The second time as well: having said it once settles nothing.
  for (const time of ['first', 'second']) {
    const { ok, out } = lead.gut('hand', helper.root)
    assert.equal(ok, false, `${time}: ${out}`)
    const line = lineWith(out, 'both changed ')
    assert.match(line, /NO .*gut bring/)
    for (const file of [PRICE, 'src/new.ts', 'src/name.ts', 'data/words.txt', 'data/bytes.bin']) assert.ok(line.includes(file), `${time}: ${file} in ${line}`)
    assert.deepEqual(holds(helper), { ...was, 'src/rate.ts': mine['src/rate.ts'] }, time)
  }
  assert.deepEqual(holds(lead), mine, 'handing changes nothing in the lead\'s folder')
  assert.match(lead.gut('bring', helper.root).out, /by hand/)
  assert.match(lead.read(PRICE), /LEAST = 6[^]*LEAST = 7/, 'the helper\'s line is not lost on the way back')
  lead.gut('hand', helper.root)
  assert.equal(helper.read(PRICE), was[PRICE], 'no marks are handed')
  lead.write(PRICE, mine[PRICE].replace('LEAST = 6', 'LEAST = 8'))
  lead.gut('hand', helper.root)
  const settled = { ...was, 'src/rate.ts': mine['src/rate.ts'], [PRICE]: lead.read(PRICE) }
  assert.deepEqual(holds(helper), settled, 'what the lead has settled goes, and nothing that still waits for it')
})

test('work is handed only between folders on one version, so nothing that landed is half in a folder', (t) => {
  const lead = startedToy(t)
  const helper = lead.place('helper', 'builder', 'price')
  lead.change(PRICE, 'const LEAST = 5', 'const LEAST = 4 + 1')
  lead.change('src/name.ts', "'toy'", "'to' + 'y'")
  lead.fine('land', 'two files')
  lead.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  const was = holds(helper)
  const no = lead.gut('hand', helper.root)
  assert.equal(no.ok, false)
  assert.match(no.out, /NO .*gut take/)
  assert.deepEqual(holds(helper), was)
  helper.fine('take')
  lead.fine('hand', helper.root)
  assert.match(helper.read(PRICE), /4 \+ 1[^]*0 \+ sum/)
})

// ---- what was handed is not the helper's own

test('a newer form that the lead landed takes the place of what was handed, and only the helper\'s own lines can quarrel with it', (t) => {
  const lead = startedToy(t)
  lead.change(PRICE, 'const LEAST = 5', 'const LEAST = 4 + 1')
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  const helper = lead.place('helper', 'builder', 'price', '--with-mine')
  const second = lead.place('second', 'builder', 'price', '--with-mine')
  helper.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  second.change(PRICE, '4 + 1', '10 / 2')
  lead.change(PRICE, '4 + 1', '6 - 1')
  lead.change('src/rate.ts', '1 + 1', '4 / 2')
  lead.fine('land', 'another form')
  helper.fine('take')
  assert.match(helper.read(PRICE), /6 - 1[^]*0 \+ sum/)
  assert.equal(helper.read('src/rate.ts'), lead.read('src/rate.ts'))
  assert.doesNotMatch(helper.fine('diff'), /^handed/m)
  const both = second.gut('take')
  assert.equal(both.ok, false)
  assert.match(both.out, /also changed src\/price\.ts/)
  assert.match(second.read(PRICE), /10 \/ 2/)
})

test('a helper cannot land what was only handed to it, and lands its own once the lead has landed that', (t) => {
  const lead = startedToy(t)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  lead.write(MORE, promise('one hour is five', 1, 5))
  const builder = lead.place('builder', 'builder', 'price', '--with-mine')
  builder.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  const head = lead.clone.git('rev-parse', 'day')
  const no = builder.gut('land', 'a sum', '--no-guesses')
  assert.equal(no.ok, false)
  const line = lineWith(no.out, 'still handed: ')
  assert.ok(/NO /.test(line) && line.includes('src/rate.ts') && line.includes('more.test.ts') && line.includes('gut bring'), line)
  assert.equal(lead.clone.git('rev-parse', 'day'), head)
  lead.fine('land', 'a rate')
  assert.match(builder.fine('land', 'a sum', '--no-guesses'), /landed as \w+ on day: 1 files of code, 0 promise files/)
})

// Changed on the lead's word, 1 January 2027: once the lead has changed the handed file again, the helper's may be the last copy.
test('a folder goes when all in it is as it was handed and stands the same with the lead now, and stays once the lead went on or for one line of its helper\'s own', (t) => {
  const first = startedToy(t)
  const lead = first.place('second', 'lead')
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  const [same, older, own, last] = ['same', 'older', 'own', 'last'].map((name) => lead.place(name, 'reader', 'price', '--with-mine'))
  lead.fine('drop', same.root)
  assert.ok(!existsSync(same.root))
  lead.change('src/rate.ts', '1 + 1', '4 / 2')
  assert.match(first.gut('drop', older.root).out, /NO {2}1 files there have not landed: .*rate\.ts/, 'the lead went on, and this is the only copy of what was handed')
  lead.change('src/rate.ts', '4 / 2', '1 + 1')
  own.change('src/rate.ts', '1 + 1', '1 + 1 + 0')
  assert.match(first.gut('drop', own.root).out, /NO {2}1 files there have not landed: .*rate\.ts/)
  first.fine('drop', lead.root, '--anyway')
  assert.match(first.gut('drop', last.root).out, /NO {2}1 files there have not landed: .*rate\.ts/, 'now it is the only copy')
  assert.ok(existsSync(older.root) && existsSync(own.root) && existsSync(last.root))
})

// ---- a builder's promises stay the attacked ones

test('bring takes a builder\'s code and never the promises it changed, added or took away, and says so each time', (t) => {
  const lead = startedToy(t)
  lead.write(MORE, promise('one hour is five', 1, 5))
  lead.fine('land', 'one more promise')
  const builder = lead.place('builder', 'builder', 'price')
  const PROMISE = 'promises/price/price.test.ts'
  builder.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  builder.change(PROMISE, 'h < 50', 'h < 1')
  builder.write('promises/price/easy.test.ts', promise('easy', 1, 5))
  gone(builder, MORE)
  const was = holds(lead)
  for (const time of ['first', 'second']) {
    const { ok, out } = lead.gut('bring', builder.root)
    assert.equal(ok, false, `${time}: ${out}`)
    const line = lineWith(out, 'left there, a builder changes no promises: ')
    for (const file of [PROMISE, 'easy.test.ts', 'more.test.ts']) assert.ok(line.includes(file), `${time}: ${file} in ${line}`)
    assert.deepEqual(holds(lead), { ...was, [PRICE]: builder.read(PRICE) }, time)
  }
})

test('promises that were changed after a lock and handed stop no try of the builder, and one the builder changed does', (t) => {
  const lead = startedToy(t)
  lead.fine('lock', 'price')
  lead.write(MORE, promise('one hour is five', 1, 5))
  const builder = lead.place('builder', 'builder', 'price', '--with-mine')
  builder.change(PRICE, 'return sum\n', 'return 0 + sum\n')
  assert.match(builder.fine('try', 'price'), /^green \(/m)
  builder.change(MORE, 'price(1)', 'price(2)')
  assert.match(builder.gut('try', 'price').out, /changed after the lock/)
})

// ---- attacked and read before it has landed

test('a wrong version of code that has not landed is kept, noticed, and the handed code comes back, not the landed one', (t) => {
  const lead = startedToy(t)
  lead.change(PRICE, 'return sum\n', 'return most(sum)\n')
  lead.write('src/rate.ts', 'export const RATE = 2\nexport const most = (sum: number): number => Math.min(sum, 90)\n')
  lead.change(PRICE, '{ RATE }', '{ RATE, most }')
  lead.change('promises/price/price.test.ts', 'h < 50', 'h < 40')
  lead.write(MORE, promise('never over ninety', 80, 90))
  const attacker = lead.place('attacker', 'attacker', 'price', '--with-mine')
  const right = holds(attacker)
  attacker.change('src/rate.ts', 'Math.min(sum, 90)', 'sum')
  attacker.fine('wrong', 'no most')
  assert.deepEqual(holds(attacker), right)
  assert.match(attacker.fine('wrongs'), /1 wrong versions: 1 noticed/)
  // Only what the attacker changed is in it: it is no wrong version to have changed nothing.
  assert.match(attacker.gut('wrong', 'nothing').out, /no code is changed here/)
})

test('who read what was handed has read that, so it counts once exactly that has landed, and never for another form', (t) => {
  const lead = startedToy(t)
  const step = () => lineWith(lead.gut('status', 'price').out, 'somebody who wrote none of it has read it')
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  const reader = lead.place('reader', 'reader', 'price', '--with-mine')
  lead.change('src/rate.ts', '1 + 1', '4 / 2')
  reader.fine('read', 'nothing wrong')
  assert.match(step(), /\[~\]/, 'the lead went on since')
  lead.change('src/rate.ts', '4 / 2', '1 + 1')
  assert.match(step(), /\[x\]/)
  lead.fine('land', 'a rate')
  assert.match(step(), /\[x\]/)
})

test('a landing with promises that were brought from an attacker does not call the part never attacked', (t) => {
  const lead = startedToy(t)
  const attacker = lead.place('attacker', 'attacker', 'price')
  attacker.write(MORE, promise('one hour is five', 1, 5))
  lead.fine('bring', attacker.root)
  lead.change('src/rate.ts', 'RATE = 2', 'RATE = 1 + 1')
  const out = lead.fine('land', 'a rate')
  assert.match(out, /price: .*never read by somebody else/)
  assert.doesNotMatch(out, /never attacked/)
})
