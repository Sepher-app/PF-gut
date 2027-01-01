import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, posix, relative, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { noteAsked } from './asked.mjs'
import { runBeside } from './beside.mjs'
import { askAll, checkTypes, ownChecks, rulesAfter, runFaults, runNode, runTests, sayLeftOut, sayWaited, TIMES, waitKey } from './checks.mjs'
import { writeBrief } from './brief.mjs'
import { askEach } from './each.mjs'
import { askFar, farFiles, greenAway, owed, sayOwed } from './far.mjs'
import { groundOf, handedAt, handedIn, ownIn } from './handed.mjs'
import { dropGreens, endAnswers, greenIn, keepGreens, likelyFirst, noteAnswers, recordAfter, redSince, stillGreenFiles, together } from './greens.mjs'
import { sayOldTests, touchedOldTests } from './old-tests.mjs'
import { askNight, dayBegins, nightBehind, startNight, tellNight } from './night.mjs'
import { gitText } from './git.mjs'
import { endPause, lives, pause, pauseWords } from './hold.mjs'
import { openNotes, stateOf } from './notes.mjs'
import { neverRed, noteReds, unlooked } from './seen.mjs'
import { pick } from './pick.mjs'
import { mendChecks } from './mend.mjs'
import { dropIfKept, knowPlace, leftBehind, noteHeld, putBackAside, takeHeld, tellPlaces, usePlace } from './places.mjs'
import { isIn, openProject, sayUnknown } from './project.mjs'
import { openRemote } from './remote.mjs'
import { NOTHING, clean, during, inFolder, isSilent, keepTalking, namesOf, print, reachesMost, sayLong, saySlowest, sayWaiting, timesOf, write } from './says.mjs'
import { mayLookInto, whyUnseen } from './sees.mjs'
import { sweepNow, watchTemp } from './sweep.mjs'
import { beginHere, withSlot } from './slots.mjs'
import { clearUp } from './take.mjs'
import { ROLES, beginStore, copyOf, copyRoot, dropPlace, findPlace, makePlace, markPlace, openPlace, openStore, readJson, storeIn, storeOf, writeJson } from './store.mjs'
import { namesUsedOutside, stub, workedOutTypes } from './stubs.mjs'
import { usedWords } from './used.mjs'
import { openWrongs, putRight, wrongIn } from './wrongs.mjs'

const HELP = `gut <command>

every day
  try [part] [--order <n>]      is this folder right? everything the change reaches; with a part: all of it. Try and land ask a promise that only ran out of time once
                                more, alone, and put right what a check finds where the settings say how (mend)
                                where landings leave other parts to the night (trains): the own part, all of it; --reach: whatever the change reaches
  quick <file> ... [--only "<name>"] [--late <minutes>] [--order <n>]   a few promise files while you build, in places of their own, and the project's own checks (lint, format) of what this folder changed; notes nothing; --late: a slow file gets longer than 4 minutes; what it left out stands at the end;
                                --order: the same order as the red run that named it
                                --busy: three times beside a load on every processor, all three green: for a promise that hangs on time
  diff                          what you changed in this folder, and apart from it what was handed to you; the lead: gut diff <folder> [--full], also the lines
  old [part of a file name ...]   who sees the old tests: those that touch what this folder changed, run here; --record: put 100 more of them on
                                record (--most <n>), so that landings know which functions each one runs
  each [--again]                every part's promises once, one part after the other; goes on after a red, and after a stop
                                where it was; --again: from the start
  land "<why>"                  take what others landed, try, land; a red quick check ends it before any promise runs, also one the settings
                                leave to landings alone ("when": "land"); a builder adds --guesses "<...>" or --no-guesses
  land "<why>" --until-built "<why red>"   who writes promises: those of the part that today's code breaks land too,
                                and wait; the part's builder lands only when they are green
  land "<why>" --opens <part>   the lead: this landing may change the locked promises of that part (or a,b); locked again as it lands, and still locked when it does not
  land ... --again              a red on exactly these files is not asked twice: its red files first, and the rest only when those are green now; --again asks everything
  far [file ...]                the promises that should have run on the other system and did not, asked there now; with files: these promise files,
                                as this folder is now, and a landing of exactly that does not ask there again what was green
  take [--marked]               only take what others landed; --marked: lines both sides changed come with marks, to put together by hand
  status [part]                 a line for each part: how much is done, and what to type next; with a part: each step of it; --waiting: each promise that is red on purpose, why and since when
  log                           what landed

promises and attack
  lock <part>                   from now on its promises may not change
  unlock <part>                 the lead: they may again
  wrong "<what is wrong>"       keep this folder's wrong version, put the right code back; --instead-of <n>: number n, made again as it no longer fits
  wrongs [part] [--again]       show the open wrong versions to the promises; --again: also those noticed on an older version
  harmless <part> <number|fault key> "<why>"   nobody could ever notice this one
  found "<who is hurt>"         the reader's new test: must be red here; kept for the lead
  read "<what you found>"       the reader is done with this part, as their place has it; --at <version>: as that version has it

the lead
  begin <branch> <folder> [--from <version>] [--with <gut.json>] [--tried-in <clone>]   start a day branch and the lead's folder;
                                --tried-in: gut in that clone tried exactly this version, so its record is taken and nothing is asked twice
  settings <gut.json>           new settings for this day branch; try, land and status tell when that file was changed since
  part <file|folder> <part> [--new]   one more file or folder for a part, in the settings at work and in their file; --new: a part that is not there yet
  place <folder> <role> [part] [--empty] [--with-mine]   a folder for one agent: ${ROLES.join(', ')}; --empty: names without code; --with-mine: with what
                                your folder holds and has not landed; the page the helper reads first is written into it
  hand <folder>                 what changed in your folder since, into one that is there; what both changed in one place stays there as it is
  night                         every promise of what has landed, asked now in a folder of its own, where the settings say (nightOn); names whose
                                landing broke what; goes on where one of the same version was stopped. With night: true in the settings it starts by
                                itself once a day after 01:00, on the other system alone, and the lead's next command tells its answer. After
                                the promises it asks the old tests there that what landed touches (100 at most): a line of their own
  bring <folder>                join what an agent did in that folder into yours; again: only what they did since; never the promises a builder changed
  join <branch> [--from <clone>]   another branch into yours, both sides of every file, with what waits there; the landing after it asks all that
                                either side reaches, and joining it again brings only what is new; --off: take it out again before it landed
  places [--clear]              every folder: whose, how old, what in it has not landed; --clear takes away those that hold nothing new
  drop <folder> [--anyway]      take a folder away once all in it has landed, also when it went further since, or is as it was handed and stands the
                                same in the folder it came from; what stands nowhere is shown and keeps it; --anyway: also with that; one that a program holds stays whole and goes
                                after a later command, unless something was written there since
  exam [folder] [part]          the hidden tests on what is in that folder
  beside [part] [--count 200] [--first 0] [--old <version>]   the same histories through old and new
  beside <part> --by-hand "<what was compared, how many>"   the lead, for a part no made-up history reaches
  faults <part|files> [--by tests] [--missed] [--alone]   plant small faults, asked of the part's own promises; --reach: of everybody's; --alone: the whole computer; --some 100: a sample, which finishes no step; each answer is kept as it comes, and --missed asks the rest
  back <version>                this folder as it was in that version; land it to make it so
  used [days]                   what this computer's queue was used for, 7 days without a number: how often each command ran, how long it took and waited
  pack                          in the clone: packs the lists an older gut wrote plain
  pause "<why>", go             from any folder: no run begins on this computer until gut go; what runs comes to its end, who holds the computer goes on,
                                and the other system is asked meanwhile
  --version                     which version of gut everybody runs, and each commit of its clone that is not in it
  slot [--first] -- <program> <arguments>   run a node program in the computer's queue; --first: before all who wait`

const [command, ...args] = process.argv.slice(2)
const flag = (name) => {
  const at = args.indexOf(name)
  return at < 0 ? undefined : args.splice(at, 2)[1]
}
const has = (name) => args.includes(name) && args.splice(args.indexOf(name), 1).length === 1
const seconds = (since) => ((performance.now() - since) / 1000).toFixed(1) + ' s'
const redInFull = ({ name, file, error, diff }) => `✗ ${name}\n  ${file}\n${error ?? ''}\n${diff ? `${diff}\n` : ''}`
const fail = (text) => {
  print(text)
  process.exitCode = 1
}
const here = (options) => {
  const place = findPlace(process.cwd(), options)
  if (!place) throw new Error(`this folder is not a place of gut${inFolder('lead')}\n  or for another role: ${ROLES.slice(1).join(', ')}`)
  putBack(place)
  knowPlace(place.store, place.root, place.about.base)
  return place
}

/** What is odd about the settings at work: words this gut does not know, and a file that was changed since it was given. */
function saySettings(store) {
  for (const line of sayUnknown(store.config())) print(line)
  const file = store.settingsFrom()
  if (!file || !existsSync(file)) return
  let now = null
  try {
    now = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    // half written, or no JSON: not what is at work
  }
  if (!isDeepStrictEqual(now, store.config())) print(`SETTINGS DIFFER: ${file} is not what every folder works by; to give it out: gut settings "${file}"`)
}

/** Whoever was killed while a wrong version lay in the folder left it there: the right code comes back first. */
function putBack(place) {
  const note = wrongIn(place.root)
  const left = readJson(note, null)
  if (!left) return
  if (Date.now() - statSync(note).mtimeMs < 60_000) throw new Error('a wrong version lies in this folder while the promises look at it: wait for gut wrongs')
  const told = putRight(place, left)
  // What both hold now is for a hand to put together before anything is asked of it or lands.
  if (told.length > 0) throw new Error(`a wrong version was left in this folder by a gut wrongs that was stopped\n  ${told.join('\n  ')}`)
  print('a wrong version was left in this folder: the right code is back')
}

/** A wrong version of programs that start from the disk: in the folder itself, one at a time, red twice with green between. */
async function noticeOnDisk(place, project, files, { tree, made, changed, waiting }) {
  const note = wrongIn(place.root)
  let isMixed = false
  const right = () => {
    if (!existsSync(note)) return
    for (const line of putRight(place, { tree, files: changed, made })) {
      isMixed = true
      print(line)
    }
  }
  const red = async (file) => (await runTests(project, 'promises', [file], { waiting })).failed
  const redWithIt = async (file) => {
    if (place.notAs(tree, changed).length > 0) throw new Error(CHANGED)
    writeJson(note, { tree, files: changed, made })
    let reds
    const beat = setInterval(() => utimesSync(note, new Date(), new Date()), 10_000)
    process.once('exit', right)
    try {
      place.put(made, changed)
      reds = await red(file)
    } finally {
      clearInterval(beat)
      right()
      process.removeListener('exit', right)
    }
    if (isMixed) throw new Error(CHANGED)
    return reds
  }
  for (const file of files) {
    const first = await redWithIt(file)
    if (first.length === 0) continue
    if ((await red(file)).length > 0 && (await red(file)).length > 0) continue
    if ((await redWithIt(file)).length > 0) return first[0]
  }
  return null
}
/** Locked parts this one landing may change: --opens a,b. */
const opened = new Set()
function opens(place, named) {
  if (named === undefined) return true
  if (place.about.role !== 'lead') return void fail(`NO  only the lead opens a locked part${inFolder('lead')}`)
  const locks = readJson(place.store.at('locks.json'), {})
  const parts = named.split(',').filter(Boolean)
  const free = parts.filter((part) => !locks[part])
  if (parts.length === 0 || free.length > 0) return void fail(`NO  ${free.join(', ') || 'no part'} is not locked; locked now: ${Object.keys(locks).join(', ') || 'none'}`)
  parts.forEach((part) => opened.add(part))
  return true
}

const redsFile = (place) => {
  mkdirSync(join(place.root, '.gut'), { recursive: true })
  return join(place.root, '.gut', 'reds.txt')
}
/** What was green as a whole on exactly these files is not any more: a red was seen, or it is asked anew and nobody knows. */
function dropGreen(place, tree) {
  const file = join(place.root, '.gut', 'green.json')
  if (readJson(file, null)?.tree === tree) rmSync(file, { force: true })
}
/** Whoever is stopped leaves this line, and never the reds of the run before. */
const forgetReds = (place, why = 'this run has not ended, or was stopped: nothing is known of these files yet') => writeFileSync(redsFile(place), `${why}\n`)

/** What a red hangs on besides the files. */
function redKey(place, scope) {
  const { store, about } = place
  return createHash('sha256').update(JSON.stringify([scope, about.base, store.config(), readJson(store.at('locks.json'), {}), packagesOf(store)])).digest('hex')
}

/** Written anew by every install: a missing package is mended without a file of the project changing. */
const packagesOf = (store) => ['.modules.yaml', '.package-lock.json', '.yarn-state.yml'].map((name) => statSync(join(store.home.top, 'node_modules', name), { throwIfNoEntry: false })?.mtimeMs ?? 0)
/** What a green hangs on besides the files: which version they stand on is no matter, for that shows in the files. */
const greenKey = (store) => createHash('sha256').update(JSON.stringify([store.config(), packagesOf(store), process.version])).digest('hex')

const timesIn = (store) => readJson(store.at('times.json'), {})

