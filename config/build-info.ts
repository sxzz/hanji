import { execFileSync } from 'node:child_process'
import process from 'node:process'

function resolveSha(): string {
  if (process.env.HANJI_BUILD_SHA) return process.env.HANJI_BUILD_SHA
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return ''
  }
}

export const BUILD_INFO = {
  builtAt: new Date().toISOString(),
  sha: resolveSha(),
}
