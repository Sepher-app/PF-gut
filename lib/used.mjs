// What the computer's queue was used for, from the lines it writes (note in slots.mjs): when, seconds waited, seconds held,
// the command and its first word, the folder.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { slotsFolder } from './hold.mjs'
import { clean } from './says.mjs'

/** One line for each command of the last days, the one that ran longest in all first. A line that a stop cut off, or of no command, is not counted. */
export function usedWords(days) {
  const file = join(slotsFolder(), 'used.tsv')
  const since = Date.now() - days * 86_400_000
  const runs = (existsSync(file) ? readFileSync(file, 'utf8') : '').split('\n').flatMap((line) => {
    const [at, waited, held, command, folder] = line.split('\t')
    return folder && Date.parse(at) >= since ? [{ command: clean(command), waited: Number(waited), held: Number(held) }] : []
  })
  const sum = (all, what) => all.reduce((sum, one) => sum + one[what], 0)
  const groups = [...Map.groupBy(runs, ({ command }) => command)].sort(([, a], [, b]) => sum(b, 'held') - sum(a, 'held'))
  const wide = Math.max(0, ...groups.map(([command]) => command.length))
  return groups.map(([command, all]) => {
    const held = all.map((one) => one.held).sort((a, b) => a - b)
    const at = (share) => held[Math.ceil(share) - 1]
    return `${command.padEnd(wide)}  ${all.length} runs, middle ${at(all.length / 2)} s, one in ten over ${at((9 * all.length) / 10)} s, waited ${sum(all, 'waited')} s in all`
  })
}