/** What of a green run the other system is asked: no file that is red on purpose, for it would be red there too. */
function askAwayFor(place, project, tree, { ran, late = [], red = [] }, again = false) {
  const waits = new Set([...late, ...red].map((f) => f.file))
  const green = greenAway(place, greenKey(place.store), tree)
  // Promises run in this copy beside it and may write there, so nothing it finds green is kept; what is not green is no more.
  const keep = (lot) => green.keep(lot, [])
  return during(project.config.far?.name, askFar(project, farFiles(project, ran.filter((f) => !waits.has(f))), { known: timesIn(place.store), say: print, before: again ? [] : green.all(), keep }))
}

const projectOf = (place, tree, root = place.root) => openProject(root, place.store.config(), place.store.files(tree))
const without = (project, place) => (kind) =>
  (kind === 'promises' ? project.promiseTests() : project.ordinaryTests()).filter((f) => !place.hidden(f))

/** The order of a red run, to have the same one again; undefined: a new one; null: that is no order. */
function orderOf() {
  const said = flag('--order')
  if (said === undefined) return undefined
  if (/^[1-9]\d{0,8}$/.test(said)) return Number(said)
  return fail('--order <the number a red run names>'), null
}

async function say(name, work) {
  const since = performance.now()
  const result = await work
  print(`${result.ok ? 'ok ' : 'NO '} ${name} (${seconds(since)}): ${result.text}`)
  return { ...result, name }
}

/** The same for what is no run of tests, which tells by itself how far it is. */
const sayCheck = (name, work) => during(name, say(name, work))

/** Once, before the reds or at the end: how long the slowest files took, and the temporary folders this run left. It takes none. */
let whatCame = null
function sayLeft() {
  if (['try', 'land', 'quick'].includes(command)) saySlowest()
  const { known: left, unknown } = whatCame?.() ?? { known: [], unknown: [] }
  whatCame = null
  if (unknown.length > 0) print(`left in the temp folder by this run, and no rule in "leaves" names them, so nobody takes them: ${unknown.slice(0, 5).map(([kind, many]) => `${many} of ${kind}…`).join(', ')}${unknown.length > 5 ? ` and ${unknown.length - 5} more kinds` : ''}`)
  if (left.length > 0) print(`left in the temp folder by this run: ${left.slice(0, 20).join(', ')}${left.length > 20 ? ` and ${left.length - 20} more` : ''}`)
}

/** The end of every no: each red check and each red file by name, so that nobody searches for them further up. */
function sayReds(checks, runs = []) {
  sayLeft()
  const names = checks.filter((one) => !one.ok).map((one) => one.name)
  if (names.length > 0) print(`red checks: ${names.join(', ')}`)
  const files = [...new Set(runs.flatMap((run) => run.failed ?? []).map((f) => f.file || f.name))].sort()
  if (files.length === 0) return
  const stopped = runs.find((run) => run.stopped)?.stopped
  print(`red in ${files.length} files${stopped ? ` (it stopped at the ${stopped}: there may be more)` : ''}:\n  ${files.join('\n  ')}`)
}

/** Tells which old tests a change touches that this place does not run. Never a red. */
/** Which test of a file ran which function is asked for promises only, and is most of a record. */
const withoutHits = ({ hits: _hits, always: _always, ...rest }) => rest

function tellOldTests(place, project, tree, changed) {
  const run = new Set(without(project, place)('tests'))
  const { list, starts } = oldTestsFor(place, project, tree, changed, project.oldTests().filter((f) => !run.has(f)))
  const text = sayOldTests(list)
  if (text) print(text)
  if (starts.length > 0) print(`${text ? '  and' : 'no old test is known to touch this change, but'} ${starts.length} start programs, and what those touch nobody sees`)
}

function oldTestsFor({ store, about }, project, tree, changed, old) {
  if (old.length === 0) return { list: [], starts: [], unknown: 0 }
  const both = Object.keys(changed).map((file) => ({ file, before: store.text(about.base, file), after: store.text(tree, file) }))
  return touchedOldTests(project, old, (files) => store.texts(tree, files), store.oldUses(), both)
}

/** Promises somebody wrote for these parts that stand in their folder only. Never a red: the lead may have left them out. */
function tellLeftBehind(place, project, tree, part, changed) {
  if (place.about.role !== 'lead') return
  const left = leftBehind(place, project, tree, part ? [part] : project.partsWith(Object.keys(changed)), changed)
  for (const { root, role, files } of left.filter((one) => one.files.length > 0))
    print(`NOT IN THIS LANDING: ${files.length} promise files in ${root} (${role}): ${namesOf(files)}\n  gut bring "${root}" takes them`)
  const old = left.filter((one) => one.older.length > 0)
  if (old.length > 0) print(`older drafts of promises that land here or landed, left where they are: ${old.map(({ root, older }) => `${older.length} (gut diff "${root}")`).join(', ')}`)
}

const noteAttack = (store, project, tree, part, words, version) => openNotes(store, part).write('attacked', stateOf(store, project, tree, part), true, words, version)

/** How the promises of a landing came to be, said and never refused. */
function tellHow(place, project, green, commit, base) {
  const { store, about } = place
  const changed = green.changed ?? {}
  const { fresh, never } = neverRed(store, project, { base, tree: green.tree, changed }, green.names ?? [])
  if (never.length > 0) print(`${never.length} of ${fresh} new promises were never seen red, so nobody knows that they can be: ${never.slice(0, 3).join('; ')}${never.length > 3 ? ' ...' : ''}`)
  const parts = project.partsWith(Object.keys(changed).filter((f) => project.isCode(f)))
  if (about.role === 'attacker' && about.part) noteAttack(store, project, green.tree, about.part, 'promises of an attacker landed', commit)
  for (const line of unlooked(store, project, parts.slice(0, 5), commit)) print(line)
}

/** What went in, so that nobody has to ask git whether the promises came too. */
function whatLanded(project, changed) {
  const names = Object.keys(changed)
  const promises = names.filter((f) => project.isPromise(f))
  const code = names.filter((f) => project.isCode(f) && !project.isPromise(f))
  const fresh = promises.filter((f) => changed[f] === 'A').length
  const words = [`${code.length} files of code`, `${promises.length} promise files${fresh > 0 ? ` (${fresh} new)` : ''}`, `${names.length - code.length - promises.length} others`]
  return words.join(', ')
}

/** What this role may not touch, or null. */
function refused(place, project, changed) {
  const files = Object.keys(changed)
  const outside = {
    builder: files.filter((f) => project.isPromise(f)),
    promises: files.filter((f) => !project.isPromise(f)),
    attacker: files.filter((f) => !project.isPromise(f)),
    reader: files,
    lead: [],
  }[place.about.role]
  if (outside.length === 0) return null
  const words = {
    builder: 'a builder reads the promises and never changes them',
    promises: 'who writes promises changes nothing else',
    attacker: 'an attacker lands promises only; wrong code is kept with: gut wrong "<what is wrong>"',
    reader: 'a reader lands nothing; a red test is kept with: gut found "<who is hurt>"',
  }[place.about.role]
  const { role, part } = place.about
  const does = role === 'builder' || outside.every((f) => project.isPromise(f)) ? 'promises' : outside.some((f) => project.isCode(f)) ? 'builder' : 'lead'
  return `${words}\n    ${outside.slice(0, 5).join(', ')}${inFolder(does, does === 'lead' ? null : (part ?? project.partsWith(outside)[0]))}`
}

function brokenLock(place, project, tree) {
  const locks = readJson(place.store.at('locks.json'), {})
  // Only who changed them is asked: a lock set before its landing stops nobody else, nor does what the lead handed here.
  const { base } = place.about
  const landed = projectOf(place, base)
  return Object.keys(locks).filter((part) => {
    if (!project.config.parts[part] || opened.has(part)) return false
    const now = stateOf(place.store, project, tree, part).promises
    return now !== locks[part] && now !== stateOf(place.store, landed, base, part).promises && now !== stateOf(place.store, project, groundOf(place), part).promises
  })
}

/** The promises that may be red here: those of parts not built yet in the version this place stands on, but never for the builder of that part, nor in a whole try. */
const waitingFor = (store, about, all) =>
  Object.fromEntries(Object.entries(all ? {} : { ...store.waiting(about.base), ...about.joined?.waits }).filter(([, one]) => about.role !== 'builder' || one.part !== about.part))

/** The promises that are red on purpose in this folder, whoever asks. */
const onPurpose = ({ store, about }) => ({ ...store.waiting(about.base), ...about.joined?.waits })

/** The last line of a run: what it asked, what it left out, and who asks that. */
function whatWasAsked({ promises, tests, leftOut, seldom, stopped, hides, old }) {
  const left = [
    leftOut > 0 && `${leftOut} files of other parts (gut night)`,
    seldom.length > 0 && `${seldom.length} slow files (gut try --all)`,
    old > 0 && !hides && `${old} old test files (gut old)`,
  ].filter(Boolean)
  return `asked: ${promises.length} promise files${tests.length > 0 ? ` and ${tests.length} of tests` : ''}${stopped ? `, stopped at the ${stopped}` : ''}; left out: ${left.join(', ') || 'nothing the change reaches'}`
}

const CHANGED = 'files changed during the check: try again'
const FIRST_WITHIN = 60_000

/** Why a promise is reached that reads or lists the changed files, and does not only run or load their code. */
const LISTS = /^(reads|looks into|loads the texts of) /
/** How far behind the night is: "left to the night" says little where none runs. */
function nightWords(store, head) {
  const { behind, since, hasRun } = nightBehind(store, head)
  if (!hasRun) return `, and NO NIGHT HAS RUN HERE: ${behind} landings before this one are not asked either (gut night, in a lead's folder)`
  return behind > 0 ? `; it is ${behind} landings behind, at ${store.short(since)}` : ''
}

/** Mends in the copy: a landing has it already, a try takes it for so long. */
async function mendHere(place, project, { tree, names, desk, isLanding }) {
  let free = null
  const own = ownIn(place, tree)
  const copyAt = (now) => (isLanding || (free ??= claimCopy(place, () => print("    a landing from this folder uses its copy just now, so nothing is put right here"))) ? copyOf(place, now, packagesOf(place.store)) : null)
  try {
    return await during('what puts the checks right', mendChecks(place, project, { tree, names, env: desk.gitEnv, copyAt, say: print, isOwn: (file) => file in own }))
  } finally {
    free?.()
  }
}

