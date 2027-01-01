// What a role may see of what others wrote: the one place that decides it. Every command that shows lines asks here first.
import { isIn, openProject } from './project.mjs'

/** asks: the place somebody types in, null outside of all. Whoever stands in the clone itself has everything at hand. */
export const mayLookInto = (asks, of) => !asks || asks.root === of.root || asks.about.role === 'lead'

/** Of what the lead hands on: whether a path stays out of that folder, as hidden there or as code it has without its insides. */
export function keptFrom(of) {
  const { emptied, part } = of.about
  const inside = emptied ? openProject('', of.store.config(), {}).part(part).code : []
  return (path) => of.hidden(path) || inside.some((folder) => isIn(path, folder))
}

/**
 * Why the lines of this path are not for whoever asks, or null. of: the place whose folder they lie in, null for a version
 * that is kept. The path is told all the same.
 */
export function whyUnseen(asks, path, of = null) {
  if (of && asks?.root !== of.root && isIn(path, '.gut/own')) return "another helper's notes"
  if (asks?.hidden(path)) return 'hidden from your role'
  if (of?.hidden(path)) return 'hidden tests, which are not shown here to anybody'
  return of && !mayLookInto(asks, of) ? 'only the lead looks into other folders' : null
}
