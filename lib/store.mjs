// Versions are commits on one branch, the day branch. A place is a plain folder with its own index:
// no checkout, no worktree, no branch of its own.
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { gunzipSync, gzipSync } from 'node:zlib'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { git, gitText } from './git.mjs'
import { linkModules, unlinkModules } from './modules.mjs'
import { asideNote, forgetPlace, isGuts, knowPlace } from './places.mjs'
import { inFolder } from './says.mjs'
import { clearUp, look, markOf, takeWhole } from './take.mjs'

export const ROLES = ['lead', 'promises', 'attacker', 'builder', 'reader']
const SEES_ALL = ['lead', 'reader']

export const readJson = (file, otherwise) =>
  existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : otherwise
export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true })
  // In one step, so that nobody reads half a file and a stop leaves none.
  const making = `${file}.${process.pid}.new`
  writeFileSync(making, JSON.stringify(value, null, 1) + '\n')
  for (let n = 0; ; n++)
    try {
      return renameSync(making, file)
    } catch (error) {
      // Windows refuses for a moment while somebody reads it.
      if (n > 100 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
    }
}

/** The state of a path that git says was deleted. */
export const GONE = `000000 ${'0'.repeat(40)}`
const RAW = ['diff-tree', '-r', '-z', '--raw', '--no-renames', '--no-abbrev']
/** What git tells of changed paths: [path, { was, now }], each state 'mode sha', or GONE. Of a merge, `was` is its first parent's. */
function readRaw(text) {
  const parts = text.split('\0')
  const out = []
  for (let n = 0; n + 1 < parts.length; n += 2) {
    const sides = /^:+/.exec(parts[n])?.[0].length
    const words = parts[n].slice(sides).split(' ')
    if (!sides || words.length !== 2 * sides + 3) throw new Error(`git told of a change in words gut does not know: ${parts[n].slice(0, 80)}`)
    const state = (at) => (/^0+$/.test(words[at]) ? GONE : `${words[at]} ${words[at + sides + 1]}`)
    out.push([parts[n + 1], { was: state(0), now: state(sides) }])
  }
  return out
}
/** What landed between two versions never changes. */
const landings = new Map()

