// The page a helper reads first: gut knows the role, the folder, the part and the commands, so nobody writes them by hand.
import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROLE = {
  promises: {
    title: 'You write the promises',
    may: (part) => `Change only ${part.promises}. You may read today's code; the old tests are not in this folder. Say what a person or another program sees, never how the code does it.`,
    steps: (part, name) => [
      'gut quick <part of a file name>       while you write: a few files, seconds',
      'gut quick ... --order <n>             the same order as a red that names one',
      `gut try ${name}                       all promises of the part`,
      `gut land "<why>"                      when it is green; what today's code cannot keep yet: --until-built "<why it is red>"`,
    ],
    done: 'Every promise was red once, on missing or broken code. A landing names those that never were.',
  },
  attacker: {
    title: 'You attack the promises',
    may: (part) => `Break ${part.code} in this folder, one wrong version after another, and add promises under ${part.promises} for what gets through. Never land wrong code.`,
    steps: (part, name) => [
      'gut wrong "<what is wrong>"           keeps this wrong version and puts the right code back',
      `gut wrongs ${name}                    shows all of them to the promises`,
      `gut harmless ${name} w<number> "<why>"   nobody could ever notice this one`,
      'gut land "<why>"                      the new promises',
    ],
    done: 'Every wrong version is noticed or harmless, and what you landed was red on a wrong one.',
  },
  builder: {
    title: 'You build from the promises',
    may: (part) => `Change only ${part.code}. Read ${part.promises} and never change it: when a promise seems wrong, or two contradict, stop and say which. Never write code that recognises a test.`,
    steps: (part, name) => [
      'gut quick <part of a file name>       while you build: a few files, seconds',
      'gut try                               everything your change reaches',
      `gut try ${name}                       all promises of the part`,
      'gut land "<why>" --guesses "<every limit, timeout, word or rule no promise asked for>"   or --no-guesses',
    ],
    done: 'It has landed, and every guess and doubt is in your last message.',
  },
  reader: {
    title: 'You read what others wrote',
    may: (part) => `You wrote none of this. Read ${part.code} and ${part.promises}. You land nothing; try things in your own scratch folder.`,
    steps: () => [
      'gut found "<who is hurt, and how>"    keeps your new test, which has to be red here',
      'gut read "<what you found>"           at the end, also when you found nothing',
    ],
    done: 'Your last message says who is hurt, the worst first, how to see it, and what you checked and found right.',
  },
}

/** Where the long pages lie: beside this file, or above the copy that was given out. */
function longPage(role) {
  for (let at = dirname(dirname(fileURLToPath(import.meta.url))), n = 0; n < 3; at = dirname(at), n++)
    if (existsSync(join(at, 'briefs', `${role}.md`))) return join(at, 'briefs', `${role}.md`)
  return null
}

/** Writes the page into the folder, where it never lands, and returns its path; null for the lead. */
export function writeBrief(place, project, isEmpty) {
  const { role, part: name, hidden } = place.about
  const words = ROLE[role]
  if (!words) return null
  const own = name ? project.part(name) : { code: project.config.code, promises: [project.config.promises] }
  const part = { code: own.code.join(', '), promises: own.promises.join(', ') }
  const long = longPage(role)
  const lines = [
    `# ${words.title}${name ? `: ${name}` : ''}`,
    '',
    'Your goal is in the message that started you. This page holds for every helper in this role.',
    '',
    `- Work only in \`${place.root}\`. ${words.may(part)}`,
    ...(isEmpty ? ['- The code here has names and no insides: what it does is for the promises to say.'] : []),
    ...(hidden.length > 0 ? [`- Not in this folder: ${hidden.join(', ')}. Do not look for them, and do not take a count made here for the whole.`] : []),
    `- Logs and tries go in \`${join(place.root, '.gut', 'own')}\`, never in the shared temporary folder. Delete only files you made, each by its name: never a wildcard, never a folder others may use.`,
    '- Do not open the folders of other helpers. Git does not work here, on purpose; `gut diff` lists what you changed.',
    '- One run at a time. After a red read `.gut/reds.txt` before you run anything again.',
    '',
    '```',
    ...words.steps(part, name ?? '<part>'),
    '```',
    '',
    `Done: ${words.done}`,
    ...(long ? ['', `The long page of this role: \`${long}\`. It says how to do it well.`] : []),
    '',
  ]
  const file = join(place.root, '.gut', 'BRIEF.md')
  writeFileSync(file, lines.join('\n'))
  return file
}
