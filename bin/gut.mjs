#!/usr/bin/env node
// Everybody who calls gut runs the version that was given out last, never what somebody is changing here right now.
// A clone where nothing was given out (who works on gut has one) runs its own files. GUT_OWN=1 does so anywhere.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const top = dirname(dirname(fileURLToPath(import.meta.url)))
const now = join(top, '.given', 'now')
/** The name changes in one step, but Windows may refuse to read it at that moment: never the open files instead. */
function given() {
  if (process.env.GUT_OWN === '1' || !existsSync(dirname(now))) return null
  for (let n = 0; ; n++)
    try {
      return readFileSync(now, 'utf8').trim()
    } catch (error) {
      if (n > 40) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25)
    }
}
const version = given()
await import(pathToFileURL(join(version ? join(top, '.given', version) : top, 'lib', 'commands.mjs')).href)
