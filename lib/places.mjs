// The folders of one day branch: who has them, how old they are, and what in them has not landed.
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readdirSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { gitText } from './git.mjs'
import { commonOf, handedTo } from './handed.mjs'
import { hiddenThere, standsNowhere, whyItStays } from './nowhere.mjs'
import { isIn } from './project.mjs'
import { dropPlace, markPlace, openPlace, readJson, writeJson } from './store.mjs'
import { isAtWork, putBack } from './take.mjs'

const fileFor = (root) => `${createHash('sha1').update(resolve(root).toLowerCase()).digest('hex').slice(0, 16)}.json`
const noteOf = (store, root) => store.at('places', fileFor(root))

/** Kept outside the folder, so that it is found from every other one, with the version the folder stands on. isNew: also of one nobody knew. */
export function knowPlace(store, root, base, isNew = true) {
  const was = readJson(noteOf(store, root), null)
  if (was ? was.base !== base : isNew) writeJson(noteOf(store, root), { since: new Date().toISOString(), ...was, root: resolve(root), base })
}
export const forgetPlace = (store, root) => rmSync(noteOf(store, root), { force: true })

const HOUR = 3600e3
const notesFrom = (folder) => (existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.json')).map((name) => join(folder, name)) : [])
/** What is written down of each folder. One that is not there may only be away for a while: its note says since when (gone), and stays for seven days. */
function knownPlaces(store) {
  return notesFrom(store.at('places')).flatMap((file) => {
    const { gone, ...note } = readJson(file, {})
    if (!note.root) return []
    if (existsSync(join(note.root, '.gut', 'place.json'))) {
      if (gone) writeJson(file, note)
      return [note]
    }
    if (gone && Date.now() - gone > 7 * 24 * HOUR) return (rmSync(file, { force: true }), [])
    const away = { ...note, gone: gone ?? Date.now() }
    if (!gone) writeJson(file, away)
    return [away]
  })
}

/** Every folder that may be a place: those written down, and older ones beside them. One known by two names is one. */
function rootsOf(store, known = knownPlaces(store)) {
  const roots = known.map(({ root }) => root)
  const beside = [...new Set([store.home.top, ...roots].map((root) => dirname(root)))].flatMap((top) =>
    existsSync(top) ? readdirSync(top, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => join(top, entry.name)) : [],
  )
  return [...new Map([...beside, ...roots].map((root) => [real(root).toLowerCase(), resolve(root)])).values()].sort()
}

/** Every folder of this day branch. */
export function placesOf(store, only = null) {
  return (only ? [only] : rootsOf(store)).flatMap((root) => {
    if (!existsSync(join(root, '.gut', 'place.json'))) return []
    try {
      const place = openPlace(root)
      return resolve(place.about.git) === resolve(store.gitDir) ? [place] : []
    } catch {
      return [] // made for another day branch, or its note is broken: nobody touches it
    }
  })
}

const real = (path) => {
  try {
    return realpathSync.native(path)
  } catch {
    return resolve(path)
  }
}
/**
 * The versions that the folders of this clone stand on, those of an earlier day branch too, and those of folders that are
 * away, where their note says so. Throws when a folder that is there cannot be asked.
 */
export function basesOf(store, more = []) {
  const known = knownPlaces(store)
  const there = [...new Set([...rootsOf(store, known), ...more.map((root) => resolve(root))])].flatMap((root) => {
    const about = readJson(join(root, '.gut', 'place.json'), null)
    return about && real(about.git) === real(store.gitDir) ? [about.base] : []
  })
  return [...there, ...known.filter(({ gone, base }) => gone && base).map(({ base }) => base)]
}

/** What was changed in the other folder since both last had it in common, and does not stand like that in `tree`, its paths. Whether it may go is another question: nowhere.mjs. */
function notIn(place, other, theirs, tree) {
  const { store } = place
  const own = Object.keys(store.changed(commonOf(place, other), theirs))
  const differs = own.length === 0 ? {} : store.changed(tree, theirs)
  return [...own.filter((path) => path in differs), ...hiddenThere(other).map(([path]) => path)]
}

/** The names a file gives to its promises and groups, and whatever else is called with words first. */
const namesIn = (text) => [...(text ?? '').matchAll(/\(\s*(['"`])((?:\\.|(?!\1).)+)\1\s*,/g)].map(([, , name]) => name)

/**
 * An older draft: it landed in exactly this form since the folder began, or the landing changes the file, later than
 * the other folder did, and holds every name that was written there.
 */
function isOlder(place, other, path, { tree, theirs, changed }) {
  const { store } = place
  const { base } = other.about
  if (store.landedSince(base, store.head()).get(path)?.has(store.entries(theirs, [path]).get(path))) return true
  const [here, there] = [place, other].map(({ root }) => lstatSync(join(root, path), { throwIfNoEntry: false })?.mtimeMs)
  if (!changed[path] || !(here > there)) return false
  const [was, now] = [base, tree].map((one) => store.text(one, path) ?? '')
  return namesIn(store.text(theirs, path)).every((name) => now.includes(name) || was.includes(name))
}

/**
 * Promises of these parts that stand in another folder and not in what is about to land: [{ root, role, files, older }],
 * the older drafts apart. What was brought from there and changed since here is no news, nor what was handed there.
 */
export function leftBehind(place, project, tree, parts, changed) {
  const { store } = place
  const folders = parts.flatMap((name) => project.part(name).promises)
  if (folders.length === 0) return []
  return placesOf(store).flatMap((other) => {
    if (other.root === place.root || !['promises', 'attacker'].includes(other.about.role)) return []
    const theirs = other.snapshot()
    const files = notIn(place, other, theirs, tree).filter((path) => folders.some((folder) => isIn(path, folder)))
    if (files.length === 0) return []
    const older = files.filter((path) => isOlder(place, other, path, { tree, theirs, changed }))
    return [{ root: other.root, role: other.about.role, files: files.filter((path) => !older.includes(path)), older }]
  })
}

/** What a helper wrote down for itself: it never lands, so nothing else knows of it. */
export function notesIn(root) {
  const own = join(root, '.gut', 'own')
  return existsSync(own) ? readdirSync(own, { recursive: true, withFileTypes: true }).filter((entry) => !entry.isDirectory()).map((entry) => join(entry.parentPath, entry.name)) : []
}

/** Every command of gut in a folder says that somebody is there. */
export const usePlace = (root) => writeFileSync(join(root, '.gut', 'used'), '')

const timeOf = (...path) => statSync(join(...path), { throwIfNoEntry: false })?.mtimeMs ?? 0
/** When gut was last asked there. Looking only is somebody at work too. */
const lastAsked = (root) => Math.max(...['used', 'reds.txt', 'green.json', join('git', 'index')].map((name) => timeOf(root, '.gut', name)))

/** What gut writes down for itself in a place. Not the notes of its helper, nor that it is a place. */
export function isGuts(name) {
  const [top, next] = name.split(sep)
  return top === '.gut' && next !== 'own' && next !== 'place.json'
}

/**
 * When somebody last changed something there, by what git and the notes say: quick, and never later than it was. isDeep: by
 * every file, those that git leaves out or that were put back too, but for installed packages and places inside this one.
 * What gut wrote when it made the folder is no news, unless it was changed since. A folder of an older gut does not say
 * when that was, so there the newest file counts.
 */
function lastChange(root, changed, isDeep) {
  let last = Math.max(...[join(root, '.gut', 'place.json'), ...notesIn(root), ...changed.map((path) => join(root, path))].map((file) => timeOf(file)))
  const made = timeOf(root, '.gut', 'made')
  const walk = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== '.gut') walk(path)
      } else if (entry.isFile()) {
        const at = timeOf(path)
        if (at > made) last = Math.max(last, at)
      }
    }
  }
  if (isDeep) walk(root)
  return last
}
const ago = (ms) => (ms < HOUR ? `${Math.round(ms / 60_000)} min` : ms < 48 * HOUR ? `${Math.round(ms / HOUR)} h` : `${Math.round(ms / 24 / HOUR)} days`)

export function tellPlaces(store, projectOf, only = null) {
  const now = Date.now()
  const head = store.head()
  let project = null
  const behind = {}
  return placesOf(store, only).map((place) => {
    const { root, about } = place
    // Asked before the snapshot, which touches the folder's own list; looking from outside is no use, so that gets its time back.
    const quiet = now - lastAsked(root)
    const list = join(root, '.gut', 'git', 'index')
    const listed = new Date(timeOf(list))
    const notes = notesIn(root)
    let open, idle, canGo
    try {
      const theirs = place.snapshot()
      open = standsNowhere(place, head, theirs).map(({ path }) => path)
      // Every file is looked at only where nothing cheaper says that the folder stays.
      canGo = open.length === 0 && notes.length === 0 && about.role !== 'lead' && quiet > HOUR
      idle = now - lastChange(root, [...Object.keys(store.changed(about.base, theirs)), ...open], canGo)
      canGo &&= idle > HOUR
      // And read only where nothing but its texts could keep it.
      if (canGo) {
        open = standsNowhere(place, head, place.readAnew(), true).map(({ path }) => path)
        canGo = open.length === 0
      }
    } catch (error) {
      return { root, canGo: false, open: [], text: `${about.role}${about.part ? ` of ${about.part}` : ''}: gut cannot tell what it holds, so it stays: ${error.message.split('\n')[0]}` }
    } finally {
      if (existsSync(list)) utimesSync(list, listed, listed)
    }
    project ??= projectOf(place, head)
    const promises = open.filter((path) => project.isPromise(path)).length
    behind[about.base] ??= Number(gitText(['--git-dir', store.gitDir, 'rev-list', '--first-parent', '--count', `${about.base}..${head}`]))
    const holds = open.length === 0 ? 'nothing that has not landed' : `${open.length} files that have not landed${promises > 0 ? `, ${promises} of them promises` : ''}`
    return { root, canGo, open, text: `${about.role}${about.part ? ` of ${about.part}` : ''}, ${behind[about.base]} landings behind, last used ${ago(idle)} ago: ${holds}${notes.length > 0 ? `; ${notes.length} notes of its helper in .gut/own` : ''}` }
  })
}

const isInside = (path, root) => {
  const way = relative(real(root), real(path))
  return way === '' || (way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way))
}

/** Written down before a folder is set aside, so that the next command finds it when this one is stopped. */
export function asideNote(store) {
  const file = store.at('aside', `${process.pid}-${Date.now().toString(36)}.json`)
  return (about) => (about ? writeJson(file, about) : rmSync(file, { force: true }))
}

/** Before every command: a folder that one which was stopped had set aside comes back whole. One it had begun to take away is told, and stays. */
export function putBackAside(store, say) {
  for (const note of notesFrom(store.at('aside')))
    try {
      const { root, away, isTaking } = readJson(note)
      if (isAtWork(away)) continue
      if (isTaking && existsSync(join(away, '.gut', 'place.json'))) {
        say(`${root} was dropped, and the command that took it away was stopped: a part of it is left in ${away}. gut drop that with --anyway`)
        continue
      }
      if (!isTaking) putBack(away, root, 0)
      rmSync(note, { force: true })
    } catch (error) {
      // Without its note another command was quicker, and it is done.
      if (existsSync(note)) say(error.message)
    }
}

/**
 * Drops a folder when nothing in it stands nowhere: { why } it stays, or { how } it went. Asked again once it is aside: of
 * two that hold each other's last copy, the second to be set aside no longer finds the first one in its place, and stays.
 */
export function dropIfKept(root, mark, isPatient = true) {
  const asked = {}
  const why = whyItStays(root, asked)
  return why ? { why } : { how: dropPlace(root, mark, isPatient, (away) => whyItStays(away, asked) === null) }
}

/** Notes of this very command: nothing is free yet. */
const justHeld = new Set()
/** A folder that was dropped while some program held it: it goes later, as it was then or not at all. The time of the note is that of the last try: none yet. */
export function noteHeld(store, root, mark, anyway) {
  const note = store.at('held', fileFor(root))
  writeJson(note, { root: resolve(root), mark, anyway, at: Date.now() })
  utimesSync(note, 0, 0)
  justHeld.add(note)
}

const HELD_AGAIN = Number(process.env.GUT_HELD_AGAIN ?? 10 * 60e3)
/** After every command: what was noted and is free now goes; what somebody wrote to since stays, and its note goes. GUT_HELD_AGAIN: milliseconds between two tries. */
export function takeHeld(store, say) {
  const here = process.cwd()
  for (const note of notesFrom(store.at('held')))
    try {
      if (justHeld.has(note) || Date.now() - timeOf(note) < HELD_AGAIN) continue
      const { root, mark, anyway, at } = readJson(note)
      const used = timeOf(root, '.gut', 'used')
      // Somebody is in there again.
      if (isInside(here, root) || (used > at && Date.now() - used < HOUR)) continue
      utimesSync(note, new Date(), new Date())
      // Looked at before it is moved: one that somebody works in again stays where it is.
      // What landed stays landed, but what was handed may be gone by now where it came from.
      const drop = () => (anyway || !handedTo({ root }) ? dropPlace(root, mark, false) : dropIfKept(root, mark, false).how)
      if (markPlace(root) === mark && drop() === 'held') continue
      rmSync(note, { force: true })
    } catch (error) {
      // gone already, another thing by now, or not to be read: it is never taken by this note
      if (error.away) say(error.message)
      rmSync(note, { force: true })
    }
}
