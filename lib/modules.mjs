// node_modules of a place: links to the clone's, but the project's own packages come from the place itself.
import { existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, rmdirSync, rmSync, symlinkSync, unlinkSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const SKIP = new Set(['.git', '.gut', '.claude'])

export function moduleFolders(top, depth = 4) {
  const found = []
  const walk = (folder, left) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name === 'node_modules') found.push(relative(top, join(folder, entry.name)))
      else if (entry.isDirectory() && left > 1 && !SKIP.has(entry.name)) walk(join(folder, entry.name), left - 1)
    }
  }
  walk(top, depth)
  return found
}

const link = (target, path) => symlinkSync(target, path, 'junction')

export function linkModules(top, root) {
  const realTop = realpathSync(top)
  /** Where one of the project's own packages lies inside the clone, or null for a package from outside. */
  const own = (real) => {
    const inside = relative(realTop, real)
    return inside.startsWith('..') || inside.split(sep).includes('node_modules') || /^[a-zA-Z]:/.test(inside) ? null : inside
  }
  for (const short of moduleFolders(top)) {
    const from = join(top, short)
    const to = join(root, short)
    if (!existsSync(join(to, '..')) || existsSync(to)) continue
    const entries = readdirSync(from).flatMap((name) =>
      name.startsWith('@') ? readdirSync(join(from, name)).map((n) => join(name, n)) : [name],
    )
    const packages = entries.filter((e) => !e.startsWith('.vite') && e !== '.bin' && lstatSync(join(from, e)).isSymbolicLink())
    if (!packages.some((e) => own(realpathSync(join(from, e))) !== null)) {
      link(realpathSync(from), to)
      continue
    }
    mkdirSync(to)
    for (const entry of entries) {
      if (entry.startsWith('.vite') || entry === '.bin') continue
      const real = realpathSync(join(from, entry))
      if (!lstatSync(real).isDirectory()) continue
      const mine = own(real)
      const path = join(to, entry)
      mkdirSync(join(path, '..'), { recursive: true })
      link(mine === null ? real : join(root, mine), path)
    }
  }
}

/** Takes the links away one by one, so that nothing behind them can be deleted. */
export function unlinkModules(root) {
  const clear = (folder) => {
    for (const entry of readdirSync(folder)) {
      const path = join(folder, entry)
      const about = lstatSync(path)
      if (about.isSymbolicLink()) removeLink(path)
      else if (about.isDirectory() && entry.startsWith('@')) clear(path)
    }
  }
  for (const short of moduleFolders(root)) {
    const path = join(root, short)
    if (lstatSync(path).isSymbolicLink()) removeLink(path)
    else clear(path)
  }
}

function removeLink(path) {
  try {
    unlinkSync(path)
  } catch {
    if (process.platform === 'win32') rmdirSync(path)
    else rmSync(path)
  }
}
