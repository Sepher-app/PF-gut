// Keeps the lock of the whole computer for whoever started it, and gives it back when they end, however they end: its
// input closes then. A program of its own, so that long work without a pause in the holder never looks like a death.
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { heldBy, holdFile, pauseWords, slotsFolder } from './hold.mjs'

const [why = 'somebody', mac] = process.argv.slice(2)
const token = randomUUID()
let isMine = false

function leave() {
  try {
    if (isMine && JSON.parse(readFileSync(holdFile(), 'utf8')).token === token) rmSync(holdFile(), { force: true })
  } catch {
    // gone already
  }
  process.exit(0)
}
process.stdin.on('end', leave).on('error', leave).resume()
process.stdout.on('error', leave)

mkdirSync(slotsFolder(), { recursive: true })
let told = null
function take() {
  const other = heldBy()
  const waits = other ? `the whole computer is held for ${other.why}` : pauseWords()
  if (!waits)
    try {
      // Without `here` it holds the MacBook too, as an older gut wrote it.
      writeFileSync(holdFile(), `${JSON.stringify({ pid: process.pid, token, why, since: Date.now(), ...(!mac && { here: true }) })}\n`, { flag: 'wx' })
      isMine = true
      console.log(JSON.stringify({ token }))
      setInterval(() => {
        try {
          utimesSync(holdFile(), new Date(), new Date())
        } catch {
          // held by another program for a moment
        }
      }, Number(process.env.GUT_BEAT ?? 5000))
      return
    } catch (error) {
      if (!['EEXIST', 'EPERM', 'EBUSY'].includes(error.code)) throw error
    }
  if (waits && waits !== told) console.log(JSON.stringify({ waits: (told = waits) }))
  setTimeout(take, 500)
}
take()