/** The store of a clone: its git folder, with gut's own notes in <git folder>/gut. */
export function openStore(gitDir) {
  const own = join(gitDir, 'gut')
  const at = (...path) => join(own, ...path)
  const home = readJson(at('home.json'))
  if (!home) throw new Error('no day branch yet: gut begin <branch> <folder>')
  const g = (args, options) => gitText(['--git-dir', gitDir, ...args], options)
  const ref = `refs/heads/${home.branch}`
  const usesFile = (commit) => at('uses', `${commit}.json`)
  const packed = (commit) => `${usesFile(commit)}.gz`
  const store = {
    gitDir,
    at,
    home,
    config: () => readJson(at('gut.json'), {}),
    head: () => g(['rev-parse', '--verify', ref]),
    short: (commit) => commit.slice(0, 9),
    /** { path: 'mode sha' } of every plain file in a version, or only of those at or below `paths`. */
    files(tree, paths = []) {
      const lines = g(['ls-tree', '-r', '-z', '--full-tree', tree, '--', ...paths]).split('\0').filter(Boolean)
      return Object.fromEntries(
        lines
          .map((line) => /^(\d+) blob (\w+)\t(.*)$/s.exec(line))
          .filter((m) => m && m[1] !== '120000')
          .map((m) => [m[3], `${m[1]} ${m[2]}`]),
      )
    },
    /** Files that differ, as { path: 'A' | 'M' | 'D' }. */
    changed(from, to) {
      const parts = g(['diff-tree', '-r', '-z', '--no-renames', '--name-status', from, to]).split('\0')
      const out = {}
      for (let i = 0; i + 1 < parts.length; i += 2) out[parts[i + 1]] = parts[i][0]
      return out
    },
    /** What differs: a Map of { was, now } by path, as readRaw gives them. Links and other repositories too. */
    states: (from, to) => new Map(readRaw(g([...RAW, from, to]))),
    /**
     * Every state that a version on the way from `base` to `tip` gave a path: a Map of Sets. Of a merge only what it made
     * itself: that one side did not have a file yet is no deletion, and what a side did, its own versions tell.
     */
    landedSince(base, tip) {
      const key = `${gitDir} ${base} ${tip}`
      if (landings.has(key)) return landings.get(key)
      const commits = g(['rev-list', `${base}..${tip}`])
      const all = new Map()
      const rows = commits === '' ? [] : readRaw(g([...RAW, '--stdin', '--root', '-c', '--no-commit-id'], { input: `${commits}\n` }))
      for (const [path, { now }] of rows) all.set(path, (all.get(path) ?? new Set()).add(now))
      landings.set(key, all)
      return all
    },
    /** All that a version has at or below `paths`: a Map of 'mode sha' by path. Links and other repositories too. */
    entries: (tree, paths = []) =>
      new Map(g(['ls-tree', '-r', '-z', '--full-tree', tree, '--', ...paths]).split('\0').filter(Boolean).map((line) => {
        const [about, path] = [line.slice(0, line.indexOf('\t')), line.slice(line.indexOf('\t') + 1)]
        const [mode, , sha] = about.split(' ')
        return [path, `${mode} ${sha}`]
      })),
    /** The bytes of these, by their number; one that is not there is left out. */
    blobs(shas) {
      const wanted = [...new Set(shas)]
      const all = wanted.length === 0 ? Buffer.alloc(0) : git(['--git-dir', gitDir, 'cat-file', '--batch'], { input: Buffer.from(wanted.map((sha) => `${sha}\n`).join('')), raw: true })
      const out = new Map()
      for (let at = 0; at < all.length; ) {
        const end = all.indexOf(10, at)
        const [, sha, size] = /^(\w+) blob (\d+)$/.exec(all.toString('utf8', at, end)) ?? []
        if (sha) out.set(sha, all.subarray(end + 1, end + 1 + Number(size)))
        at = sha ? end + 2 + Number(size) : end + 1
      }
      return out
    },
    text(tree, file) {
      const { out, code } = git(['--git-dir', gitDir, 'cat-file', 'blob', `${tree}:${file}`], { allow: [128] })
      return code === 0 ? out : null
    },
    /** The texts of many files at once: { path: text }, null where one is not there. */
    texts(tree, paths) {
      const all = git(['--git-dir', gitDir, 'cat-file', '--batch'], { input: Buffer.from(paths.map((p) => `${tree}:${p}\n`).join('')), raw: true })
      const out = {}
      let at = 0
      for (const path of paths) {
        const end = all.indexOf(10, at)
        const size = /^\w+ blob (\d+)$/.exec(all.toString('utf8', at, end))?.[1]
        out[path] = size === undefined ? null : all.toString('utf8', end + 1, end + 1 + Number(size))
        at = size === undefined ? end + 1 : end + 2 + Number(size)
      }
      return out
    },
    treeOf(tree, path) {
      const { out, code } = git(['--git-dir', gitDir, 'rev-parse', '--verify', '--quiet', `${tree}:${path}`], { allow: [1, 128] })
      return code === 0 ? out.trim() : null
    },
    patch: (from, to) => git(['--git-dir', gitDir, 'diff-tree', '-p', '--binary', '--no-renames', '--full-index', from, to]).out,
    /** The tree with a patch on top, or null when it does not fit. */
    applied(tree, patch) {
      const index = join(tmpdir(), `gut-index-${process.pid}-${Math.random().toString(36).slice(2)}`)
      const env = { GIT_INDEX_FILE: index }
      try {
        g(['read-tree', tree], { env })
        const { code } = git(['--git-dir', gitDir, 'apply', '--cached', '--whitespace=nowarn', '-'], { env, input: patch, allow: [1, 128] })
        return code === 0 ? g(['write-tree'], { env }) : null
      } finally {
        clearUp(() => rmSync(index, { force: true }))
      }
    },
    hasUses: (commit) => existsSync(packed(commit)) || existsSync(usesFile(commit)),
    /** What each test touches, as recorded for this version. That of another one is never taken for it: then no test is on record, so each is asked. */
    uses(commit, say = () => {}) {
      if (!store.hasUses(commit)) return (say(`the list of what each test touches is gone for ${store.short(commit)}: every test is asked`), {})
      return existsSync(packed(commit)) ? JSON.parse(gunzipSync(readFileSync(packed(commit)))) : readJson(usesFile(commit))
    },
    /** What waited to be built as of this version: a place that stands on an older one has older reds. */
    waiting(commit) {
      for (const c of g(['rev-list', '--first-parent', '-n', '200', commit]).split('\n'))
        if (existsSync(at('waiting', `${c}.json`))) return readJson(at('waiting', `${c}.json`))
      return readJson(at('waiting.json'), {})
    },
    saveWaiting: (commit, waiting) => {
      mkdirSync(at('waiting'), { recursive: true })
      writeFileSync(at('waiting', `${commit}.json`), JSON.stringify(waiting))
    },
    saveUses: (commit, uses) => {
      mkdirSync(at('uses'), { recursive: true })
      // Twenty megabytes for every landing, a twentieth of it packed.
      const making = `${packed(commit)}.${process.pid}`
      writeFileSync(making, gzipSync(JSON.stringify(uses), { level: 1 }))
      renameSync(making, packed(commit))
      rmSync(usesFile(commit), { force: true })
    },
    /** What each old test was last seen to touch: they are recorded now and then, not with every landing. */
    oldUses: () => (existsSync(at('old-uses.json.gz')) ? JSON.parse(gunzipSync(readFileSync(at('old-uses.json.gz')))) : {}),
    saveOldUses(uses) {
      const making = at(`old-uses.json.gz.${process.pid}`)
      writeFileSync(making, gzipSync(JSON.stringify(uses), { level: 1 }))
      renameSync(making, at('old-uses.json.gz'))
    },
    /** Packs what older versions of gut wrote plain, but for the newest: a run of theirs may still read those. */
    packUses(olderThan = 0) {
      if (!existsSync(at('uses'))) return 0
      const plain = readdirSync(at('uses')).filter((name) => /^\w+\.json$/.test(name) && Date.now() - statSync(at('uses', name)).mtimeMs >= olderThan)
      for (const name of plain) store.saveUses(name.slice(0, -5), readJson(at('uses', name)))
      return plain.length
    },
    /** A version's files in an ordinary folder. */
    writeOut(tree, folder) {
      const env = { GIT_INDEX_FILE: join(tmpdir(), `gut-out-${process.pid}-${Math.random().toString(36).slice(2)}`) }
      mkdirSync(folder, { recursive: true })
      const options = { env: { ...env, GIT_WORK_TREE: folder } }
      g(['read-tree', tree], options)
      git(['-c', 'core.autocrlf=input', '-c', 'core.longpaths=true', '--git-dir', gitDir, 'checkout-index', '-a', '-f'], { ...options, cwd: folder })
      clearUp(() => rmSync(env.GIT_INDEX_FILE, { force: true }))
    },
    /** An old version to run beside the new one. Outside every place: a builder does not read it. */
    oldFolder(commit) {
      const folder = at('old', store.short(commit))
      if (existsSync(folder)) return folder
      const making = `${folder}.${process.pid}`
      store.writeOut(commit, making)
      try {
        renameSync(making, folder)
      } catch (error) {
        if (!existsSync(folder)) throw error
        rmSync(making, { recursive: true, force: true })
      }
      return folder
    },
    /** Whether a version came after the day began. */
    landedHere: (name) =>
      git(['--git-dir', gitDir, 'merge-base', '--is-ancestor', name, home.start], { allow: [1, 128] }).code === 1,
    /** The new commit, or null when somebody landed first. Its list is there before anybody can stand on it. */
    land(tree, before, message, uses, joined = []) {
      // A joined branch is a parent too, so that joining it again brings only what is new there.
      const parents = [before, ...joined].flatMap((one) => ['-p', one])
      const commit = g(['commit-tree', tree, ...parents, '-F', '-'], { input: message })
      store.saveUses(commit, uses)
      const { code } = git(['--git-dir', gitDir, 'update-ref', ref, commit, before], { allow: [1, 128] })
      return code === 0 ? commit : null
    },
    log: (count = 30) =>
      g(['log', '--first-parent', `-n${count}`, '--date=format:%d %b %H:%M', '--format=%h  %ad  %s', ref]),
    /** Two versions put together as git does it: { tree, both }, with marks in the files of `both` where they are text. */
    merged(ours, theirs) {
      const { out, code } = git(['--git-dir', gitDir, `--attr-source=${ours}`, 'merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', ours, theirs], { allow: [1] })
      const [tree, ...both] = out.split('\0').filter(Boolean)
      return { tree, both: code === 0 ? [] : [...new Set(both)] }
    },
    isIn: (one, other) => git(['--git-dir', gitDir, 'merge-base', '--is-ancestor', one, other], { allow: [1] }).code === 0,
    /** Brings a branch of another clone on this computer here, under a name of gut's own. */
    fetch(clone, branch) {
      const own = `refs/gut/joined/${branch}`
      g(['fetch', '--quiet', '--no-tags', clone, `+refs/heads/${branch}:${own}`])
      return g(['rev-parse', '--verify', `${own}^{commit}`])
    },
    /** How many landings after `from` changed one of these paths. */
    landingsOn: (from, to, paths) => Number(g(['rev-list', '--first-parent', '--count', `${from}..${to}`, '--', ...paths])),
    byName: (name) => g(['rev-parse', '--verify', `${name}^{commit}`]),
  }
  return store
}

