// What a folder holds that stands nowhere else: the one question before gut takes a folder away. It is asked of git only
// by what git says: a path it does not tell of is not known, and never taken for deleted. Whatever cannot be read throws,
// and then the folder stays.
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join, relative } from 'node:path'
import { gitText } from './git.mjs'
import { handedIn, handedTo } from './handed.mjs'
import { notesIn } from './places.mjs'
import { clean, namesOf } from './says.mjs'
import { whyUnseen } from './sees.mjs'
import { GONE, findPlace, openPlace } from './store.mjs'
import { noWrongIn } from './wrongs.mjs'

const isRepository = (state) => state.startsWith('160000 ')
const isLink = (state) => state.startsWith('120000 ')
const shaOf = (state) => state.split(' ')[1]

/** Throws where that cannot be told. */
const isThere = (path) => lstatSync(path, { throwIfNoEntry: false }) !== undefined

/** What lies where files are hidden: [path, its state at the beginning]. Git is told to look past what is hidden in a place, and gut never puts it there: whatever lies there is somebody's. */
export function hiddenThere({ store, about, root, hidden }) {
  if (about.hidden.length === 0) return []
  return [...store.entries(about.base, about.hidden)].filter(([path]) => hidden(path) && isThere(join(root, path)))
}

const isEmpty = (folder) => !isThere(folder) || readdirSync(folder).length === 0

/** Repositories inside, also where git does not look: in what is ignored, or around files that are the project's own. */
function repositoriesIn(root) {
  const found = []
  const walk = (folder) => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      // At the top a file of that name is gut's own, see makePlace.
      if (entry.name === '.git' && (folder !== '' || entry.isDirectory())) found.push(folder || '.git')
      else if (entry.isDirectory() && !['node_modules', '.gut'].includes(entry.name)) walk(folder ? `${folder}/${entry.name}` : entry.name)
    }
  }
  walk('')
  return found
}

/**
 * Of these, what is exactly as it was handed here and stands the same, now, in the folder it came from. Nothing is believed
 * of what that folder held before: this may be the only copy left. Throws when that folder is there and cannot be asked.
 */
function stillWithLead(place, open, isAnew) {
  const handed = open.size > 0 ? handedIn(place) : new Map()
  const same = [...open.values()].filter(({ path, state }) => handed.get(path)?.now === state).map(({ path }) => path)
  const from = same.length > 0 ? handedTo(place).from : null
  if (!from || !isThere(join(from, '.gut', 'place.json')) || realpathSync(from) === realpathSync(place.root)) return []
  const lead = openPlace(from, { isPast: true })
  const now = place.store.entries(isAnew ? lead.readAnew() : lead.snapshot())
  // Asked after it was read, as such a version may have come meanwhile.
  noWrongIn(from)
  return same.filter((path) => !lead.hidden(path) && (now.get(path) ?? GONE) === handed.get(path).now)
}

/**
 * All that was done in a place and neither stands at `tip` nor landed on the way there since the place began, each under
 * its own path: [{ path, state, known }]. state: 'mode sha' as git has it, GONE, or null for what git was not asked.
 * known: the texts that path had at the beginning, at the tip and in between. theirs: what the folder holds, as a tree.
 * isAnew: another folder that is asked too has every file read, and not only its list believed.
 */
export function standsNowhere(place, tip, theirs, isAnew = false) {
  const { store, about, root } = place
  noWrongIn(root)
  const own = store.states(about.base, theirs)
  const open = new Map()
  const add = (path, state, known = []) => open.has(path) || open.set(path, { path, state, known: [...new Set(known)].filter((one) => one && one !== GONE).map(shaOf) })
  if (own.size > 0) {
    const atTip = store.states(tip, theirs)
    // A branch that was set back behind the beginning leads to nothing of it, and lacks a file for another reason.
    const isOnWay = store.isIn(about.base, tip)
    const landed = isOnWay ? store.landedSince(about.base, tip) : new Map()
    for (const [path, { was, now }] of own) {
      const then = landed.get(path) ?? new Set()
      const stands = !atTip.has(path) && (isOnWay || now !== GONE)
      if (!stands && !then.has(now)) add(path, now, [was, atTip.get(path)?.was, ...then])
    }
  }
  for (const path of stillWithLead(place, open, isAnew)) open.delete(path)
  for (const [path, was] of hiddenThere(place)) add(path, null, [was])
  // Git knows one by the number of its version only, and nothing of what else lies in there.
  for (const [path, state] of store.entries(theirs)) if (isRepository(state) && !isEmpty(join(root, path))) add(path, state)
  // Every folder is looked into only where nothing cheaper says that the place stays.
  if (open.size === 0) for (const path of repositoriesIn(root)) add(path, '160000 ')
  return [...open.values()]
}

