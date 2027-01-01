// Wrong versions of the code, written by the attacker. Each has to be noticed by a promise.
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { clean } from './says.mjs'
import { writeJson } from './store.mjs'

export function openWrongs(store, part) {
  const folder = store.at('wrong', part)
  const file = (n) => join(folder, `${n}.json`)
  const numbers = () =>
    existsSync(folder)
      ? readdirSync(folder)
          .map((f) => Number(/^(\d+)\.json$/.exec(f)?.[1] ?? 0))
          .filter(Boolean)
          .sort((a, b) => a - b)
      : []
  return {
    all: () => numbers().map((n) => JSON.parse(readFileSync(file(n), 'utf8'))),
    add(words, patch) {
      writeJson(join(folder, 'about.json'), { part })
      for (let n = (numbers().at(-1) ?? 0) + 1; ; n++)
        try {
          writeFileSync(file(n), JSON.stringify({ n, words, patch, state: 'waiting' }, null, 1), { flag: 'wx' })
          return n
        } catch (error) {
          if (error.code !== 'EEXIST') throw error
        }
    },
    save: (one) => writeFileSync(file(one.n), JSON.stringify(one, null, 1)),
  }
}

/** Written down while a wrong version lies in the folder itself: { tree, files, made }, the right code, where, and the wrong one. */
export const wrongIn = (root) => join(root, '.gut', 'wrong-in.json')

/** Nothing goes into or out of such a folder: the right code is not in it then, and only this note knows where it is. */
export function noWrongIn(root) {
  if (lstatSync(wrongIn(root), { throwIfNoEntry: false })) throw new Error(`a gut wrongs that was stopped, or still runs, left a wrong version in ${root}: gut diff, typed in that folder, puts the right code back`)
}

/** Every wrong version that is kept, on top of the right code. */
function allWrong(store, tree) {
  const parts = existsSync(store.at('wrong')) ? readdirSync(store.at('wrong')) : []
  return parts.flatMap((part) => openWrongs(store, part).all()).map(({ patch }) => store.applied(tree, patch)).filter(Boolean)
}

/** The right text of a file beside it, for somebody wrote in the file itself. Gives its name. */
function layBeside({ root, store }, tree, path) {
  const sha = store.files(tree)[path].split(' ')[1]
  mkdirSync(dirname(join(root, path)), { recursive: true })
  for (let n = 1; ; n++) {
    const name = `${path}.right${n > 1 ? n : ''}`
    try {
      writeFileSync(join(root, name), store.blobs([sha]).get(sha), { flag: 'wx' })
      return name
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
  }
}

/**
 * Takes the wrong version out of the folder. Only a file that still holds exactly that is written over: in any other one
 * somebody wrote since. Gives what to tell of those, one line each.
 */
export function putRight(place, { tree, files, made }) {
  const other = place.notAs(tree, files)
  // A note of an older gut does not say which one it was.
  const wrong = made ? [made] : other.length > 0 ? allWrong(place.store, tree) : []
  const stays = wrong.reduce((left, one) => place.notAs(one, left), other)
  place.put(tree, files.filter((path) => !stays.includes(path)))
  const told = stays.map((path) => `${clean(path)} does not hold exactly a wrong version that gut knows, so somebody may have written in it and it stays as it is; the right code is in ${clean(layBeside(place, tree, path))}`)
  rmSync(wrongIn(place.root), { force: true })
  return told
}