/** gut's store of another clone, or null where gut never worked. */
export function storeIn(clone) {
  const gitDir = gitText(['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: clone })
  return existsSync(join(gitDir, 'gut', 'home.json')) ? openStore(gitDir) : null
}

/** What gut in another clone knows of exactly this version: one near it is not good enough. */
function recordOf(clone, commit) {
  const { at } = openStore(gitText(['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: clone }))
  const names = [`uses/${commit}.json.gz`, `waiting/${commit}.json`, 'times.json', 'harmless.json']
  if (!existsSync(at(names[0]))) throw new Error(`${commit.slice(0, 9)} was never tried in ${clone}: leave out --tried-in`)
  return names.filter((name) => existsSync(at(name))).map((name) => [at(name), name])
}

/** The branch of the day, begun once in a clone. */
export function beginStore(cwd, { branch, from = 'HEAD', config, triedIn }) {
  const ask = (args) => gitText(args, { cwd })
  const gitDir = ask(['rev-parse', '--path-format=absolute', '--git-common-dir'])
  const top = ask(['rev-parse', '--path-format=absolute', '--show-toplevel'])
  if (existsSync(join(gitDir, 'gut', 'home.json')) && readJson(join(gitDir, 'gut', 'home.json')).branch === branch)
    throw new Error(`${branch} is already the day branch here`)
  if (ask(['worktree', 'list', '--porcelain']).split('\n').includes(`branch refs/heads/${branch}`))
    throw new Error(`${branch} is checked out in a folder: gut would move it under that folder's feet`)
  const start = ask(['rev-parse', '--verify', `${from}^{commit}`])
  const { code, out } = git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd, allow: [1] })
  const tried = triedIn ? recordOf(triedIn, code === 0 ? out.trim() : start) : []
  if (code !== 0) ask(['update-ref', `refs/heads/${branch}`, start, ''])
  writeJson(join(gitDir, 'gut', 'home.json'), { branch, top, start })
  if (config) copyFileSync(config, join(gitDir, 'gut', 'gut.json'))
  writeFileSync(join(gitDir, 'gut', 'ignore'), 'node_modules\n.gut\n.wrangler\n')
  for (const [from, name] of tried) {
    mkdirSync(dirname(join(gitDir, 'gut', name)), { recursive: true })
    copyFileSync(from, join(gitDir, 'gut', name))
  }
  return openStore(gitDir)
}

export function findPlace(from, options) {
  for (let at = resolve(from); ; at = dirname(at)) {
    const file = join(at, '.gut', 'place.json')
    if (existsSync(file)) return openPlace(at, options)
    if (dirname(at) === at) return null
  }
}
export const storeOf = (cwd) =>
  findPlace(cwd)?.store ??
  openStore(gitText(['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd }))

/** isPast: also a folder of an earlier day branch, to look into; nothing can land from it. */
export function openPlace(root, { isPast = false } = {}) {
  const file = join(root, '.gut', 'place.json')
  const about = readJson(file)
  if (!about) throw new Error(`${root} is not a place of gut`)
  const store = openStore(about.git)
  if (about.branch !== store.home.branch && !isPast)
    throw new Error(`this folder was made for ${about.branch}; the day branch is now ${store.home.branch}${inFolder(about.role, about.part)}, typed in ${store.home.top}`)
  const index = join(root, '.gut', 'git', 'index')
  const settings = ['-c', 'core.autocrlf=input', '-c', `core.excludesFile=${store.at('ignore')}`, '-c', 'core.longpaths=true', '-c', 'core.safecrlf=false']
  const env = { GIT_DIR: about.git, GIT_WORK_TREE: root, GIT_INDEX_FILE: index }
  const g = (args, input) => gitText([...settings, ...args], { cwd: root, env, input })
  const under = (path, folders) => folders.some((h) => path === h || path.startsWith(h + '/'))
  const hidden = (path) => under(path, about.hidden) && !under(path, about.shown)
  const place = {
    root,
    about,
    store,
    hidden,
    /** For the project's own checks, some of which ask git where they are. */
    gitEnv: env,
    save(more) {
      // A landing runs for minutes, and somebody may have brought or taken something here meanwhile.
      writeJson(file, Object.assign(about, readJson(file, about), more))
      writeFileSync(join(root, '.gut', 'git', 'HEAD'), `${about.base}\n`)
      knowPlace(store, root, about.base, false)
    },
    /** The folder as it is now, as a git tree. What is hidden here stays as it was. */
    snapshot() {
      for (let tries = 0; ; tries++)
        try {
          g(['add', '-A'])
          return g(['write-tree'])
        } catch (error) {
          if (tries === 40 || !/index\.lock/.test(error.message)) throw error
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100)
        }
    },
    /**
     * The same, and every file is read: an edit of the same length with its old time back is none to a list that is
     * believed. It begins with what the folder's own list holds, or a file that is ignored and kept all the same were lost.
     */
    readAnew() {
      const tree = place.snapshot()
      const fresh = join(tmpdir(), `gut-index-${process.pid}-${Math.random().toString(36).slice(2)}`)
      const ask = (args, input) => gitText([...settings, ...args], { cwd: root, env: { ...env, GIT_INDEX_FILE: fresh }, input })
      try {
        ask(['read-tree', tree])
        const unseen = about.hidden.length === 0 ? [] : [...store.entries(about.base, about.hidden).keys()].filter(hidden)
        if (unseen.length > 0) ask(['update-index', '-z', '--skip-worktree', '--stdin'], unseen.map((path) => `${path}\0`).join(''))
        ask(['add', '-A'])
        return ask(['write-tree'])
      } finally {
        clearUp(() => rmSync(fresh, { force: true }))
      }
    },
    /** Those of the paths whose files are not exactly as in a tree, each read now. What is hidden here is none of them. */
    notAs(tree, paths) {
      const there = store.files(tree)
      const isFile = (path) => lstatSync(join(root, path), { throwIfNoEntry: false })?.isFile() === true
      return paths.filter((path) => !hidden(path) && (isFile(path) ? g(['hash-object', '--', path]) : undefined) !== there[path]?.split(' ')[1])
    },
    /** Puts files on disk as they are in a tree; a file that is not in the tree is removed. */
    put(tree, paths) {
      const there = store.files(tree)
      const rows = paths.map((p) => (there[p] ? `${there[p]} 0\t${p}` : `0 ${'0'.repeat(40)}\t${p}`))
      if (rows.length === 0) return
      g(['update-index', '--index-info'], rows.join('\n') + '\n')
      const unseen = paths.filter((p) => hidden(p) && there[p])
      if (unseen.length > 0) g(['update-index', '--skip-worktree', '--stdin'], unseen.join('\n') + '\n')
      const seen = paths.filter((p) => !hidden(p))
      const come = seen.filter((p) => there[p])
      if (come.length > 0) g(['checkout-index', '-f', '-u', '--stdin'], come.join('\n') + '\n')
      for (const p of seen) if (!there[p]) rmSync(join(root, p), { force: true })
    },
    fill(tree) {
      g(['read-tree', tree])
      const unseen = Object.keys(store.files(tree)).filter(hidden)
      if (unseen.length > 0) g(['update-index', '--skip-worktree', '--stdin'], unseen.join('\n') + '\n')
      g(['checkout-index', '-a', '-u', '-f'])
    },
    /** Brings in what others landed. Both sides in one file: joined where git can, named where not. */
    /** With isMarked a file both sides changed in the same lines gets both, with marks, for the hand that puts them together. */
    take(isMarked = false) {
      const head = store.head()
      if (head === about.base) return { head, came: [], both: [] }
      const was = place.snapshot()
      const mine = store.changed(about.base, was)
      const theirs = store.changed(about.base, head)
      // The same file on both sides is nothing to put together, also when neither had it before.
      const [here, there] = [store.files(was), store.files(head)]
      const isSame = (p) => here[p] === there[p]
      const both = Object.keys(theirs).filter((p) => mine[p] && !hidden(p) && !isSame(p))
      const joined = []
      const apart = []
      const toMend = []
      for (const path of both) {
        const text = join3(store, place, path, about.base, head, g)
        const marked = text === null && isMarked ? join3(store, place, path, about.base, head, g, true) : null
        if (text === null && marked === null) apart.push(path)
        else joined.push([path, text ?? marked])
        if (marked !== null) toMend.push(path)
      }
      if (apart.length > 0) return { head, came: [], both: apart }
      const came = Object.keys(theirs).filter((p) => !mine[p] || hidden(p))
      // Written by somebody while this was worked out: looked at again, or it would be written over.
      if (place.snapshot() !== was) return place.take(isMarked)
      place.put(head, came)
      for (const [path, text] of joined) writeFileSync(join(root, path), text)
      place.save({ base: head, marked: [...(about.marked ?? []), ...toMend] })
      return { head, came: [...came.filter((p) => !hidden(p)), ...joined.map(([p]) => p)], both: [], toMend }
    },
    /** The files that still hold the marks of a take. */
    stillMarked() {
      return (about.marked ?? []).filter((path) => existsSync(join(root, path)) && /^(<{7}|>{7}) /m.test(readFileSync(join(root, path), 'utf8')))
    },
    /** What was done in another place since it was made, or since it was last brought: joined into this one. */
    bring(other) {
      const theirs = other.snapshot()
      const from = about.brought?.[other.root] ?? other.about.base
      const came = []
      const both = []
      for (const [path, how] of Object.entries(store.changed(from, theirs))) {
        const [was, now] = [store.text(from, path), store.text(theirs, path)]
        const file = join(root, path)
        const mine = existsSync(file) ? readFileSync(file, 'utf8').replaceAll('\r\n', '\n') : null
        if (mine === now) continue
        if ([mine, now].some((text) => text?.includes('\0'))) {
          both.push(path)
          continue
        }
        if (mine === was) {
          if (how === 'D') rmSync(file, { force: true })
          else {
            mkdirSync(dirname(file), { recursive: true })
            writeFileSync(file, now)
          }
          came.push(path)
          continue
        }
        const text = join3(store, place, path, from, theirs, g)
        if (text !== null) writeFileSync(file, text)
        else if (mine !== null && was !== null && now !== null) writeFileSync(file, join3(store, place, path, from, theirs, g, true))
        ;(text === null ? both : came).push(path)
      }
      place.save({ brought: { ...about.brought, [other.root]: theirs } })
      return { came, both }
    },
  }
  return place
}

function join3(store, place, path, base, head, g, isMarked = false) {
  const texts = { base: store.text(base, path), head: store.text(head, path) }
  const here = join(place.root, path)
  if (texts.base === null || texts.head === null || !existsSync(here)) return null
  const mine = readFileSync(here, 'utf8').replaceAll('\r\n', '\n')
  if (mine === texts.head) return mine
  const folder = join(place.root, '.gut', 'join')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'mine'), mine)
  for (const side of ['base', 'head']) writeFileSync(join(folder, side), texts[side])
  const union = /: merge: union$/.test(g(['check-attr', 'merge', '--', path]))
  const args = ['merge-file', '-p', '-q', ...(union ? ['--union'] : []), 'mine', 'base', 'head']
  const run = git(args, { cwd: folder, allow: Array.from({ length: 255 }, (_, i) => i + 1) })
  return run.code === 0 || isMarked ? run.out : null
}

/** A new folder with the newest version in it, for one agent in one role. */
export function makePlace(store, to, role, { part = null, tree, see = SEES_ALL.includes(role), isCopy = false } = {}) {
  const root = resolve(to)
  if (existsSync(root) && readdirSync(root).length > 0) throw new Error(`${root} is not empty`)
  const base = store.head()
  const hidden = see ? [] : (store.config().hidden ?? [])
  mkdirSync(join(root, '.gut', 'own'), { recursive: true })
  writeFileSync(join(root, '.gut', '.gitignore'), '*\n')
  // What a linked worktree is to git, told to nobody else: tests that ask git what belongs to the project get
  // an answer. Only who sees everything has it: through git the old code and the hidden tests can be read.
  const view = join(root, '.gut', 'git')
  mkdirSync(view)
  writeFileSync(join(view, 'HEAD'), `${base}\n`)
  writeFileSync(join(view, 'commondir'), `${store.gitDir}\n`)
  if (see) writeFileSync(join(root, '.git'), `gitdir: ${view.replaceAll('\\', '/')}\n`)
  writeJson(join(root, '.gut', 'place.json'), { git: store.gitDir, base, role, part, hidden, branch: store.home.branch, shown: [store.config().promises ?? 'promises', ...(store.config().shown ?? [])] })
  const place = openPlace(root)
  if (!isCopy) knowPlace(store, root, base)
  place.fill(tree ?? base)
  // What is newer than this was written by somebody: see lastChange in places.mjs.
  writeFileSync(join(root, '.gut', 'made'), '')
  linkModules(store.home.top, root)
  const types = store.at('types.tsbuildinfo')
  if (existsSync(types)) copyFileSync(types, join(root, '.gut', 'types.tsbuildinfo'))
  return place
}

/**
 * A landing asks its questions in a copy of the folder, so whoever works there can go on. It is kept between landings:
 * only what differs is written again. `packages` tells an install apart, whose links the copy has to make anew.
 */
export function copyOf(place, tree, packages) {
  const { store, about } = place
  const root = copyRoot(place)
  const note = join(root, '.gut', 'copy-of.json')
  const isWhole = existsSync(join(root, '.gut', 'place.json')) && JSON.stringify(readJson(note)?.packages) === JSON.stringify(packages)
  if (isWhole) {
    try {
      const copy = openPlace(root)
      // Nobody else works in a copy: a lock there was left by a landing that was stopped.
      rmSync(join(root, '.gut', 'git', 'index.lock'), { force: true })
      copy.put(tree, Object.keys(store.changed(copy.snapshot(), tree)))
      copy.save({ base: about.base })
      if (copy.snapshot() === tree) return copy
    } catch {
      // Whatever is wrong with it, a new one is made.
    }
  }
  dropCopy(root)
  const copy = makePlace(store, root, about.role, { part: about.part, tree, isCopy: true })
  copy.save({ base: about.base })
  if (copy.snapshot() !== tree) throw new Error('the copy for this landing is not the same as the folder')
  writeJson(note, { packages })
  return copy
}
/** Also a half-made or broken one. Its links go first: nothing behind them may be deleted. */
function dropCopy(root) {
  if (!existsSync(root)) return
  unlinkModules(root)
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
}

export const copyRoot = (place) => join(place.root, '.gut', 'copy')

/** One word for what a place holds, asked before anybody looks whether it may go; dropPlace takes nothing else than this. */
export function markPlace(root) {
  if (!existsSync(join(root, '.gut', 'place.json'))) throw new Error(`${basename(root)} is not a place of gut`)
  const seen = look(root)
  if (seen.get('').kind !== 'folder') throw new Error(`${root} is only a link: name the folder it leads to`)
  return markOf(seen, isGuts)
}

/** Takes a place away, whole or not at all, as takeWhole says; 'changed', when it does not hold what `mark` stands for. */
export function dropPlace(root, mark = markPlace(root), isPatient = true) {
  const { git: gitDir } = readJson(join(root, '.gut', 'place.json'))
  const store = existsSync(join(gitDir, 'gut', 'home.json')) ? openStore(gitDir) : null
  // Its own note goes last, so that what is left of it can still be dropped.
  const last = ['', '.gut', join('.gut', 'place.json')]
  const how = takeWhole(root, (seen) => markOf(seen, isGuts) === mark, { last, isPatient, note: store ? asideNote(store) : undefined })
  if (how === 'gone' && store) forgetPlace(store, root)
  return how
}

export const typescriptOf = (root, folder) =>
  createRequire(join(root, folder, 'package.json'))('typescript')
