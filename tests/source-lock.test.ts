import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  diffDataset,
  diffLocks,
  diffStrokes,
} from '../scripts/source-changes.ts'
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
import type { CharRow, CharsData } from '../shared/types.ts'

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
      'https://github.com/o/r/archive/refs/heads/main.zip',
      `https://github.com/o/r/archive/${SHA}.zip`,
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

describe('source change report', () => {
  it('describes versioned and unversioned asset changes', () => {
    const before = {
      a: asset(`https://raw.githubusercontent.com/o/r/${SHA}/a`),
      b: asset('https://words.hk/b.csv', '1'.repeat(64), 2048),
      c: asset('https://www.unicode.org/Public/17.0.0/ucd/Unihan.zip'),
      d: asset('https://x.test/d'),
      e: asset(`https://github.com/o/z/archive/${SHA}.zip`),
    }
    const after = {
      a: asset(
        `https://raw.githubusercontent.com/o/r/${'b'.repeat(40)}/a`,
        'e'.repeat(64),
      ),
      b: asset('https://words.hk/b.csv', '2'.repeat(64), 3 * 1024 * 1024),
      c: asset(
        'https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip',
        'e'.repeat(64),
      ),
      d: before.d,
      e: asset(`https://github.com/o/z/archive/${'b'.repeat(40)}.zip`),
    }
    expect(diffLocks(before, after)).toEqual([
      '4 of 5 locked assets changed.',
      '',
      '| Asset | Source | Before | After |',
      '| --- | --- | --- | --- |',
      `| \`a\` | [o/r](https://github.com/o/r/compare/${SHA}...${'b'.repeat(40)}) | \`aaaaaaa\` · 0.0 KiB | \`bbbbbbb\` · 0.0 KiB |`,
      '| `b` | words.hk | `sha256:11111111` · 2.0 KiB | `sha256:22222222` · 3.0 MiB |',
      '| `c` | Unicode | `17.0.0` · 0.0 KiB | `18.0.0` · 0.0 KiB |',
      `| \`e\` | [o/z](https://github.com/o/z/compare/${SHA}...${'b'.repeat(40)}) | \`aaaaaaa\` · 0.0 KiB | \`bbbbbbb\` · 0.0 KiB |`,
    ])
    expect(diffLocks(before, before)).toEqual(['No locked asset changed.'])
  })

  it('counts changed fields per row and nested record key', () => {
    const row = (key: string, extra: Partial<CharRow> = {}): CharRow => ({
      key,
      chars: [key, key, key, key, key],
      cp: '00000',
      glyph: '00000',
      strokes: [1, 1, 1, 1, 1],
      tier: [1, 1, 1, 1, 1],
      listing: ['primary', 'primary', 'primary', 'primary', 'primary'],
      common: 5,
      ...extra,
    })
    const stats = {
      cmapTotal: 1,
      cmapDiffer: 0,
      rows: 2,
      identical: 2,
      allDiffer: 0,
      byGlyph: {},
      byCp: {},
    }
    const before: CharsData = {
      stats,
      rows: [
        row('一', { readings: { on: ['イチ'], kun: ['ひと'] } }),
        row('二'),
      ],
    }
    const after: CharsData = {
      stats: { ...stats, rows: 2 },
      rows: [
        row('一', {
          readings: { on: ['イチ'], kun: ['ひと', 'ひとつ'] },
          strokes: [1, 1, 1, 1, 2],
        }),
        row('三'),
      ],
    }
    const lines = diffDataset(before, after)
    expect(lines).toContain('Rows added: 三')
    expect(lines).toContain('Rows removed: 二')
    expect(lines).toContain('Rows changed: 1')
    expect(lines).toContain(
      '| `strokes` | 1 | 一 `[1,1,1,1,1]` → `[1,1,1,1,2]` |',
    )
    expect(lines).toContain(
      '| `readings.kun` | 1 | 一 `["ひと"]` → `["ひと","ひとつ"]` |',
    )
  })

  it('lists stroke data changes by character', () => {
    const before = new Map([
      ['一', 'a'],
      ['二', 'b'],
    ])
    const after = new Map([
      ['一', 'a2'],
      ['三', 'c'],
    ])
    expect(diffStrokes(before, after)).toEqual([
      'Characters: 2 → 2',
      '',
      'Added: 三',
      '',
      'Removed: 二',
      '',
      'Changed: 一',
    ])
    expect(diffStrokes(before, before)).toEqual(['No stroke data changed.'])
  })
})
