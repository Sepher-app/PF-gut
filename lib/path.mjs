// The PATH a test gets. Git Bash puts Git's own folders first and PowerShell leaves them out, so the same promise
// found other tools, or none, by the shell gut was started from. On Windows they now always come first.
import { win32 } from 'node:path'

const TOOLS = ['mingw64\\bin', 'usr\\bin', 'bin']
const flat = (path) => win32.normalize(path || '.').replace(/\\+$/, '').toLowerCase()

/** The folder Git for Windows lies in, by what the caller's PATH names of it, or else where its installer puts it. */
function gitFolder(folders, env, exists) {
  const named = folders.map((one) => /^(.+?)[\\/](?:cmd|bin|usr[\\/]bin|mingw64[\\/]bin)[\\/]*$/i.exec(one)?.[1])
  const usual = [env.ProgramFiles && `${env.ProgramFiles}\\Git`, env.LOCALAPPDATA && `${env.LOCALAPPDATA}\\Programs\\Git`]
  return [...named, ...usual].filter(Boolean).find((top) => exists(`${top}\\cmd\\git.exe`) && exists(`${top}\\usr\\bin`))
}

export function samePath({ platform, env, exists }) {
  const keys = Object.keys(env).filter((key) => key.toLowerCase() === 'path')
  const folders = keys.flatMap((key) => env[key].split(';'))
  const git = platform === 'win32' && gitFolder(folders, env, exists)
  if (!git) return { ...env }
  const first = TOOLS.map((name) => `${git}\\${name}`).filter(exists)
  const isFirst = new Set(first.map(flat))
  const rest = Object.fromEntries(Object.entries(env).filter(([key]) => !keys.includes(key)))
  return { ...rest, [keys[0] ?? 'Path']: [...first, ...folders.filter((one) => !isFirst.has(flat(one)))].join(';') }
}