/** mended: { tree, answers } of the checks that can mend, when this is asked again on what they put right. */
async function tryIt(place, options = {}) {
  let { part = null, all = false, again = false, untilBuilt = null, inLine, reach = false, cheapFirst = false, far = false, order, copy = null, mended = null } = options
  const since = performance.now()
  const began = Date.now()
  const { store, about } = place
  // A landing works on a copy: what is changed in the folder meanwhile is no matter to it.
  let tree = copy?.tree ?? place.snapshot()
  const project = projectOf(place, tree, copy?.root)
  // Whose promises may wait: those of the part that was named, or else of the place's own.
  const waits = part ?? about.part
  // With trains, a part answers for itself here and the night asks everybody else's promises.
  // Without a list nobody knows what the change reaches, so nothing is left to the night.
  reach ||= about.joined !== undefined || !store.hasUses(about.base)
  const alone = project.config.trains && !all && !reach
  if (alone) part ??= about.part
  let changed = store.changed(about.base, tree)
  const names = Object.keys(changed)
  // A landing comes here with nothing only when a mend put back all that was changed.
  if (names.length === 0 && (copy || (!part && !all))) return void print(copy ? 'nothing to land' : 'nothing changed')
  if (!copy && !mended) sayNotAsked(project, names)
  const broken = brokenLock(place, project, tree)
  if (broken.length > 0) return void fail(`NO  the promises of ${broken.join(', ')} were changed after the lock; the lead opens them for one landing with --opens ${broken.join(',')}`)

  const greenFile = join(place.root, '.gut', 'green.json')
  const before = readJson(greenFile)
  const scope = all ? 'all' : (part ?? '')
  const waiting = waitingFor(store, about, all)
  if (!again && !untilBuilt && !before?.waited && before?.tree === tree && (before.scope === scope || before.scope === 'all') && (alone || before.isWide)) {
    print(`green already, on exactly these files (${before.text})`)
    forgetReds(place, 'green: nothing is red here')
    if (part && !isSilent(project.promiseTests(part), before.silent)) openNotes(store, part).write('promises', stateOf(store, project, tree, part), true, before.text)
    return { ...before, project, changed }
  }

  const redFile = join(place.root, '.gut', 'red.json')
  const key = redKey(place, `${scope} ${untilBuilt ? 'waits' : ''} ${reach}`)
  const last = readJson(redFile, null)
  const stillRed = !again && last?.tree === tree && last.key === key ? last : null
  const keepRed = (red, failed = []) => {
    writeJson(redFile, { tree, key, ...red })
    // Whatever was green on these files before is not any more, unless only those are red that it let wait.
    const green = readJson(greenFile) ?? before
    const mayWait = new Set((green?.late ?? []).map(waitKey))
    const isExpected = !red.checks && !red.far && failed.length > 0 && failed.every((f) => mayWait.has(waitKey(f)))
    if (!isExpected) dropGreen(place, tree)
    else if (green.tree === tree) writeJson(greenFile, green)
  }
  if (stillRed?.checks) {
    fail(`NO  still red: these are exactly the files of the last try, so nothing was asked (--again asks all the same)\n${stillRed.checks.map((one) => `${one.name}: ${one.text}`).join('\n')}`)
    return void sayReds(stillRed.checks.map((one) => ({ ...one, ok: false })))
  }
  forgetReds(place)
  await beginHere(print)
  const desk = copy?.open() ?? place
  const mending = mended ?? (await mendHere(place, project, { tree, names, desk, isLanding: copy !== null }))
  if (mended && mended.tree !== tree) return void fail(CHANGED)
  if (mending.tree !== tree && desk.snapshot() !== mending.tree) return void fail(CHANGED)
  if (mending.tree !== tree) return tryIt(place, { ...options, mended: mending, copy: copy && { ...copy, tree: mending.tree } })

  const uses = store.uses(about.base, all ? undefined : print)
  const text = (from, file) => store.text(from, file)
  const changes = names.map((file) => ({ file, before: text(about.base, file), after: text(tree, file) }))
  const { go, blind } = pick(project, changes, uses)
  const mayRun = without(project, place)
  // Nobody named a part: the parts the changed files belong to answer, with what the change reaches in them.
  const owners = alone && !part ? project.partsWith(names) : []
  if (alone && !part) print(owners.length > 0 ? `asked here: ${owners.join(', ')}` : 'no part owns these files: their promises are left to the night')
  const partly = part || owners.length > 0 ? new Set((part ? [part] : owners).flatMap((name) => project.promiseTests(name))) : null
  const bail = all ? 0 : 5
  const reached = (f) => go.has(f) && !project.canSkip(f, names)
  const choose = (kind) => mayRun(kind).filter((f) => all || (partly?.has(f) && (part || reached(f))) || (alone ? names.includes(f) : reached(f)))
  const promises = choose('promises')
  const tests = choose('tests')
  let leftOut = 0
  if (alone) {
    const others = mayRun('promises').filter((f) => reached(f) && !promises.includes(f))
    // Who counts files or reads their texts breaks far from the part that changed, and is quick to ask.
    const lists = cheapFirst ? others.filter((f) => LISTS.test(go.get(f))) : []
    promises.push(...lists)
    if (lists.length > 0) print(`asked too, for they list or read what changed: ${namesOf(lists)}`)
    leftOut = others.length - lists.length
    print(`${leftOut} files of other parts are left to the night${nightWords(store, about.base)}`)
  }
  const known = timesIn(store)
  // What was green in this folder and no change has reached since is not asked again.
  const greens = greenKey(store)
  const kept = again || untilBuilt || all ? {} : stillGreenFiles(place, project, 'try', { key: greens, tree, files: promises })
  const asked = promises.filter((f) => !kept[f])
  sayLong([[...asked, ...tests]], known, {
    lanes: project.config.lanes,
    tests,
    reach: () => (all ? null : reachesMost(project, { changes, uses, known, asked, all: mayRun('promises') })),
  })
  const cheap = () => [sayCheck('types', checkTypes(project)), ...ownChecks(project, names, desk.gitEnv).map(({ id, name, go }) => sayCheck(name, mending.answers.get(id) ?? go()))]
  // With a red comment nothing lands, whatever the promises say: a landing does not ask them.
  const early = cheapFirst ? await Promise.all(cheap()) : null
  if (early?.some((one) => !one.ok)) {
    forgetReds(place, 'no promise was asked: a quick check was red')
    keepRed({ checks: early.filter((one) => !one.ok).map(({ name, text }) => ({ name, text })) })
    fail('not green, and no promise was asked')
    return void sayReds(early)
  }
  // A file in no part stays red whatever the tests say: told before they take their minutes.
  const homeless = !cheapFirst && ownChecks(project, names).find(({ name }) => name === 'parts')
  if (homeless && !(await homeless.go()).ok) return void (await say('parts', homeless.go()), (process.exitCode = 1))
  const answered = []
  dropGreen(place, tree)
  // Who is stopped from here on finds what had answered by then. A promise that must wait says nothing of the next version of it.
  if (!untilBuilt) keepGreens(place, { key: greens, tree, files: kept })
  const hear = untilBuilt ? undefined : noteAnswers(place, 'try', { key: greens, tree, since: began })
  // The same files as at the last red: what was red answers first, and only when it is green now is the rest asked.
  const redAgain = untilBuilt ? [] : (stillRed?.files ?? []).filter((f) => promises.includes(f))
  if (redAgain.length > 0) {
    print('exactly the files of the last try: what was red there is asked first (--again asks everything at once)')
    const run = await say('red last time', runTests(project, 'promises', redAgain, { inLine, known, say: print, waiting, seed: order, hear }))
    if (!run.ok) {
      dropGreens(place, run)
      writeFileSync(redsFile(place), run.failed.map(redInFull).join('\n'))
      fail('NO  still red, so the others were not asked')
      return void sayReds([], [run])
    }
    print('green now, with nothing changed: it was red by itself, so look at why')
    answered.push(run)
  }
  if (untilBuilt) {
    const mine = new Set(project.promiseTests(waits))
    const outside = promises.filter((f) => names.includes(f) && !mine.has(f))
    if (outside.length > 0) {
      print(`outside the promises of ${waits} (${project.part(waits).promises.join(', ')}), so these cannot wait, have to be green and are asked first: ${outside.join(', ')}`)
      const run = await say('those outside', runTests(project, 'promises', outside, { inLine, known, say: print, waiting }))
      if (!run.ok) {
        dropGreens(place, run)
        writeFileSync(redsFile(place), run.failed.map(redInFull).join('\n'))
        fail(`NO  red, and cannot wait until ${waits} is built: put them under its promises, or name their own part. The others were not asked`)
        return void sayReds([], [run])
      }
    }
  }
  // Who writes promises that must wait does not know yet which: the landing asks away when it is green here.
  let toAsk = asked.filter((f) => !answered.some((run) => greenIn(run)[f]))
  let isRedSince = false
  const remember = (runs) => {
    const red = redSince(place, 'try')
    isRedSince = red.size > 0
    const files = Object.entries(Object.assign({}, kept, ...runs.map(greenIn))).filter(([file]) => !red.has(file))
    keepGreens(place, { key: greens, tree, files: Object.fromEntries(files) })
    endAnswers(place, 'try')
  }
  // What changed itself, what was red here and what lists or reads the change: a minute of those, before a long run.
  if (cheapFirst && !untilBuilt) {
    const redHere = readJson(redFile, null)?.files ?? []
    const likely = new Set([...names, ...redHere, ...toAsk.filter((f) => LISTS.test(go.get(f) ?? ''))])
    const lot = likelyFirst(toAsk, likely, known, FIRST_WITHIN)
    const rest = toAsk.filter((f) => !lot.includes(f))
    if (lot.length > 0 && rest.reduce((sum, f) => sum + (known[f]?.ms ?? 4000), 0) > FIRST_WITHIN) {
      const run = await say('those most likely red', runTests(project, 'promises', lot, { inLine, known, say: print, waiting, seed: order, hear }))
      noteReds(store, [run])
      answered.push(run)
      if (desk.snapshot() !== tree) return void fail(CHANGED)
      if (!run.ok) {
        process.exitCode = 1
        writeFileSync(redsFile(place), run.failed.map(redInFull).join('\n'))
        remember(answered)
        keepRed({ files: [...new Set(run.failed.map((f) => f.file).filter(Boolean))] }, run.failed)
        print(`not green, and the other ${rest.length} files were not asked`)
        return void sayReds([], [run])
      }
      toAsk = rest
    }
  }
  const isFar = far && !untilBuilt
  const expected = Object.values(waiting)
  const askAway = () => askAwayFor(place, project, tree, { ran: promises, red: expected }, again)
  const farFirst = isFar && stillRed?.far ? await askAway() : null
  if (farFirst?.how === 'red') {
    forgetReds(place, `red on ${farFirst.name}, and the others were not asked`)
    fail(`NO  still red on ${farFirst.name}, so the others were not asked`)
    return void sayReds([{ ok: false, name: farFirst.name }])
  }
  const away = isFar ? (farFirst ?? askAway()) : null
  const askPromises = async () => {
    const before = Object.keys(kept).length
    const run = toAsk.length === 0 && (before > 0 || answered.length > 0)
      ? { ok: true, text: '', uses: {}, failed: [], waited: [], passed: 0, seen: [], silent: [] }
      : await runTests(project, 'promises', toAsk, { inLine, known, say: print, bail: untilBuilt ? 0 : bail, waiting, seed: order, hear })
    const whole = together([...answered, run], kept)
    if (before === 0 && answered.length === 0) return { ...whole, runs: [run] }
    const text = `${whole.passed} promises in ${promises.length - whole.silent.length} files${sayWaited(whole.waited)}${before > 0 ? `; ${before} of the files were green here before and nothing they use has changed (--again asks them too)` : ''}`
    return { ...whole, runs: [...answered, run], text: run.ok ? text : run.text }
  }
  const [first, second, ...quick] = await Promise.all([
    say('promises', askPromises()),
    tests.length === 0 ? { ok: true, uses: {}, passed: 0 } : say('tests', runTests(project, 'tests', tests, { inLine, known, say: print, bail })),
    ...(early ?? cheap()),
  ])
  const [types, ...own] = quick
  noteReds(store, first.runs)
  // Of this run only: what was green before took its time before.
  const times = timesOf([...first.runs, second].flatMap((run) => run.seen ?? []))
  if (Object.keys(times).length > 0) writeJson(store.at('times.json'), { ...readJson(store.at('times.json'), {}), ...times })
  const reds = [...(first.failed ?? []), ...(second.failed ?? []), ...(first.waited ?? [])]
  writeFileSync(redsFile(place), reds.map(redInFull).join('\n'))
  if (reds.length > 4) print(`    every red in full: ${redsFile(place)}`)
  if (blind.length > 0) print(`    no promise or test here loads ${blind.join(', ')}`)
  const other = away ? await away : null
  const now = desk.snapshot()
  if (now !== tree) {
    // A page of promises changes no run: only the project's own checks look at it again.
    const pages = Object.keys(store.changed(tree, now))
    if (!pages.every((f) => f.endsWith('/PROMISES.md'))) return void fail(CHANGED)
    for (const { name, go } of ownChecks(project, pages, desk.gitEnv)) own.push(await sayCheck(name, go()))
    if (desk.snapshot() !== now) return void fail(CHANGED)
    tree = now
    changed = store.changed(about.base, now)
  }
  let late = []
  if (untilBuilt && !first.ok) {
    const mine = new Set(project.promiseTests(waits))
    // A file that cannot even load promises nothing yet, so it cannot wait.
    // Nor can one the change does not reach: it is red for a reason of its own, such as a full computer.
    const isReached = (f) => names.includes(f.file) || go.has(f.file)
    // And late says nothing of what is built.
    const cannot = first.failed.filter((f) => !mine.has(f.file) || f.name.startsWith('(') || f.isLate || !isReached(f))
    if (cannot.length > 0) {
      print(`these cannot wait for ${waits} to be built: ${cannot.map((f) => `${f.name} (${f.file || 'no file'}${f.isLate ? ', out of time' : isReached(f) ? '' : ', which your change does not reach'})`).join('; ')}`)
      first.failed = cannot
    } else {
      late = first.failed
      first.ok = true
      print(`${late.length} promises of ${waits} wait until it is built: ${untilBuilt}`)
    }
  }
  const cheapReds = [types, ...own].filter((r) => !r.ok)
  const ok = [types, first, second, ...own].every((r) => r.ok) && other?.how !== 'red'
  const waited = late.length + first.waited.length
  // What other parts wait for says nothing about this one.
  const ownWaits = late.length + first.waited.filter((f) => waiting[waitKey(f)].part === part || partly?.has(f.file)).length
  const isNone = part && isSilent(project.promiseTests(part), first.silent)
  const held = first.ok && ownWaits === 0 && !isNone
  if (part) openNotes(store, part).write('promises', stateOf(store, project, tree, part), held, held ? first.text : isNone ? NOTHING : ownWaits > 0 ? `${ownWaits} wait until the part is built` : 'red')
  // A promise that must be red until its part is built says nothing of the next version of it.
  if (!untilBuilt) remember(first.runs)
  const words = `${first.passed + second.passed} checks, ${seconds(since)}`
  print(`${ok ? 'green' : 'not green'} (${words})`)
  print(whatWasAsked({ promises, tests, leftOut, seldom: all ? [] : mayRun('promises').filter((f) => go.has(f) && !promises.includes(f) && project.canSkip(f, names)), stopped: first.stopped || second.stopped, hides: about.hidden.length > 0, old: project.oldTests().length }))
  if (!ok) {
    process.exitCode = 1
    keepRed({ far: other?.how === 'red', files: [...new Set((first.failed ?? []).map((f) => f.file).filter(Boolean))], ...(cheapReds.length > 0 && { checks: cheapReds.map(({ name, text }) => ({ name, text })) }) }, [...(first.failed ?? []), ...(second.failed ?? [])])
    return void sayReds([types, ...own, ...(other?.how === 'red' ? [{ ok: false, name: other.name }] : [])], [first, second])
  }
  if (existsSync(join(desk.root, '.gut', 'types.tsbuildinfo')))
    copyFileSync(join(desk.root, '.gut', 'types.tsbuildinfo'), store.at('types.tsbuildinfo'))
  const green = { tree, scope, isWide: !alone, base: about.base, changed, late, red: first.waited, text: words, waited, ran: promises, silent: first.silent, left: mayRun('promises').filter((f) => go.has(f) && !promises.includes(f)), names: (first.seen ?? []).filter((s) => changed[s.file]).map(({ file, names }) => ({ file, names })), uses: { ...first.uses, ...second.uses }, ...(other && { far: other }) }
  // One that another command saw red meanwhile is asked the next time.
  if (!isRedSince) writeJson(greenFile, green)
  rmSync(redFile, { force: true })
  // Everything ran on exactly what has landed: the best record there is of who needs what.
  if (all && names.length === 0) {
    store.saveUses(about.base, recordAfter(uses, { uses: green.uses, waited: [...late, ...first.waited] }))
  }
  return { ...green, project, changed, late, red: first.waited }
}