const FILES = 8
const LINES = 3
const WIDE = 110
const isText = (bytes) => !bytes.includes(0)
const linesOf = (bytes) => bytes.toString('utf8').split('\n')

function sayOne({ path, state, known }, { root, texts, why }) {
  const name = `  ${clean(path)}`
  if (why(path)) return [`${name}: its lines are not shown: ${why(path)}`]
  if (state === GONE) return [`  deleted here: ${clean(path)}`]
  if (state && isRepository(state)) return [`${name}: another git repository, and gut cannot see what is in it`]
  const bytes = state ? texts.get(shaOf(state)) : readFileSync(join(root, path))
  if (!bytes) return [`${name}: git cannot show its lines`]
  if (!isText(bytes)) return [`${name}: ${bytes.length} bytes, no text`]
  if (state && isLink(state)) return [`${name}: a link to ${clean(bytes.toString('utf8')).slice(0, WIDE)}`]
  const before = new Set(known.flatMap((sha) => (texts.has(sha) ? linesOf(texts.get(sha)) : [])))
  const own = linesOf(bytes).filter((line) => line.trim() !== '' && !before.has(line))
  if (own.length === 0) return [`${name}: no line of its own; its rights, their order or what was taken out`]
  return [`${name}:`, ...own.slice(0, LINES).map((line) => `    | ${clean(line).slice(0, WIDE)}`), ...(own.length > LINES ? [`    | and ${own.length - LINES} more`] : [])]
}

/**
 * The first files of them, each with its first lines that stand nowhere, and the names of more. What whoever asks may
 * not see is told by its name only.
 */
function showNowhere(place, open) {
  const asks = findPlace(process.cwd(), { isPast: true })
  const why = (path) => whyUnseen(asks, path, place)
  const shown = open.slice(0, FILES)
  let texts = new Map()
  try {
    texts = place.store.blobs(shown.flatMap(({ state, known }) => [...(state && state !== GONE && !isRepository(state) ? [shaOf(state)] : []), ...known]))
  } catch {
    // then the names have to do
  }
  const lines = shown.flatMap((one) => {
    try {
      return sayOne(one, { root: place.root, texts, why })
    } catch {
      return [`  ${clean(one.path)}: it cannot be read`]
    }
  })
  return [...lines, ...(open.length > FILES ? [`  and ${namesOf(open.slice(FILES).map(({ path }) => path), 20)}`] : [])].join('\n')
}

const AWAY = '\n  --anyway throws them away for good'
/**
 * Why a folder may not be dropped, or null: what in it stands nowhere, or that nobody can tell. asked: keeps what the folder
 * held, so that asking again with the same one writes nothing in it.
 */
export function whyItStays(root, asked = {}) {
  try {
    const place = openPlace(root, { isPast: true })
    // A folder of an earlier day is asked against what its own branch came to.
    const end = gitText(['--git-dir', place.about.git, 'rev-parse', '--verify', `refs/heads/${place.about.branch}^{commit}`])
    const open = standsNowhere(place, end, (asked.tree ??= place.readAnew()), true)
    if (open.length > 0) return `${open.length} files there have not landed: ${namesOf(open.map(({ path }) => path))}\n${showNowhere(place, open)}${AWAY}`
    const notes = notesIn(root).map((file) => ({ path: relative(root, file).replaceAll('\\', '/'), state: null, known: [] }))
    return notes.length > 0 ? `its helper left ${notes.length} notes: ${namesOf(notes.map(({ path }) => path))}\n${showNowhere(place, notes)}${AWAY}` : null
  } catch (error) {
    return `gut cannot tell whether all in there has landed, so it stays: ${error.message.split('\n').slice(0, 3).join(' ')}\n  --anyway throws it away for good`
  }
}
