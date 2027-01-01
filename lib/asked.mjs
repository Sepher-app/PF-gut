// What a landing asked, kept by its commit, so that whoever takes the work further can say what is green there and what
// nobody asked. A landing without such a note is unknown, never green.
import { join } from 'node:path'
import { readJson, writeJson } from './store.mjs'

/** [{ part, files, of }]: how many of these promise files lie in each part, and how many that part has. */
function byPart(project, files) {
  const left = new Set(files)
  const parts = Object.keys(project.config.parts).map((part) => {
    const all = project.promiseTests(part)
    const own = all.filter((f) => files.includes(f))
    own.forEach((f) => left.delete(f))
    return { part, files: own.length, of: all.length }
  })
  return [...parts, { part: null, files: left.size, of: left.size }].filter((one) => one.files > 0)
}

/** green: what the landing stood on. rules: the project's rules over all its files, as they ended. It has landed whatever happens here. */
export function noteAsked(store, project, commit, green, rules) {
  try {
    writeJson(store.at('asked', `${commit}.json`), {
      at: new Date().toISOString(),
      asked: byPart(project, green.ran),
      left: green.left ? byPart(project, green.left) : null,
      waits: [...green.late, ...green.red].length,
      rules: rules.map(({ name, ok }) => ({ name, ok })),
      ...(green.far?.how === 'not asked' && { far: green.far.name }),
    })
  } catch {
    // Without a note it is unknown, which is true.
  }
}

/** The note of one landing in the clone with this git folder, or null. */
export const askedAt = (gitDir, commit) => readJson(join(gitDir, 'gut', 'asked', `${commit}.json`), null)