/** The checks that wait for a landing (`when: 'land'`), by name, for who only tries. */
function sayNotAsked(project, names) {
  const checks = ownChecks(project, names, {}, true).map((one) => one.name)
  if (checks.length > 0) print(`not asked here, only by gut land: ${checks.join(', ')}`)
}

/** Those checks, on the files as they would land. False: one is red, and it is told. */
async function askForLanding(project, names, copy) {
  if (!project.config.checks.some((one) => one.when === 'land')) return true
  await beginHere(print)
  const env = copy.open().gitEnv
  const asked = await Promise.all(ownChecks(project, names, env, true).map(({ name, go }) => sayCheck(name, go())))
  if (asked.every((one) => one.ok)) return true
  fail('NO  nothing landed')
  sayReds(asked)
  return false
}

/** After a landing: every other part all of whose promises were asked for it and are green. */
function noteParts(store, project, green, part) {
  const waits = new Set([...green.late, ...green.red].map((f) => f.file))
  for (const name of Object.keys(project.config.parts)) {
    const its = project.promiseTests(name)
    if (name === part || green.isApart || its.length === 0 || isSilent(its, green.silent) || !its.every((f) => green.ran.includes(f) && !waits.has(f))) continue
    openNotes(store, name).write('promises', stateOf(store, project, green.tree, name), true, `all ${its.length} files of them, asked for a landing`)
  }
}

/** What waits once this has landed: what is red on purpose is kept by name, what has turned green waits no longer. */
function waitsAfter(waited, part, { ran = [], late = [], red = [], project }, why, joined = {}) {
  const still = new Set(red.map(waitKey))
  const kept = Object.entries({ ...waited, ...joined }).filter(([key, one]) => project.files[one.file] && (!ran.includes(one.file) || still.has(key)))
  const before = Object.fromEntries(kept)
  const added = late.map((f) => [waitKey(f), { part, file: f.file, name: f.name, why, since: before[waitKey(f)]?.since ?? new Date().toISOString() }])
  return Object.fromEntries([...kept, ...added])
}

/**
 * Another landing came first. What ran stays true for every test that loaded or read none of its files. The others run
 * again, and so does a test that starts programs (what those load is not known), unless only promises of other parts
 * came. With trains nothing runs again: the night asks both changes together. The types and the locks are looked at again. Null: everything has to be tried again.
 */
async function stillGreen(place, before, { tree, project, changed, inLine, copy }) {
  if (!before) return null
  const { store, about } = place
  if (brokenLock(place, project, tree).length > 0) return null
  if (before.tree === tree && before.base === about.base) {
    print(`green already, on exactly these files (${before.text})`)
    return { ...before, project, changed }
  }
  const came = Object.keys(store.changed(before.base, about.base))
  // Everything but what others landed has to be as it was asked: an edit may have slipped in while theirs was taken.
  const [is, landed] = [store.entries(tree), store.entries(about.base)]
  if (Object.keys(store.changed(before.tree, tree)).some((file) => !came.includes(file) || is.get(file) !== landed.get(file))) return null
  const ours = new Set([...Object.keys(changed), ...Object.keys(before.changed)])
  // Settings and packages reach a run without being loaded by it.
  if (came.some((file) => ours.has(file) || /(^|\/)(package|tsconfig|pnpm-)[^/]*$|\.config\.[a-z]+$/.test(file))) return null
  const elsewhere = Object.keys(project.config.parts).filter((name) => name !== about.part).flatMap((name) => project.part(name).promises)
  const mayLoad = came.filter((file) => !elsewhere.some((folder) => isIn(file, folder)))
  const reached = [...new Set([...before.ran, ...Object.keys(before.uses)])].filter((test) => {
    if (project.config.trains) return false
    const one = before.uses[test]
    if (!one?.loaded || !one.read || (one.starts.length > 0 && mayLoad.length > 0)) return true
    const known = new Set([test, ...one.loaded, ...one.read])
    return came.some((file) => known.has(file) || known.has(dirname(file)))
  })
  if (reached.some((test) => !before.ran.includes(test))) return null
  const desk = copy.open()
  if (!project.config.trains) sayLong([reached], before.uses, { lanes: project.config.lanes })
  if (!(await sayCheck('types', checkTypes(project))).ok) return null
  const late = new Set(before.late.map(waitKey))
  const waiting = { ...waitingFor(store, about, false), ...Object.fromEntries([...late].map((key) => [key, { file: key.split('|')[0], part: about.part }])) }
  const again = project.config.trains
    ? { ok: true, waited: [], uses: {} }
    : await say(`${reached.length} of ${before.ran.length} files again`, runTests(project, 'promises', reached, { inLine, known: before.uses, say: print, waiting }))
  if (!again.ok || desk.snapshot() !== tree) return null
  print(project.config.trains ? 'the night asks both changes together' : 'the other change touches nothing else that ran here: what was green stays green')
  const kept = (list) => list.filter((f) => !reached.includes(f.file))
  return {
    ...before,
    // It was asked without what came: that is not an answer for both together, and asking again could go on for ever.
    ...(before.far?.how === 'green' && { far: { ...before.far, how: 'not asked', why: 'another landing came first' } }),
    // With trains this part's promises never ran beside what came.
    isApart: project.config.trains,
    project,
    changed,
    tree,
    late: [...kept(before.late), ...again.waited.filter((f) => late.has(waitKey(f)))],
    red: [...kept(before.red), ...again.waited.filter((f) => !late.has(waitKey(f)))],
    silent: [...(before.silent ?? []).filter((f) => !reached.includes(f)), ...(again.silent ?? [])],
    uses: { ...before.uses, ...again.uses },
  }
}

/** What `gut try` found green on exactly these files: landing them asks only what other landings since then can have changed. */
function triedBefore(place, part, untilBuilt) {
  const green = readJson(join(place.root, '.gut', 'green.json'))
  if (!green?.late || green.base !== place.about.base || green.scope !== (part ?? '') || green.tree !== place.snapshot()) return null
  if (place.about.joined && !green.isWide) return null
  return green.late.length > 0 && !untilBuilt ? null : green
}

/**
 * Two landings that change the same file cannot both win: whoever ends last has to put both together by hand and run
 * everything again. So the one that began first goes first, and the other waits here, before its tests.
 */
async function myTurn(place, changed, since) {
  const { store, root } = place
  const folder = store.at('landing')
  mkdirSync(folder, { recursive: true })
  const mine = join(folder, `${process.pid}.json`)
  if (!existsSync(mine)) {
    process.on('exit', () => clearUp(() => rmSync(mine, { force: true })))
    setInterval(() => {
      try {
        utimesSync(mine, new Date(), new Date())
      } catch {
        // somebody took it away: then nobody waits for this one
      }
    }, 10_000).unref()
  }
  writeJson(mine, { pid: process.pid, since, root, files: Object.keys(changed) })
  // A process number is given to somebody else soon after its owner died: who lives also touches its file.
  const lives = (pid) => {
    try {
      if (Date.now() - statSync(join(folder, `${pid}.json`)).mtimeMs > 5 * 60_000) return false
      return process.kill(pid, 0)
    } catch (error) {
      return error.code === 'EPERM'
    }
  }
  const before = () =>
    readdirSync(folder)
      .map((name) => readJson(join(folder, name), null))
      .find((one) => one && one.pid !== process.pid && lives(one.pid) && (one.since - since || one.pid - process.pid) < 0 && one.files.some((file) => file in changed))
  const until = Date.now() + 40 * 60_000
  let first = before()
  if (!first) return false
  print(`${basename(first.root)} is landing a file you change too (${first.files.filter((file) => file in changed).slice(0, 3).join(', ')}): waiting for it`)
  await during('the landing before this one', async () => {
    while (first && Date.now() < until) {
      await new Promise((done) => setTimeout(done, 2000))
      first = before()
    }
  })
  return true
}

const CO_AUTHOR = /^[ \t]*co-authored-by:.*$/gim

/** The words of a landing, with one line of co-author at most: the settings' own, or else the first one given. */
function messageOf(why, more, trailer) {
  const authors = `${trailer}\n${why}`.match(CO_AUTHOR) ?? []
  const clean = (text) => text.replace(CO_AUTHOR, '').trim()
  const end = [clean(trailer), authors[0]?.trim()].filter(Boolean).join('\n')
  return [clean(why), more.join('\n'), end].filter(Boolean).join('\n\n') + '\n'
}

/** Two landings from one folder would share one copy. Gives back what frees it, or null. */
function claimCopy(place, refuse = fail) {
  const note = join(place.root, '.gut', 'landing.json')
  const other = readJson(note, null)
  if (other && other.pid !== process.pid && Date.now() - statSync(note).mtimeMs < 10 * 60_000 && lives(other.pid)) {
    refuse(`NO  a landing from this folder is running already (process ${other.pid})`)
    return null
  }
  writeJson(note, { pid: process.pid })
  // A process number is given to somebody else soon after its owner died: who lives also touches its file.
  const beat = setInterval(() => existsSync(note) && utimesSync(note, new Date(), new Date()), 60_000).unref()
  const free = () => {
    clearInterval(beat)
    process.removeListener('exit', free)
    clearUp(() => rmSync(note, { force: true }))
  }
  process.on('exit', free)
  return free
}

