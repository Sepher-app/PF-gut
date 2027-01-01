// Every part's promises once, one part after the other, for after a big change such as a renaming. What each part
// answered is kept in the place, for exactly these files, so a second call goes on where the first was stopped.
import { join } from 'node:path'
import { runTests } from './checks.mjs'
import { dropGreens, recordAfter } from './greens.mjs'
import { openNotes, stateOf } from './notes.mjs'
import { NOTHING, isSilent, sayLong, timesOf } from './says.mjs'
import { readJson, writeJson } from './store.mjs'

const LOOSE = 'in no part'

export async function askEach(place, { again, waiting, say, projectOf }) {
  const { store, root } = place
  const file = join(root, '.gut', 'each.json')
  const tree = place.snapshot()
  const project = projectOf(place, tree)
  const mayRun = (files) => files.filter((f) => !place.hidden(f))
  const parts = Object.keys(project.config.parts).map((name) => [name, mayRun(project.promiseTests(name))])
  const owned = new Set(parts.flatMap(([, files]) => files))
  const slow = ([, files]) => Number(files.some(project.isSeldom))
  const all = [...parts, [LOOSE, mayRun(project.promiseTests()).filter((f) => !owned.has(f))]].filter(([, files]) => files.length > 0).sort((a, b) => slow(a) - slow(b))
  const kept = again ? null : readJson(file, null)
  const answers = kept?.tree === tree ? kept.answers : {}
  const before = Object.keys(answers).length
  if (before > 0) say(`${before} answered before on exactly these files (gut each --again asks them too)`)
  const isLanded = tree === store.treeOf(place.about.base, '')
  const left = all.filter(([name]) => !answers[name])
  sayLong(left.map(([, files]) => files), readJson(store.at('times.json'), {}), { lanes: project.config.lanes })
  const among = { before: 0, all: left.reduce((sum, [, files]) => sum + files.length, 0) }
  for (const [name, files] of left) {
    const since = Date.now()
    const known = readJson(store.at('times.json'), {})
    const run = await runTests(project, 'promises', files, { known, say, waiting, among: { ...among } }).catch((error) => ({ ok: false, text: error.message, failed: files.map((f) => ({ file: f })), waited: [], seen: [], uses: {} }))
    if (place.snapshot() !== tree) throw new Error('files changed during the run: gut each begins again on what is there now')
    among.before += files.length
    const isNone = isSilent(files, run.silent)
    say(`${!run.ok ? 'NO ' : isNone ? '-- ' : 'ok '} ${name} (${((Date.now() - since) / 1000).toFixed(1)} s): ${run.text}`)
    dropGreens(place, run)
    answers[name] = { ok: run.ok, isNone, red: [...new Set(run.failed.map((f) => f.file || f.name))] }
    writeJson(file, { tree, answers })
    writeJson(store.at('times.json'), { ...readJson(store.at('times.json'), {}), ...timesOf(run.seen) })
    if (isLanded) store.saveUses(place.about.base, recordAfter(store.uses(place.about.base), run))
    const isHeld = run.ok && run.waited.length === 0 && !isNone
    if (name !== LOOSE) openNotes(store, name).write('promises', stateOf(store, project, tree, name), isHeld, isHeld ? run.text : isNone ? NOTHING : run.ok ? `${run.waited.length} wait until the part is built` : 'red')
  }
  const red = all.filter(([name]) => !answers[name].ok).map(([name]) => name)
  const none = all.filter(([name]) => answers[name].isNone).map(([name]) => name)
  say('asked: the promises of every part, slow ones too; left out: ordinary tests (gut try --all) and old ones (gut old)')
  say(`${all.length - red.length - none.length} of ${all.length} green`)
  if (none.length > 0) say(`no test ran here of ${none.join(', ')}, so nobody knows about ${none.length === 1 ? 'it' : 'them'}`)
  for (const name of red) say([`red: ${name}`, ...answers[name].red].join('\n  '))
  return red.length === 0
}
