// What the lead handed to a folder, and what two folders last had in common: the one place that knows. Everything else a
// folder holds beside its version is its own. Written down in the folder's place.json: handed: { from, made, tree }: the one
// folder that hands it things, and its version with every file as it was handed, until a landing touches that file.
import { realpathSync } from 'node:fs'
import { join } from 'node:path'
import { GONE, readJson } from './store.mjs'

/** Read anew each time: the lead may have handed something while a command runs here. */
export const handedTo = ({ root }) => readJson(join(root, '.gut', 'place.json'))?.handed
/** What a folder began with, as a tree: its version, and on it what was handed. What differs from this is its own. */
export const groundOf = (place) => handedTo(place)?.tree ?? place.about.base
/** What was handed and has not landed: a Map of { was, now } by path. */
export const handedIn = (place) => place.store.states(place.about.base, groundOf(place))
/** What was changed in the folder on top of that, as store.changed gives it. */
export const ownIn = (place, tree) => place.store.changed(groundOf(place), tree)

/** The same note once the folder stands on `head`: what landed meanwhile is handed no longer. */
export function handedAt(place, head) {
  const handed = handedTo(place)
  if (!handed) return undefined
  const landed = place.store.touched(place.about.base, head)
  const still = [...handedIn(place)].filter(([path]) => !landed.has(path)).map(([path, { now }]) => [path, now])
  return { ...handed, tree: place.store.withStates(head, still) }
}

const keyOf = (other) => realpathSync(other.root)
/** The note of a folder that is handed things by another one than this; a new folder under an old name is another one. */
export function otherGiver(place, other) {
  const handed = handedTo(other)
  return handed && (handed.from !== keyOf(place) || handed.made !== place.about.made) ? handed : null
}
/** What this folder wrote down of the other: { tree, base, made, byHand }. A new folder under an old name is another one. */
function metWith(place, other) {
  const met = place.about.brought?.[keyOf(other)]
  const one = typeof met === 'string' ? { tree: met } : met // an older gut wrote only the tree
  return one?.made === other.about.made ? one : undefined
}
/**
 * What both last had in common, as a tree: whatever differs from it was changed on one side since. What landed there since
 * is no news from there.
 */
export function commonOf(place, other) {
  const { store } = place
  const [met, ground] = [metWith(place, other), groundOf(other)]
  if (!met) return ground
  if (!met.base || met.base === other.about.base) return met.tree
  const began = store.entries(ground)
  return store.withStates(met.tree, [...store.touched(met.base, other.about.base)].map((path) => [path, began.get(path) ?? GONE]))
}
/** What a bring left for a hand and nobody has changed here since. here: the entries of this folder. */
export function leftByHand(place, other, here) {
  const byHand = metWith(place, other)?.byHand ?? {}
  return Object.keys(byHand).filter((path) => byHand[path] === (here.get(path) ?? GONE))
}
/** byHand: paths that wait for a hand here, with what the folder holds of them now. */
export function meetNow(place, other, tree, byHand, here) {
  const { base, made } = other.about
  const met = { tree, base, made, byHand: Object.fromEntries(byHand.map((path) => [path, here.get(path) ?? GONE])) }
  place.save(({ brought }) => ({ brought: { ...brought, [keyOf(other)]: met } }))
}