async function land() {
  const guesses = has('--no-guesses') ? 'none' : flag('--guesses')
  const part = flag('--part')
  const untilBuilt = flag('--until-built')
  const again = has('--again')
  const toOpen = flag('--opens')
  const why = args.join(' ')
  if (!why.replace(CO_AUTHOR, '').trim() || why.startsWith('-')) return fail('say why: gut land "<why>"')
  const place = here()
  const { store, about } = place
  saySettings(store)
  if (!opens(place, toOpen)) return
  if (about.role === 'builder' && !guesses)
    return fail('a builder says what it had to guess: --guesses "<each limit, timeout, word or rule no promise asked for>", or --no-guesses')
  if (untilBuilt && !(['promises', 'attacker'].includes(about.role) && (part ?? about.part)))
    return fail(`NO  --until-built is for who writes or attacks the promises of one part${inFolder('promises', part ?? about.part ?? '<part>')}`)
  const marked = place.stillMarked()
  if (marked.length > 0) return fail(`NO  the marks of two sides still stand in ${marked.join(', ')}`)
  const inLine = Date.now()
  let isTold = false
  let before = again ? null : triedBefore(place, part ?? about.part, untilBuilt)
  if (!claimCopy(place)) return
  const github = openRemote(store, print)
  if (!(await github.look(about.joined))) return
  for (;;) {
    // Edited while the landing ran on its copy: the edits go in with it, so nothing said before counts for them.
    if (before && place.snapshot() !== before.tree) {
      print('files were changed here meanwhile and go into this landing too: it is asked anew')
      before = null
    }
    const taken = place.take()
    if (taken.both.length > 0)
      return fail(`${store.short(taken.head)} also changed ${taken.both.join(', ')}: gut take --marked puts both in the file, with marks, for you to put together, then run gut land again`)
    if (taken.came.length > 0) print(`took ${store.short(taken.head)}: ${taken.came.slice(0, 8).join(', ')}${taken.came.length > 8 ? ` and ${taken.came.length - 8} more` : ''}`)
    const tree = place.snapshot()
    const copy = { tree, root: copyRoot(place), open: () => (copy.made ??= copyOf(place, tree, packagesOf(store))) }
    const project = projectOf(place, tree, copy.root)
    const changed = store.changed(about.base, tree)
    if (Object.keys(changed).length === 0) return print('nothing to land')
    const { joined, isHanding } = place.newest()
    if (isHanding) return fail('NO  a gut hand into this folder was stopped or still runs, so the lead\'s files may lie here as if they were yours: the lead types it again')
    if (joined?.isHalf) return fail(`NO  gut join ${joined.name} was stopped here before all its files were written: gut join --off --anyway, then type it again`)
    const no = refused(place, project, ownIn(place, tree))
    if (no) return fail(`NO  ${no}`)
    // What the helper took back of it is in no landing.
    const still = [...handedIn(place).keys()].filter((path) => path in changed)
    if (still.length > 0) return fail(`NO  still handed: ${still.map(clean).join(', ')}: the lead has not landed this, so nothing of it lands from here. The lead lands it first, or takes your work with gut bring "${place.root}"`)
    if (!isTold) {
      tellOldTests(place, project, tree, changed)
      tellLeftBehind(place, project, tree, part ?? about.part, changed)
    }
    isTold = true
    if ((await myTurn(place, changed, inLine)) && store.head() !== about.base) continue
    if (!(await askForLanding(project, Object.keys(changed), copy))) return
    const green = (await stillGreen(place, before, { tree, project, changed, inLine, copy })) ?? (await tryIt(place, { part: part ?? about.part, untilBuilt, inLine, cheapFirst: true, far: true, again, copy, reach: about.joined !== undefined }))
    if (!green) return
    // What a mend wrote meanwhile goes in too.
    if (green.tree !== tree && !(await askForLanding(project, Object.keys(green.changed), copy))) return
    if (!green.far) {
      // Tried before without the other system: only that is left to ask.
      const desk = copy.open()
      green.far = await askAwayFor(place, project, green.tree, green, again)
      if (green.far.how === 'red') return fail(`NO  red on ${green.far.name}`)
      if (desk.snapshot() !== green.tree) return fail(CHANGED)
    }
    const more = [about.joined && `Joins: ${about.joined.name} at ${store.short(about.joined.commit)}`, `Role: ${about.role}`, about.part && `Part: ${about.part}`, guesses && `Guesses: ${guesses}`, opened.size > 0 && `Opened: ${[...opened].join(', ')}`, green.far.how === 'not asked' && `Not asked on ${green.far.name}: ${green.far.why}`].filter(Boolean)
    // Written down before it lands, so that a stop in between loses nothing.
    const debt = green.far.how === 'not asked' ? owed(store).add(green.far.files) : null
    const known = Object.fromEntries(Object.entries(recordAfter(store.uses(about.base), { uses: green.uses, waited: [...green.late, ...green.red] })).filter(([t]) => project.files[t]))
    // What ran nothing here was asked, and is neither green nor built for that.
    const answered = { ...green, ran: green.ran.filter((file) => !green.silent?.includes(file)) }
    const waited = store.waiting(about.base)
    const waits = waitsAfter(waited, part ?? about.part, answered, untilBuilt, about.joined?.waits)
    const commit = store.land(green.tree, about.base, messageOf(why, more, project.config.trailer), { uses: known, waits, joined: about.joined ? [about.joined.commit] : [] })
    if (commit) {
      // What the night found built since this was worked out waits no longer.
      const still = store.waiting(about.base)
      const left = Object.fromEntries(Object.entries(store.waiting(commit)).filter(([key]) => !(key in waited) || key in still))
      store.saveWaiting(commit, left)
      writeJson(store.at('waiting.json'), left)
      noteParts(store, project, green, part ?? about.part)
      const base = about.base
      place.save({ base: commit, joined: undefined, handed: handedAt(place, commit) })
      tellHow(place, project, green, commit, base)
      if (opened.size > 0) {
        const file = store.at('locks.json')
        const now = Object.fromEntries([...opened].map((name) => [name, stateOf(store, project, green.tree, name).promises]))
        writeJson(file, { ...readJson(file, {}), ...now })
        print(`the promises of ${[...opened].join(', ')} are locked again`)
      }
      debt?.landed(store.short(commit))
      sayOwed(store, project, print)
      const since = Object.keys(store.changed(commit, place.snapshot()))
      if (since.length > 0) print(`changed here while it landed, so not in it: ${namesOf(since)}`)
      print(`landed as ${store.short(commit)} on ${store.home.branch}: ${whatLanded(project, green.changed ?? changed)}`)
      const rules = await Promise.all(rulesAfter(project, place.root, place.gitEnv).map(({ name, go }) => sayCheck(name, go())))
      const reds = rules.filter((one) => !one.ok).map((one) => one.name)
      if (reds.length > 0) print(`it landed, but a rule of the project is red, by this landing or one before it: ${reds.join(', ')}. Mend it ${github.isOn ? 'with the next landing' : 'before you push'}`)
      noteAsked(store, project, commit, answered, rules)
      await github.push(commit)
      return
    }
    debt?.undo()
    before = { ...green, base: about.base }
    print('another change landed first: taking it and trying again')
  }
}

async function wrongs() {
  const place = here()
  const { store } = place
  const again = has('--again')
  const alone = has('--alone')
  const part = args[0] ?? place.about.part
  if (!part) return fail('which part? gut wrongs <part>')
  const tree = place.snapshot()
  const project = projectOf(place, tree)
  const kept = openWrongs(store, part)
  const state = stateOf(store, project, tree, part)
  const on = `sure ${state.code} ${state.promises}` // "sure": noticed twice, with the right code green in between
  const since = performance.now()
  const files = [...project.promiseTests(part)]
  const jobs = []
  const onDisk = []
  // One made again counts under its new number.
  const isOpen = (w) => !w.harmless && !w.again
  for (const one of kept.all().filter((w) => isOpen(w) && (w.state !== 'noticed' || (again && w.on !== on)))) {
    const made = store.applied(tree, one.patch)
    const swap = made && Object.fromEntries(Object.entries(store.changed(tree, made)).map(([f, how]) => [f, how === 'M' ? store.text(made, f) : null]))
    if (!made || Object.keys(swap).length === 0 || Object.values(swap).includes(null)) kept.save({ ...one, state: 'does not fit' })
    else if (Object.keys(swap).some(project.isFromDisk)) onDisk.push({ one, made, changed: Object.keys(swap) })
    else jobs.push({ one, swap, wanted: files.map((file) => ({ file, names: null })) })
  }
  if (jobs.length + onDisk.length > 0) {
    const waiting = onPurpose(place)
    const clean = await runTests(project, 'promises', files, { say: print, waiting })
    if (!clean.ok) return fail(`the promises are red on the right code already:\n${clean.text}`)
    if (clean.waited.length > 0) print(sayLeftOut(clean.waited))
    const usual = Object.fromEntries(clean.seen.map((s) => [s.file, s.ms]))
    for (const job of jobs) job.wanted.sort((a, b) => usual[a.file] - usual[b.file])
    // The right code was green a moment ago, so who notices the wrong one is red for a reason.
    const onDone = ({ one }, by) => (by && noteReds(store, [{ failed: [by] }]), kept.save({ ...one, state: by ? 'noticed' : 'got through', by: by?.name ?? null, on }))
    await askAll(project, 'promises', jobs, { usual, waited: clean.waited, alone, inTurn: true, say: print, onDone })
    const quickest = [...files].sort((a, b) => usual[a] - usual[b])
    for (const job of onDisk) onDone(job, await noticeOnDisk(place, project, quickest, { ...job, tree, waiting }))
  }
  const all = kept.all()
  if (all.length === 0) return fail(`no wrong version of ${part} is kept, so nothing was asked: gut wrong "<what is wrong>"`)
  const count = (state) => all.filter((w) => isOpen(w) && w.state === state).length
  const open = all.filter((w) => isOpen(w) && w.state !== 'noticed')
  const madeAgain = all.filter((w) => w.again).length
  const text = `${all.length} wrong versions: ${count('noticed')} noticed, ${count('got through')} got through, ${count('does not fit')} no longer fit, ${all.filter((w) => w.harmless && !w.again).length} harmless${madeAgain > 0 ? `, ${madeAgain} made again` : ''}`
  print(`${text} (${seconds(since)})`)
  open.forEach((w) => print(`  ${w.n}. ${w.state}: ${w.words}`))
  const older = all.filter((w) => isOpen(w) && w.state === 'noticed' && w.on !== on).length
  if (older > 0) print(`  ${older} were noticed on an older version of the code or the promises: gut wrongs ${part} --again tries those`)
  else openNotes(store, part).write('wrong', state, open.length === 0, text)
  if (open.length > 0) process.exitCode = 1
}

const short = (text) => text.replace(/\s+/g, ' ').slice(0, 90)

/** No promise could notice a fault here, as it would lie in memory only. */
const cannotPlant = (project, file) => project.isFromDisk(file) || !/\.tsx?$/.test(file) || file.endsWith('.d.ts')

async function faults() {
  const place = here()
  const { store } = place
  const by = flag('--by') ?? 'promises'
  const missedOnly = has('--missed')
  const alone = has('--alone')
  const reach = has('--reach')
  const some = Number(flag('--some') ?? 0)
  const tree = place.snapshot()
  const project = projectOf(place, tree)
  const part = args.length === 1 && project.config.parts[args[0]] ? args[0] : null
  const files = part ? project.codeOf(part) : project.list.filter((f) => project.isCode(f) && args.some((a) => f === a || f.startsWith(a + '/')))
  if (files.length === 0) return fail('name a part or code files: gut faults keys')
  const untried = files.filter((f) => !f.endsWith('.d.ts') && cannotPlant(project, f))
  if (untried.length > 0) print(`not tried: ${namesOf(untried, 20)}: started from the disk, or no TypeScript, so gut plants nothing there. Write a wrong version by hand: gut wrong "<what is wrong>"`)
  const since = performance.now()
  const file = store.at('faults', `${part ?? 'files'}-${by}${some ? '-some' : ''}.json`)
  const last = readJson(file, [])
  const key = (f) => `${f.file}|${f.was}|${f.now}|${f.line}`
  const seen = new Set(last.filter((f) => f.noticed).map(key))
  const only = missedOnly && last.length > 0 ? (f) => !seen.has(key(f)) : null
  const tests = by === 'promises' ? project.promiseTests(reach ? null : part) : [...project.ordinaryTests(), ...project.exam(part)]
  const state = part && stateOf(store, project, tree, part)
  const on = state && `${state.code} ${state.promises}`
  const merge = (done) => [...(only ? last.filter((f) => f.noticed) : []), ...done.map((f) => ({ ...f, on }))].sort((a, b) => a.n - b.n)
  const merged = merge(await runFaults(project, by, files.filter((f) => !untried.includes(f)), tests, { only, some, alone, say: print, waiting: onPurpose(place), known: timesIn(store), onEach: (done) => writeJson(file, merge(done)) }))
  writeJson(file, merged)
  const excused = readJson(store.at('harmless.json'), {})
  const missed = merged.filter((r) => !r.noticed && !excused[key(r)])
  const harmless = merged.filter((r) => !r.noticed && excused[key(r)]).length
  const text = `${merged.length} faults planted, ${missed.length} not noticed by the ${by}, ${harmless} harmless`
  print(`${text} (${seconds(since)})`)
  if (merged.length === 0) print('  nothing was planted, so this says nothing of the promises')
  const show = (r) => print(`  ${r.n}. ${r.file}:${r.line}  ${short(r.was)}  ->  ${short(r.now) || '(taken out)'}`)
  const seenBy = missed.filter((r) => r.reached !== false)
  seenBy.slice(0, 30).forEach(show)
  if (seenBy.length > 30) print(`  … and ${seenBy.length - 30} more in ${file}`)
  const lines = Map.groupBy(missed.filter((r) => r.reached === false), (r) => r.file)
  for (const [where, all] of lines)
    print(`  nobody runs ${where}: lines ${[...new Set(all.map((r) => r.line))].join(' ')} (${all.length} faults)`)
  const theirs = new Map(readJson(store.at('faults', `${part ?? 'files'}-${by === 'tests' ? 'promises' : 'tests'}.json`), []).map((r) => [key(r), r]))
  if (theirs.size > 0) {
    const both = merged.filter((r) => theirs.has(key(r)))
    const noticed = (r, who) => (who === by ? r.noticed : theirs.get(key(r)).noticed)
    const testsOnly = both.filter((r) => noticed(r, 'tests') && !noticed(r, 'promises'))
    print(`of ${both.length} planted for both: tests noticed ${both.filter((r) => noticed(r, 'tests')).length}, promises ${both.filter((r) => noticed(r, 'promises')).length}, only the tests ${testsOnly.length}`)
    testsOnly.forEach(show)
  }
  const old = part ? merged.filter((r) => r.on !== on).length : 0
  if (old > 0) print(`  ${old} were noticed on an older version of the code or the promises, so the step is not done: gut faults ${part} asks them all`)
  else if (part && by === 'promises' && !some) openNotes(store, part).write('faults', state, missed.length === 0 && merged.length > 0, text)
  if (missed.length > 0 || merged.length === 0) process.exitCode = 1
}

/** What to type for the first open step of a part that this project can do, or null. open: the lines of openNotes that are not done. */
function nextFor(store, project, part, open, isWaiting) {
  if (isWaiting) return `gut place <folder> builder ${part}`
  const ways = {
    promises: () => `gut try ${part}`,
    wrong: () => (openWrongs(store, part).all().length > 0 ? `gut wrongs ${part}` : `gut place <folder> attacker ${part}`),
    exam: () => project.exam(part).length > 0 && `gut exam ${part}`,
    beside: () => project.config.beside && `gut beside ${part}`,
    read: () => `gut place <folder> reader ${part}`,
    faults: () => project.codeOf(part).some((f) => !cannotPlant(project, f)) && `gut faults ${part}`,
  }
  return open.map(({ step }) => ways[step]()).find(Boolean) ?? null
}

/** The lead's folder, as what has not landed is handed on from nowhere else; null when it was refused. */
function handsOn() {
  if (findPlace(process.cwd())?.about.role !== 'lead') return fail(`NO  only the lead hands work on${inFolder('lead')}`), null
  return here()
}

