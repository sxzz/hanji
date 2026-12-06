import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ASSET_URLS,
  parseSourceLock,
  SOURCE_LOCK_PATH,
  type LockedAsset,
} from '../scripts/sources.ts'
import {
  nextAsset,
  parseUnicodeVersion,
  pinUrl,
  type Resolver,
} from '../scripts/update-sources.ts'

const SHA = 'a'.repeat(40)
const resolver: Resolver = {
  revision: () => Promise.resolve(SHA),
  latestRelease: (repo, asset) =>
    Promise.resolve(`https://github.com/${repo}/releases/download/v2/${asset}`),
  unicodeVersion: () => Promise.resolve('18.0.0'),
}

const asset = (
  url: string,
  sha256 = 'f'.repeat(64),
  size = 1,
): LockedAsset => ({
  url,
  sha256,
  size,
})

describe('source lockfile', () => {
  it('pins every registered asset in registration order', () => {
    const lock = parseSourceLock(readFileSync(SOURCE_LOCK_PATH, 'utf8'))
    expect(Object.keys(lock)).toEqual(Object.keys(ASSET_URLS))
  })

  it.each([
    [
      'an insecure URL',
      { url: 'http://x.test/a', sha256: 'f'.repeat(64), size: 1 },
    ],
    ['a short checksum', { url: 'https://x.test/a', sha256: 'abc', size: 1 }],
    ['a missing size', { url: 'https://x.test/a', sha256: 'f'.repeat(64) }],
    ['a non-object entry', 'https://x.test/a'],
  ])('rejects %s', (_, entry) => {
    expect(() => parseSourceLock(JSON.stringify({ a: entry }))).toThrow(
      'invalid locked source: a',
    )
  })
})

describe('pinning upstream URLs', () => {
  it.each([
    [
      'https://raw.githubusercontent.com/o/r/main/dir/a%20b.txt',
      `https://raw.githubusercontent.com/o/r/${SHA}/dir/a%20b.txt`,
    ],
    [
      'https://github.com/o/r/releases/latest/download/F.ttf',
      'https://github.com/o/r/releases/download/v2/F.ttf',
    ],
    [
      'https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip',
      'https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip',
    ],
    ['https://words.hk/a.csv', 'https://words.hk/a.csv'],
  ])('pins %s', async (url, pinned) => {
    expect(await pinUrl(url, resolver)).toBe(pinned)
  })

  it.each([
    '# Blocks-18.0.0.txt\n# Date: 2026-07-08\n',
    '# Blocks-18.0.0.txt\r\n# Date: 2026-07-08\r\n',
  ])('reads the Unicode version from the Blocks.txt header', (text) => {
    expect(parseUnicodeVersion(text)).toBe('18.0.0')
  })

  it('refuses an unrecognized Blocks.txt header', () => {
    expect(() => parseUnicodeVersion('# Blocks.txt\n')).toThrow()
  })

  it('keeps the old entry while the bytes are unchanged', () => {
    const old = asset(`https://raw.githubusercontent.com/o/r/${SHA}/a`)
    const same = asset('https://raw.githubusercontent.com/o/r/b/a')
    const changed = asset(old.url, 'e'.repeat(64))
    expect(nextAsset(old, same)).toBe(old)
    expect(nextAsset(old, changed)).toBe(changed)
    expect(nextAsset(undefined, same)).toBe(same)
  })
})