function sayHanded(lead, place) {
  const { handed, both, missed, kept } = lead.hand(place)
  const names = (paths) => paths.map(clean).join(', ')
  print(handed.length > 0 ? `handed ${names(handed)}` : 'nothing new to hand')
  if (kept.length > 0) print(`hidden there: ${names(kept)}`)
  if (missed.length > 0) fail(`NO  could not be written there, as when a program holds them: ${names(missed)}. gut hand again once they are free`)
  if (both.length > 0) fail(`NO  both changed ${names(both)}: they stay there as they are. gut bring "${place.root}" puts both sides together here, and what you have settled then goes with the next gut hand`)
}

/** What a new folder holds beside its version: what the lead hands to it, code without its insides, and the page to read first. */
function fillPlace(place, lead, empty) {
  const { store, root, about } = place
  const { role, part, base } = about
  if (lead) sayHanded(lead, place)
  const project = projectOf(place, groundOf(place))
  if (empty) {
    const ts = project.typescript()
    const files = project.codeOf(part).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.d.ts'))
    const read = (f) => readFileSync(join(root, f), 'utf8')
    const all = project.list.filter((f) => existsSync(join(root, f)))
    const used = namesUsedOutside(ts, files, read, all)
    const slashes = (path) => path.replaceAll('\\', '/')
    const config = project.config.types && slashes(join(project.at, project.config.types))
    const full = (f) => slashes(join(root, f))
    const types = config ? workedOutTypes(ts, config, files.map(full)) : {}
    for (const f of files) writeFileSync(join(root, f), stub(ts, read(f), used[f], types[full(f)]))
    const now = store.entries(place.snapshot())
    place.save({ emptied: Object.fromEntries(files.map((f) => [f, now.get(f)])) })
    print(`${files.length} files without their insides`)
  }
  print(`${store.short(base)} in ${root}, for the ${role}${part ? ` of ${part}` : ''}`)
  const page = writeBrief(place, project, empty)
  if (page) print(`the helper reads first: ${page}`)
}

const commands = {
  async begin() {
    const from = flag('--from')
    const config = flag('--with')
    const triedIn = flag('--tried-in')
    const [branch, folder] = args
    if (!branch || !folder) return fail('gut begin <branch> <folder> [--from <version>] [--with <gut.json>]')
    // Settings nobody may work by are refused before anything begins.
    if (config) openProject('.', JSON.parse(readFileSync(config, 'utf8')), {})
    if (existsSync(folder) && readdirSync(folder).length > 0) return fail(`${folder} is not empty`)
    const store = beginStore(process.cwd(), { branch, from, config, triedIn })
    saySettings(store)
    const place = makePlace(store, folder, 'lead')
    const project = projectOf(place, place.snapshot())
    if (triedIn) print(`tried before in ${triedIn}: its record is taken`)
    else {
      if (!(await tryIt(place, { all: true }))) return fail(`${branch} starts red: mend it in ${folder}, then: gut try`)
    }
    dayBegins(store, place.about.base)
    print(`${branch} starts at ${store.short(place.about.base)}; you lead from ${folder}; parts: ${Object.keys(project.config.parts).join(', ') || 'none'}`)
  },
  place() {
    const empty = has('--empty')
    const withMine = has('--with-mine')
    const [folder, role, part] = args
    if (!folder || !ROLES.includes(role)) return fail(`gut place <folder> <${ROLES.join('|')}> [part]`)
    const store = storeOf(process.cwd())
    // All that can be refused is, before there is a folder.
    if (part) openProject('.', store.config(), {}).part(part)
    if (empty && !part) return fail('--empty needs a part')
    const lead = withMine ? handsOn() : null
    if (withMine && !lead) return
    const marked = lead?.stillMarked() ?? []
    if (marked.length > 0) return fail(`NO  the marks of two sides still stand in ${marked.join(', ')}`)
    const place = makePlace(store, folder, role, { part, base: lead?.about.base })
    try {
      fillPlace(place, lead, empty)
    } catch (error) {
      dropPlace(place.root)
      throw error
    }
  },
  /** What changed in the lead's folder since, into one that is there. */
  hand() {
    if (!args[0]) return fail('gut hand <folder>')
    const lead = handsOn()
    if (lead) sayHanded(lead, openPlace(resolve(args[0])))
  },
  drop() {
    const anyway = has('--anyway')
    if (!args[0]) return fail('gut drop <folder> [--anyway]')
    const root = resolve(args[0])
    // Seen before it is asked what has not landed: what comes meanwhile keeps the folder.
    const mark = markPlace(root)
    const { why, how } = anyway ? { how: dropPlace(root, mark) } : dropIfKept(root, mark)
    if (why) return fail(`NO  ${why}`)
    if (how === 'gone') return print(`${args[0]} is gone`)
    if (how === 'changed') return fail(`NO  somebody wrote just now in ${args[0]} or in the folder it was handed from, so it stays as it is`)
    const { git: gitDir } = readJson(join(root, '.gut', 'place.json'))
    noteHeld(openStore(gitDir), root, mark, anyway)
    fail(`NO  a program holds ${args[0]}, so it is still there, whole. It goes after the first gut command once it is free, unless something is written there before that`)
  },
  places() {
    const clear = has('--clear')
    const store = storeOf(process.cwd())
    const own = findPlace(process.cwd())?.root
    const all = tellPlaces(store, projectOf)
    for (const { root, canGo, text } of all) print(`${canGo ? 'can go' : '      '}  ${root}\n          ${text}`)
    const free = all.filter((one) => one.canGo && one.root !== own)
    if (!clear) return print(free.length > 0 ? `${free.length} of ${all.length} hold nothing new and were not used for an hour: gut places --clear takes those away` : `${all.length} folders`)
    const words = { gone: 'is gone', changed: 'is in use again, so it stays', held: 'is held by a program, so it stays' }
    for (const { root } of free) {
      try {
        const mark = markPlace(root)
        // Looking into all of them took a while.
        print(`${root} ${words[tellPlaces(store, projectOf, root)[0]?.canGo ? (dropIfKept(root, mark).how ?? 'changed') : 'changed']}`)
      } catch (error) {
        print(`${root} stays: ${error.message}`)
      }
    }
  },
  async far() {
    const place = here()
    const { store, about } = place
    const tree = place.snapshot()
    const project = projectOf(place, tree, copyRoot(place))
    const named = args.map((file) => file.replaceAll('\\', '/'))
    const unknown = named.filter((file) => !project.promiseTests().includes(file))
    if (unknown.length > 0) return fail(`NO  no promise file is called ${unknown.join(', ')}: gut far <its path from the top of the project> ...`)
    let there = []
    if (named.length === 0) {
      // Only what has landed can be paid back: an older folder, or one with changes of its own, answers for something else.
      if (store.head() !== about.base || Object.keys(store.changed(about.base, tree)).length > 0)
        return fail('NO  this folder is not exactly what landed last: gut take, and land or put away what is changed here')
      const notes = owed(store).all()
      there = notes.filter((one) => project.files[one.file])
      owed(store).clear(notes.filter((one) => !project.files[one.file]))
      if (there.length === 0) return print('nothing is owed to the other system')
    }
    if (!project.config.far) return fail('NO  the settings name no other system (far); what was never asked there stays owed')
    // Sent from the copy, as a landing does: what somebody writes here meanwhile is not in it.
    if (!claimCopy(place)) return
    const copy = copyOf(place, tree, packagesOf(store))
    const green = greenAway(place, greenKey(store), tree)
    const keep = (lot, greens, none) => {
      // Nobody else works in the copy, and yet: an answer counts only for what was sent.
      const isSure = copy.snapshot() === tree
      green.keep(lot, isSure ? greens : [])
      if (isSure) owed(store).clear(there.filter((one) => [...greens, ...none].includes(one.file)))
    }
    const files = [...new Set(named.length > 0 ? named : there.map((one) => one.file))].sort()
    const { how, name } = await during(project.config.far.name, askFar(project, files, { known: timesIn(store), say: print, keep }))
    if (how !== 'green') fail(how === 'red' ? `NO  red on ${name}` : `still not asked on ${name}`)
  },
  async try() {
    const options = { all: has('--all'), again: has('--again'), reach: has('--reach'), untilBuilt: flag('--until-built'), order: orderOf() }
    if (options.order === null) return
    const toOpen = flag('--opens')
    const place = here()
    saySettings(place.store)
    if (!opens(place, toOpen)) return
    if (options.untilBuilt && !(['promises', 'attacker'].includes(place.about.role) && place.about.part))
      return fail(`NO  --until-built is for who writes or attacks the promises of one part${inFolder('promises', args[0] ?? place.about.part ?? '<part>')}`)
    const part = args[0] ?? null
    if (part && projectOf(place, place.snapshot()).promiseTests(part).length === 0) return fail(`NO  ${part} has no promises yet, so there is nothing to ask`)
    await tryIt(place, { ...options, part })
  },
  land,
  take() {
    const place = here()
    const isMarked = has('--marked')
    const { head, came, both, toMend = [] } = place.take(isMarked)
    const way = isMarked
      ? `it is a link or no text, or gone on one side, so there is no place for marks. gut show ${place.store.short(head)} <path> tells what landed: make yours the same, gut take, then make it yours again`
      : 'gut take --marked puts both in the file, with marks, for you to put together'
    if (both.length > 0) return fail(`${place.store.short(head)} also changed ${both.join(', ')}: ${way}`)
    print(`at ${place.store.short(head)}${came.length > 0 ? `, took ${came.slice(0, 12).join(', ')}${came.length > 12 ? ` and ${came.length - 12} more` : ''}` : ''}`)
    if (toMend.length > 0) print(`put both sides together where the marks stand: ${toMend.join(', ')}`)
  },
  bring() {
    if (!args[0]) return fail('gut bring <folder>')
    const place = here()
    if (place.about.role !== 'lead') return fail(`NO  the lead brings what others made into their own folder${inFolder('lead')}`)
    const other = openPlace(resolve(args[0]))
    const { came, both, left, lacks, giver } = place.bring(other)
    const { role, part, base } = other.about
    if (role === 'attacker' && part) {
      const tree = other.snapshot()
      const project = projectOf(other, tree)
      if ([...came, ...both].some(project.isPromise)) noteAttack(place.store, project, tree, part, 'promises of an attacker were brought', base)
    }
    print(came.length > 0 ? `brought ${came.join(', ')}` : 'nothing new there')
    if (lacks.length > 0) print(`not brought, as ${giver.from} handed it there and it is not the same here: ${lacks.map(clean).join(', ')}`)
    if (both.length > 0) fail(`put both together by hand, marked in the file where it is text: ${both.join(', ')}`)
    if (left.length > 0) fail(`NO  left there, a builder changes no promises: ${left.map(clean).join(', ')}`)
  },
  /** Another branch into the lead's folder, both sides of every file; the landing after it asks whatever either side reaches. */
  join() {
    const place = here()
    const { store, about } = place
    if (about.role !== 'lead') return fail(`NO  the lead joins branches${inFolder('lead')}`)
    if (has('--off')) {
      const anyway = has('--anyway')
      if (!about.joined) return fail('nothing is joined here')
      const since = Object.keys(store.changed(about.joined.tree, place.snapshot()))
      if (since.length > 0 && !anyway) return fail(`NO  changed here since the join, and this would undo it too: ${namesOf(since)}\n  --anyway does it all the same`)
      place.put(about.base, Object.keys(store.changed(place.snapshot(), about.base)))
      place.save({ joined: undefined, marked: [] })
      return print(`the files are as in ${store.short(about.base)} again`)
    }
    const clone = flag('--from')
    const [name] = args
    if (!name) return fail('gut join <branch> [--from <another clone>], or gut join --off')
    if (about.joined) return fail(`NO  ${about.joined.name} is joined here and has not landed: land it, or gut join --off`)
    if (Object.keys(store.changed(about.base, place.snapshot())).length > 0) return fail('NO  this folder holds changes that have not landed: land them first')
    place.take()
    const commit = clone ? store.fetch(resolve(clone), name) : store.byName(name)
    if (store.isIn(commit, about.base)) return print(`${name} is in ${store.home.branch} already`)
    const { tree, both } = store.merged(about.base, commit)
    const came = store.changed(about.base, tree)
    // What waits for its part over there waits here too, until a landing sees it green.
    const files = store.files(tree)
    const ours = store.waiting(about.base)
    const isNewThere = ({ file, name }) => {
      const here = store.text(about.base, file)
      const title = name.split(' > ').at(-1)
      return here === null || (!here.includes(title) && (store.text(commit, file) ?? '').includes(title))
    }
    const waits = Object.fromEntries(Object.entries((clone ? storeIn(resolve(clone)) : store)?.waiting(commit) ?? {})
      // One that landed here before and waits no longer was built here: it must never be excused again.
      .filter(([key, one]) => files[one.file] && (ours[key] || isNewThere(one))))
    const joined = { name, commit, waits, tree }
    place.put(tree, Object.keys(came), { joined: { ...joined, isHalf: true }, marked: both })
    place.save({ joined })
    const project = projectOf(place, tree)
    print(`${name} at ${store.short(commit)} is in this folder: ${whatLanded(project, came)}`)
    const late = Object.values(waits)
    if (late.length > 0) print(`${late.length} promises there wait for ${[...new Set(late.map((one) => one.part))].join(', ')} to be built`)
    const marked = place.stillMarked()
    const byHand = both.filter((f) => !marked.includes(f))
    if (marked.length > 0) print(`put both sides together where the marks stand: ${marked.join(', ')}`)
    if (byHand.length > 0) print(`changed on one side and gone or no text on the other, so look at each: ${byHand.join(', ')}`)
    if (both.length > 0) process.exitCode = 1
    print('gut land asks every promise either side reaches')
  },
  /** What a folder holds that the version it stands on does not, hidden files too. */
  diff() {
    const isFull = has('--full')
    const own = here({ isPast: true })
    const of = args[0] ? openPlace(resolve(args[0])) : own
    if (!mayLookInto(own, of) || (isFull && own.about.role !== 'lead')) return fail(`NO  only the lead looks into other folders or at the lines; gut diff lists what you changed here${inFolder('lead')}`)
    const { store, about } = of
    const tree = of.snapshot()
    const ground = groundOf(of)
    const changed = store.changed(ground, tree)
    for (const [file, how] of Object.entries(store.changed(about.base, ground))) if (!changed[file]) print(`handed  ${how}  ${file}`)
    for (const [file, how] of Object.entries(changed)) print(`${how}  ${file}`)
    const behind = store.landingsOn(about.base, store.head(), [])
    const unseen = Object.keys(store.files(about.base)).filter((f) => of.hidden(f)).length
    print(`${Object.keys(changed).length} files changed since ${store.short(about.base)}${behind > 0 ? `, which ${behind} landings have left behind` : ''}${unseen > 0 ? `; ${unseen} files are hidden in that folder and count as unchanged` : ''}`)
    if (isFull) print(store.patch(ground, tree))
  },
  show() {
    const [version, file] = args
    if (!version || !file) return fail('gut show <version> <file>')
    const place = findPlace(process.cwd())
    const store = storeOf(process.cwd())
    if (place?.about.role === 'builder' && !store.landedHere(version))
      return fail(`NO  a builder does not read how it was done before${inFolder('reader', place.about.part)}`)
    // As git has it: one file has no second name here.
    const path = posix.normalize(file.replaceAll('\\', '/'))
    const why = whyUnseen(place, path)
    if (why) return fail(`NO  ${path}: ${why}${inFolder('reader', place.about.part)}`)
    write(store.text(store.byName(version), path) ?? 'not there\n')
  },
  log: () => print(storeOf(process.cwd()).log()),
  back() {
    const place = here()
    const { store, about } = place
    if (Object.keys(store.changed(about.base, place.snapshot())).length > 0)
      return fail('this folder holds changes that have not landed: land them first')
    place.take()
    const wanted = store.byName(args[0])
    place.put(wanted, Object.keys(store.changed(about.base, wanted)))
    print(`the files are as in ${args[0]}, on top of ${store.short(about.base)}: land to make it so`)
  },
  lock() {
    const place = here()
    if (place.about.role === 'builder') return fail(`NO  a builder does not lock the promises${inFolder('lead')}`)
    const part = args[0] ?? place.about.part
    if (!part) return fail('gut lock <part>')
    const tree = place.snapshot()
    const file = place.store.at('locks.json')
    const { promises } = stateOf(place.store, projectOf(place, tree), tree, part)
    // Read last: that took seconds, and somebody may have locked or unlocked another part meanwhile.
    writeJson(file, { ...readJson(file, {}), [part]: promises })
    print(`the promises of ${part} are locked`)
  },
  unlock() {
    const place = here()
    if (place.about.role !== 'lead') return fail(`NO  only the lead unlocks promises${inFolder('lead')}`)
    const file = place.store.at('locks.json')
    const locks = readJson(file, {})
    if (!args[0] || !locks[args[0]]) return fail(`gut unlock <part>; locked now: ${Object.keys(locks).join(', ')}`)
    delete locks[args[0]]
    writeJson(file, locks)
    print(`the promises of ${args[0]} may change`)
  },
  wrong() {
    const place = here()
    const { store, about } = place
    const part = flag('--part') ?? about.part
    const instead = flag('--instead-of')
    const words = args.join(' ')
    if (!words) return fail('gut wrong "<what is wrong>" [--instead-of <number>] in a place made for a part')
    if (!part) return fail(`this place is made for no part${inFolder('attacker', '<part>')}`)
    const kept = openWrongs(store, part)
    const old = kept.all().find((w) => String(w.n) === instead)
    if (instead && !old) return fail(`NO  no wrong version of ${part} has the number ${instead}; your change is still here`)
    const tree = place.snapshot()
    const project = projectOf(place, tree)
    const right = groundOf(place)
    const changed = Object.keys(store.changed(right, tree))
    const code = changed.filter((f) => project.isCode(f))
    if (code.length === 0) return fail('no code is changed here')
    const files = store.files(right)
    if (code.some((f) => !files[f] || !project.files[f])) return fail('a wrong version only changes files that exist')
    // Only the code: promises written in the meantime stay where they are.
    place.put(right, code)
    const n = kept.add(words, store.patch(place.snapshot(), tree))
    if (old) {
      kept.save({ ...old, again: n })
      print(`${old.n} is made again as ${n}`)
    }
    if (about.role !== 'builder') noteAttack(store, project, tree, part, words, about.base)
    print(`kept as ${n}; the right code is back. Show them all to the promises: gut wrongs`)
  },
  wrongs,
  harmless() {
    const [part, which, ...why] = args
    if (why.length === 0) return fail('gut harmless <part> <w and number of a wrong version, or number of a fault> "<why>"')
    const { store } = here()
    if (/^w\d+$/.test(which)) {
      const kept = openWrongs(store, part)
      const one = kept.all().find((w) => `w${w.n}` === which)
      if (!one) return fail(`no wrong version ${which}`)
      kept.save({ ...one, harmless: why.join(' ') })
      return print('noted')
    }
    const fault = readJson(store.at('faults', `${part}-promises.json`), []).find((r) => String(r.n) === which && !r.noticed)
    if (!fault) return fail(`no unnoticed fault ${which} in the last run of ${part}`)
    const file = store.at('harmless.json')
    writeJson(file, { ...readJson(file, {}), [`${fault.file}|${fault.was}|${fault.now}|${fault.line}`]: why.join(' ') })
    print('noted')
  },
  async found() {
    const place = here()
    const { store, about } = place
    const words = args.join(' ')
    if (!words) return fail('gut found "<who is hurt, and how>"')
    const tree = place.snapshot()
    const project = projectOf(place, tree)
    const files = Object.keys(ownIn(place, tree)).filter((f) => project.isPromise(f) && project.isTest(f) && project.files[f])
    if (files.length === 0) return fail(`write the red test under ${project.config.promises} first`)
    const run = await runTests(project, 'promises', files, { say: print })
    if (run.silent.length === files.length) return fail('no test ran in it: that shows no fault')
    if (run.ok) return fail('it is green here: that shows no fault')
    const folder = store.at('found', `${about.part ?? 'all'}-${Date.now().toString(36)}`)
    for (const f of files) {
      mkdirSync(join(folder, f, '..'), { recursive: true })
      copyFileSync(join(place.root, f), join(folder, f))
    }
    writeJson(join(folder, 'about.json'), { words, part: about.part, red: run.failed.map((f) => f.name) })
    noteReds(store, [run])
    print(`kept, ${run.failed.length} red: ${folder}`)
  },
  read() {
    const place = here()
    const { store, about } = place
    if (about.role !== 'reader') return fail(`only a reader says this${inFolder('reader', about.part ?? '<part>')}`)
    const at = flag('--at')
    if (args.length === 0) return fail('gut read "<what you found>" [--at <version>] in a place made for a part')
    if (!about.part) return fail(`this place is made for no part${inFolder('reader', '<part>')}`)
    const tree = at ? store.byName(at) : groundOf(place)
    const state = stateOf(store, projectOf(place, tree), tree, about.part)
    // What was handed was read as it is there, and only a landing makes that old.
    const now = handedAt(place, store.head())?.tree ?? store.head()
    const newest = stateOf(store, projectOf(place, now), now, about.part)
    if (!at && (state.code !== newest.code || state.promises !== newest.promises))
      return fail(`${about.part} changed since your place was made: gut take and read that, or say what you read with --at <version>`)
    // What was handed is in no version yet.
    openNotes(store, about.part).write('read', state, true, args.join(' '), at || tree === about.base ? tree : undefined)
    print('noted')
  },
  async exam() {
    const from = args.find((a) => existsSync(join(a, '.gut', 'place.json')))
    const own = here()
    if (own.about.hidden.length > 0) return fail(`the exam is for the lead${inFolder('lead')}`)
    const of = from ? openPlace(resolve(from)) : own
    const part = args.find((a) => a !== from) ?? of.about.part
    const { store } = own
    const tree = of.snapshot()
    const project = projectOf(own, tree)
    const files = project.exam(part)
    if (files.length === 0) return fail('no hidden tests for this part in gut.json')
    let place = own
    const away = join(mkdtempSync(join(tmpdir(), 'gut-exam-')), 'place')
    try {
      if (of !== own) place = makePlace(store, away, 'lead', { tree })
      const run = await say(`exam, ${files.length} files`, runTests({ ...project, root: place.root, at: join(place.root, project.config.package) }, 'exam', files, { say: print }))
      const isNone = isSilent(files, run.silent)
      if (part) openNotes(store, part).write('exam', stateOf(store, project, tree, part), run.ok && !isNone, isNone ? NOTHING : run.ok ? run.text : `${run.failed.length} red`)
      if (!run.ok) process.exitCode = 1
    } finally {
      // The sweep takes what stays, and never goes through its links.
      clearUp(() => (!existsSync(away) || dropPlace(away) === 'gone') && rmdirSync(join(away, '..')))
    }
  },
  async beside() {
    const place = here()
    const { store } = place
    const count = Number(flag('--count') ?? 200)
    const first = Number(flag('--first') ?? 0)
    const old = store.byName(flag('--old') ?? store.home.start)
    const part = args[0] ?? place.about.part
    const tree = place.snapshot()
    const project = projectOf(place, tree)
    const byHand = flag('--by-hand')
    if (byHand) {
      if (!part || place.about.role !== 'lead') return fail(`only the lead notes a comparison by hand, for one part${place.about.role === 'lead' ? '' : inFolder('lead')}`)
      openNotes(store, part).write('beside', stateOf(store, project, tree, part), true, `by hand: ${byHand}`)
      return print('noted')
    }
    if (!project.config.beside) return fail('gut.json names no "beside" file with history(seed)')
    const folder = store.oldFolder(old)
    const since = performance.now()
    const { wrong, steps, lines, lived } = await runBeside(project, folder, { count, first, say: print })
    const isOk = wrong.length === 0 && lived > 0
    const text = `${count} histories, ${steps} steps, ${wrong.length} differ${lived === count ? '' : `, ${count - lived} had no step or broke on both sides`}`
    print(`${isOk ? 'ok ' : 'NO '} old beside new (${seconds(since)}): ${text}`)
    if (wrong.length > 0) print(lines.join('\n') + `\n  all: ${wrong.slice(0, 30).map((w) => w.seed).join(' ')}`)
    if (part) openNotes(store, part).write('beside', stateOf(store, project, tree, part), isOk, text)
    if (!isOk) process.exitCode = 1
  },
  async night() {
    const { store, about } = here()
    if (about.role !== 'lead') return fail(`NO  only the lead asks for the night${inFolder('lead')}`)
    const night = await askNight(store, { isByHand: true, say: print })
    if (!night) return fail('NO  a night is at work already; its answer stands at the top of your next command after it')
    print(night.text)
    if (!night.isGreen) process.exitCode = 1
  },
  train: () => fail('gut train is gut night now: nothing was asked'),
  /** The old tests, for who sees them: those the change touches, or a few more of them put on record. */
  async old() {
    const place = here()
    const { store, about } = place
    const isRecording = has('--record')
    const most = Number(flag('--most') ?? (isRecording ? 100 : 60))
    if (!(most > 0)) return fail('--most <how many files>')
    if (place.about.hidden.length > 0) return fail(`NO  a ${about.role} does not see the old tests${inFolder('reader', about.part)}`)
    const tree = place.snapshot()
    const project = projectOf(place, tree)
    const old = project.oldTests()
    if (old.length === 0) return print('this project has no old tests in hidden folders')
    const uses = store.oldUses()
    const changed = store.changed(about.base, tree)
    const named = args.length > 0 ? old.filter((f) => args.some((a) => f.includes(a.replaceAll('\\', '/')))) : null
    // Those never recorded first, then the oldest record: a run that was stopped goes on where it was.
    const wanted = named ?? (isRecording
      ? [...old].sort((a, b) => (uses[a]?.at ?? 0) - (uses[b]?.at ?? 0))
      : oldTestsFor(place, project, tree, changed, old).list.map(({ test }) => test))
    const files = wanted.slice(0, most)
    if (files.length === 0) return print('no old test touches what changed here')
    const known = timesIn(store)
    const reds = []
    const LOT = 20
    const lots = Array.from({ length: Math.ceil(files.length / LOT) }, (_, n) => files.slice(n * LOT, (n + 1) * LOT))
    sayLong(lots, { ...uses, ...known }, { lanes: project.config.lanes })
    for (let n = 0; n < files.length; n += LOT) {
      const lot = files.slice(n, n + LOT)
      const run = await say(`${Math.min(n + LOT, files.length)} of ${files.length} files`, runTests(project, 'exam', lot, { say: print, known, train: true, among: { before: n, all: files.length } }))
      if (run.hung) return fail('a run did not end: what was answered before it is on record')
      reds.push(...run.failed)
      const red = new Set(run.failed.map((f) => f.file))
      const seen = lot.flatMap((f) => (run.uses[f]?.loaded ? [[f, { ...withoutHits(run.uses[f]), at: Date.now(), red: red.has(f) }]] : []))
      // A red one is recorded too, or a recording would begin with it for ever.
      store.saveOldUses(recordAfter(store.oldUses(), { uses: Object.fromEntries(seen), waited: run.failed }))
      writeFileSync(redsFile(place), reds.map(redInFull).join('\n'))
    }
    const now = store.oldUses()
    print(`${files.length} files asked${files.length < wanted.length ? `, ${wanted.length - files.length} left out (--most ${most})` : ''}; ${old.filter((f) => now[f]).length} of ${old.length} old tests are on record`)
    if (reds.length > 0) {
      sayReds([], [{ failed: reds, waited: [] }])
      fail(`every red in full: ${redsFile(place)}`)
    }
  },
  async each() {
    const place = here()
    const again = has('--again')
    const isGreen = await askEach(place, { again, waiting: waitingFor(place.store, place.about, false), say: print, projectOf })
    if (!isGreen) process.exitCode = 1
  },
  async quick() {
    const place = here()
    const { store, about } = place
    const names = flag('--only')
    const late = Number(flag('--late') ?? 4) * 60_000
    const busy = has('--busy')
    if (!(late > 0)) return fail('--late <minutes>')
    const order = orderOf()
    if (order === null) return
    const began = Date.now()
    const tree = place.snapshot()
    const project = projectOf(place, tree)
    const files = project.promiseTests().filter((f) => !place.hidden(f) && args.some((a) => f.includes(a.replaceAll('\\', '/'))))
    if (args.length === 0 || files.length === 0) return fail('which files? gut quick <part of a file name> ...')
    print(`these: ${files.slice(0, 12).map((f) => f.split('/').slice(-2).join('/')).join(', ')}${files.length > 12 ? ' ...' : ''}`)
    const changed = store.changed(about.base, tree)
    tellOldTests(place, project, tree, changed)
    sayNotAsked(project, Object.keys(changed))
    forgetReds(place)
    const known = timesIn(store)
    // Files asked whole, once and in any order: what had answered when such a run was stopped is not asked again.
    const isPlain = names === undefined && !busy && order === undefined
    const asked = { key: greenKey(store), tree, files }
    const answered = isPlain ? stillGreenFiles(place, project, 'quick', asked) : {}
    const before = files.every((f) => answered[f]) ? {} : answered
    const toAsk = files.filter((f) => !before[f])
    if (toAsk.length < files.length) print(`green already in a run that was stopped, and nothing they use has changed: ${namesOf(files.filter((f) => before[f]))}`)
    sayLong([toAsk], known, { lanes: project.config.lanes, times: busy ? TIMES : 1, isPart: names !== undefined })
    await beginHere(print)
    // What a landing refuses for sure is told to who can mend it. A file in no part is for the lead, so it is only said.
    const cheap = Promise.all(ownChecks(project, Object.keys(changed), place.gitEnv).map(async ({ name, go }) => {
      if (name !== 'parts') return sayCheck(name, go())
      const { ok, text } = await go()
      if (!ok) print(`    ${text}`)
      return { ok: true, name }
    }))
    const waiting = waitingFor(store, about, false)
    const note = isPlain ? noteAnswers(place, 'quick', { key: asked.key, tree, since: began, files: before }) : () => {}
    const hear = (run) => {
      note(run)
      if (run.failed.some((f) => !(waitKey(f) in waiting))) dropGreen(place, tree)
    }
    const run = await say(`${toAsk.length} files`, runTests(project, 'promises', toAsk, { say: print, known, names, quick: true, late, waiting, seed: order, busy, hear }))
    noteReds(store, [run])
    // One that ran out of its minutes has told its reds as they came, and says nothing of the rest.
    if (!run.hung || !isPlain) dropGreens(place, run)
    if (!run.hung && isPlain) endAnswers(place, 'quick')
    if (run.failed.length > 0) dropGreen(place, tree)
    // Also why a waiting one is red: who writes it must see that it is red for its own reason.
    const reds = [...run.failed, ...(run.waited ?? [])]
    writeFileSync(redsFile(place), reds.map(redInFull).join('\n'))
    if (reds.length > 0) {
      for (const f of run.waited ?? []) print(`    waiting ✗ ${f.name}\n      ${(f.error ?? '').trim().split('\n')[0].slice(0, 240)}`)
      print(`    every red in full: ${redsFile(place)}`)
    }
    const checks = await cheap
    const silent = run.hung ? [] : toAsk.filter((f) => !run.seen.some((s) => s.file === f && s.ran > 0) && !run.failed.some((x) => x.name === '(stopped)' && x.file === f))
    const left = [
      ...(run.waited ?? []).map((f) => `red and waiting until ${waiting[waitKey(f)].part ?? 'its part'} is built: ${f.name} (${f.file})`),
      ...(silent.length > 0 ? [`nothing ran in ${silent.join(', ')}`] : []),
      ...(run.hung ? [`no answer within ${late / 60_000} minutes, so nothing is known of ${isPlain ? 'those that had not answered: type the same again and only they are asked' : `these ${files.length} files: ask fewer at once`}, or give them longer with --late <minutes>`] : []),
    ]
    sayLeft()
    print(`asked: only ${names ? `what is named ${names} in ` : ''}these ${files.length} files; gut try asks all that the change reaches`)
    if (left.length > 0) print(`not the whole answer:\n  ${left.join('\n  ')}`)
    if (checks.some((one) => !one.ok)) sayReds(checks)
    if (!run.ok || checks.some((one) => !one.ok)) process.exitCode = 1
  },
  settings() {
    if (!args[0]) return fail('gut settings <gut.json>')
    const store = storeOf(process.cwd())
    openProject(store.home.top, JSON.parse(readFileSync(args[0], 'utf8')), {})
    store.giveSettings(args[0])
    print('new settings, for every place')
    saySettings(store)
  },
  /** One more path for a part, in the settings at work and in the file they came from. */
  part() {
    const isNew = has('--new')
    const [asked, name] = args
    if (!asked || !name) return fail('gut part <file or folder> <part> [--new]')
    const { store, root, about } = here()
    if (about.role !== 'lead') return fail(`NO  the lead says which part a file belongs to${inFolder('lead')}`)
    const path = relative(root, resolve(root, asked)).replaceAll('\\', '/')
    if (path === '' || path.startsWith('..') || isAbsolute(path)) return fail(`NO  ${asked} is no file or folder inside ${root}`)
    const from = store.settingsFrom()
    const files = [store.at('gut.json'), ...(from && existsSync(from) ? [from] : [])]
    const all = files.map((file) => readJson(file, {}))
    for (const config of all) {
      const part = config.parts?.[name]
      if (!part && !isNew) return fail(`NO  there is no part ${name}; there are: ${Object.keys(config.parts ?? {}).join(', ') || 'none'}. A new one: gut part ${path} ${name} --new`)
      // A part without `code` has all of it.
      if (part && !(part.code?.some((x) => isIn(path, x)) ?? true)) part.code.push(path)
      if (!part) config.parts = { ...config.parts, [name]: { code: [path] } }
    }
    files.forEach((file, n) => writeJson(file, all[n]))
    print(`${path} belongs to ${name}, ${files.length > 1 ? `also in ${from}` : 'but the file the settings came from is gone or not known: write it there too'}${existsSync(join(root, path)) ? '' : '; nothing lies there yet'}`)
  },
  faults,
  status() {
    const isWaiting = has('--waiting')
    const store = storeOf(process.cwd())
    saySettings(store)
    const place = findPlace(process.cwd())
    const tree = place ? place.snapshot() : store.head()
    const project = openProject(place?.root ?? store.home.top, store.config(), store.files(tree))
    const parts = args.length > 0 ? args : Object.keys(project.config.parts)
    const waiting = Object.values(store.waiting(store.head()))
    args.forEach(project.part) // a name that is none is no empty list
    if (isWaiting) return sayWaiting(waiting, args)
    const locks = readJson(store.at('locks.json'), {})
    let missing = 0
    for (const part of parts) {
      const { short: isShort, exam } = project.part(part)
      const lines = openNotes(store, part).lines(stateOf(store, project, tree, part), isShort).filter((l) => l.step !== 'exam' || exam.length > 0)
      const open = lines.filter((l) => l.how !== 'done')
      const late = waiting.filter((w) => w.part === part)
      missing += open.length
      const next = args.length === 0 ? nextFor(store, project, part, open, late.length > 0) : null
      print(`${open.length === 0 ? 'done' : `${lines.length - open.length} of ${lines.length}`}  ${part}${locks[part] ? ', locked' : ''}${next ? `  next: ${next}` : ''}`)
      if (args.length === 0) continue
      if (late.length > 0) print(`   ${late.length} promises wait until it is built (${late[0].why})`)
      late.forEach((w) => print(`      ${w.name}`))
      const marks = { done: 'x', red: '!', old: '~', never: ' ' }
      for (const l of lines) print(`   [${marks[l.how]}] ${l.words}${l.how === 'old' ? ', but something changed since' : ''}${l.text ? `: ${short(l.text)}` : ''}`)
    }
    sayOwed(store, project, print)
    if (args.length > 0 && missing > 0) process.exitCode = 1
  },
  used() {
    const days = Number(args[0] ?? 7)
    if (!(days > 0)) return fail('gut used [days]')
    const lines = usedWords(days)
    print(lines.length > 0 ? lines.join('\n') : `nothing ran here in the last ${days} days`)
  },
  pack() {
    print(`${storeOf(process.cwd()).packUses(6 * 3600e3)} lists packed`)
  },
  pause() {
    const why = clean(args.join(' ')).trim()
    if (!why) return fail('say why, for whoever waits: gut pause "<why>"')
    if (!pause(why)) return fail(`NO  ${pauseWords() ?? 'it was paused, and went on just now'}`)
    print('paused: what runs here comes to its end, and no run begins until gut go; the MacBook is asked meanwhile')
  },
  go() {
    const words = pauseWords()
    endPause()
    print(words ? 'the pause is over' : 'nothing is paused')
  },
  /** What everybody runs, and what of this clone of gut they do not. */
  '--version'() {
    const own = dirname(import.meta.dirname)
    const clone = basename(dirname(own)) === '.given' ? dirname(dirname(own)) : own
    const now = join(clone, '.given', 'now')
    if (!existsSync(now)) return print('nothing was given out here: this clone of gut runs its own files')
    const version = readFileSync(now, 'utf8').trim()
    const missing = gitText(['-C', clone, 'log', '--abbrev=10', '--format=  %h %s', `${version}..HEAD`]).split('\n').filter(Boolean)
    print(`everybody runs ${version}`)
    print(missing.length === 0 ? 'nothing is missing in it' : [`${missing.length} commits are not given out:`, ...missing.map((line) => `  ${line.trim()}`)].join('\n'))
  },
  async slot() {
    const first = args[0] === '--first'
    const at = args.indexOf('--')
    const run = args.slice(at + 1)
    if (at < 0 || run.length === 0) return fail('gut slot -- <file.mjs> <arguments>')
    const { slots = 2 } = findPlace(process.cwd())?.store.config() ?? {}
    const { code } = await withSlot(slots, () => runNode(run, { cwd: process.cwd(), hear: write }), { say: print, loose: true, ...(first && { first }) })
    process.exitCode = code
  },
}

let store = null
let night = null
try {
  store = storeOf(process.cwd())
  if (command !== 'train') {
    if (findPlace(process.cwd())?.about.role === 'lead') tellNight(store)
    if (command !== 'night') night = startNight(store)
  }
  putBackAside(store, print)
} catch {
  // outside every project, or in one that has no day yet
}
if (['try', 'land', 'each', 'night', 'wrongs', 'faults', 'slot'].includes(command)) sweepNow(store, print)
if (['try', 'land', 'quick'].includes(command)) whatCame = watchTemp(store)
if (['try', 'land', 'quick', 'old', 'each', 'night', 'far'].includes(command)) keepTalking()
try {
  // Taking an earlier day's folder away has to work from inside another one of that day.
  const used = command === 'drop' ? null : findPlace(process.cwd(), { isPast: true })
  if (used) usePlace(used.root)

  if (commands[command]) await commands[command]()
  else {
    print(HELP)
    if (command) process.exitCode = 1
  }
} catch (error) {
  fail(process.env.GUT_DEBUG ? error.stack : `NO  ${error.message}`)
}
sayLeft()
try {
  if (store) takeHeld(store, print)
} catch {
  // a command never fails because of a folder that was dropped before
}
await night
process.exit()
