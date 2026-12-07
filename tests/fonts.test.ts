/**
 * End-to-end check of this project's central claim: the differences derived
 * from the five Adobe CMaps are the differences the subset fonts actually
 * draw.
 *
 * One side is plain-text CMap arithmetic, the other is real glyph outlines. If
 * they ever disagree, the table would be labelling differences the reader
 * cannot see.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { create, type Font } from 'fontkit'
import { describe, expect, it } from 'vitest'
import { messages } from '../app/locales/all.ts'
import { partitionSignature } from '../scripts/cmap.ts'
import {
  UI_FONT_LOCALES,
  uiFontLocale,
  unicodeRange,
} from '../scripts/font-utils.ts'
import { DATA_DIR, FONT_DIR } from '../scripts/sources.ts'
import { frequencyRankOf } from '#shared/frequency.ts'
import { formsOf } from '#shared/links.ts'
import { LIST_PAGE_SIZE } from '#shared/listings.ts'
import {
  fontIndexOf,
  fontRegionOf,
  oldFontRegionOf,
  projectSignature,
  usesSupplementalFont,
  varietyOf,
} from '#shared/row.ts'
import { SOURCES } from '#shared/sources.ts'
import {
  FREQUENCY_REGIONS,
  REGIONS,
  STYLES,
  type CharsData,
  type FrequencyRegion,
  type Style,
} from '#shared/types.ts'
import type { Locale } from '#shared/locales.ts'

const data: CharsData = JSON.parse(
  readFileSync(join(DATA_DIR, 'chars.json'), 'utf8'),
)
const rows = new Map(data.rows.map((row) => [row.key, row]))

// build-fonts names every file `name.<hash>.ext`; tests address them unhashed
const HASH_RE = /\.([0-9a-f]{8})(\.\w+)$/
const unhashed = (name: string) => name.replace(HASH_RE, '$2')
const fontFiles = new Map(
  readdirSync(FONT_DIR).map((name) => [unhashed(name), name]),
)
function fontPath(file: string): string {
  const name = fontFiles.get(file)
  if (!name) throw new Error(`no generated ${file}`)
  return join(FONT_DIR, name)
}
const readCss = (file: string) =>
  readFileSync(fontPath(file), 'utf8').replaceAll(
    /url\('\.\/([^']+)'\)/g,
    (_, name: string) => `url('./${unhashed(name)}')`,
  )
const locales = Object.keys(messages) as Locale[]

/** The data, rather than this test, decides which codepoints Noto cannot draw. */
const supplementalChars = Object.fromEntries(
  STYLES.map((style) => [style, new Set<string>()]),
) as Record<Style, Set<string>>

for (const row of data.rows) {
  for (const style of STYLES) {
    for (const [index, region] of REGIONS.entries())
      if (usesSupplementalFont(row, region, style))
        supplementalChars[style].add(row.chars[index]!)
    if (row.old && usesSupplementalFont(row, 'old', style))
      supplementalChars[style].add(row.old.char)
    for (const form of formsOf(row))
      if (form.column && usesSupplementalFont(row, form.column, style))
        supplementalChars[style].add(form.char)
  }
}

/** Which chunk holds a character is not known up front, so open them all. */
const fontsOf = (region: string) =>
  [...fontFiles.keys()]
    .filter(
      (f) => f.startsWith(`hanji-sans-${region}-`) && f.endsWith('.woff2'),
    )
    .toSorted()
    .map((name) => ({
      name,
      font: create(readFileSync(fontPath(name))) as Font,
    }))

const fonts = Object.fromEntries(REGIONS.map((r) => [r, fontsOf(r)]))
const supplementalFonts = Object.fromEntries(
  STYLES.map((style) => [
    style,
    create(readFileSync(fontPath(`hanji-rare-${style}.woff2`))) as Font,
  ]),
) as Record<Style, Font>

/** Glyph IDs are not comparable across subsets, so compare outlines. */
function outline(region: string, char: string): string {
  for (const { font } of fonts[region]) {
    const [glyph] = font.layout(char).glyphs
    // A missing character falls back to .notdef, which is glyph 0
    if (glyph && glyph.id !== 0) return glyph.path.toSVG()
  }
  throw new Error(`no chunk of hanji-sans-${region} carries ${char}`)
}

function supplementalOutline(style: Style, char: string): string {
  const glyph = supplementalFonts[style].glyphForCodePoint(char.codePointAt(0)!)
  if (glyph.id === 0)
    throw new Error(`hanji-rare-${style}.woff2 does not carry ${char}`)
  return glyph.path.toSVG()
}

function displayedSansOutline(
  row: (typeof data.rows)[number],
  region: number,
): string {
  const column = REGIONS[region]!
  return usesSupplementalFont(row, column, 'sans')
    ? supplementalOutline('sans', row.chars[region]!)
    : outline(REGIONS[fontIndexOf(row, region)]!, row.chars[region]!)
}

/** Which generated chunk carries this region's character. */
function shardOf(region: string, char: string): number {
  const codePoint = char.codePointAt(0)!
  for (const { name, font } of fonts[region]) {
    if (font.glyphForCodePoint(codePoint).id === 0) continue
    return Number(/-(\d+)\.woff2$/.exec(name)![1]!)
  }
  throw new Error(`no chunk of hanji-sans-${region} carries ${char}`)
}

const outlinesOf = (key: string) => {
  const row = rows.get(key)!
  return row.chars.map((char, i) => outline(REGIONS[fontIndexOf(row, i)], char))
}

describe('what the subsets draw matches what the CMaps decided', () => {
  it.each(['骨', '返', '青', '海', '直', '次', '令', '微'])('%s', (key) => {
    expect(partitionSignature(outlinesOf(key))).toBe(rows.get(key)!.glyph)
  })

  it('draws one shape for cells the data calls the same', () => {
    // 了 and 人 are merged because only the sans faces separated Japan, so the
    // Japanese cell borrows another region's font and must match it exactly
    for (const key of ['了', '人', '的']) {
      expect(new Set(outlinesOf(key)).size).toBe(1)
    }
  })

  it('draws 返 as five genuinely different outlines', () => {
    expect(new Set(outlinesOf('返')).size).toBe(5)
  })

  it('borrows the HK font for 骨 in Japan and Korea', () => {
    expect(fontIndexOf(rows.get('骨')!, 3)).toBe(1)
    expect(fontIndexOf(rows.get('骨')!, 4)).toBe(1)
    const shapes = ['cn', 'hk', 'tw'].map((region) => outline(region, '骨'))
    expect(new Set(shapes).size).toBe(3)
  })
})

describe('subset coverage', () => {
  it('can draw every cell of every sampled row', () => {
    const sample = [
      ...data.rows.slice(0, 60),
      ...data.rows.slice(-60),
      ...data.rows.filter((r) => r.glyph === '01234').slice(0, 40),
    ]
    for (const row of sample)
      for (const index of REGIONS.keys())
        expect(() => displayedSansOutline(row, index)).not.toThrow()
  })

  it('draws every codepoint assigned to a bundled supplemental font', () => {
    for (const style of STYLES) {
      expect(supplementalChars[style].size).toBeGreaterThan(0)
      for (const char of supplementalChars[style])
        expect(() => supplementalOutline(style, char)).not.toThrow()
    }
  })

  it('publishes data-driven supplemental webfonts', () => {
    for (const style of STYLES) {
      const file = fontPath(`hanji-rare-${style}.woff2`)
      const font = supplementalFonts[style]
      const chars = supplementalChars[style]
      expect(statSync(file).size).toBeGreaterThan(0)
      for (const char of chars)
        expect(font.glyphForCodePoint(char.codePointAt(0)!).id).not.toBe(0)
      expect(font.characterSet.toSorted((left, right) => left - right)).toEqual(
        [...chars]
          .map((char) => char.codePointAt(0)!)
          .toSorted((left, right) => left - right),
      )

      const css = readCss('fonts-critical.css')
      expect(css).toContain(`unicode-range: ${unicodeRange(chars)};`)
    }
  })

  it('carries the kyujitai in the font that draws it', () => {
    const withOld = data.rows.filter((r) => r.old).slice(0, 40)
    expect(withOld.length).toBeGreaterThan(0)
    for (const row of withOld)
      expect(() =>
        usesSupplementalFont(row, 'old', 'sans')
          ? supplementalOutline('sans', row.old!.char)
          : outline(oldFontRegionOf(row), row.old!.char),
      ).not.toThrow()
  })

  it.each([
    ['學', 'hk'],
    ['黑', 'cn'],
    ['產', 'jp'],
  ] as const)('draws the kyujitai of %s from the %s font', (key, region) => {
    const row = rows.get(key)!
    expect(oldFontRegionOf(row)).toBe(region)
    outline(region, row.old!.char)
  })
})

describe('cacheable font files', () => {
  it('names every file by its content, one build at a time', () => {
    const names = readdirSync(FONT_DIR)
    expect(fontFiles.size).toBe(names.length)
    for (const name of names) {
      const hash = createHash('sha256')
        .update(readFileSync(join(FONT_DIR, name)))
        .digest('hex')
      expect(HASH_RE.exec(name)?.[1], name).toBe(hash.slice(0, 8))
    }
  })

  it('points every sheet and the app manifest at files that exist', () => {
    const linked = (file: string) =>
      [
        ...readFileSync(fontPath(file), 'utf8').matchAll(
          /url\('\.\/([^']+)'\)/g,
        ),
      ].map(([, name]) => name!)
    for (const sheet of ['critical', 'ui', 'sans', 'serif'])
      for (const name of linked(`fonts-${sheet}.css`))
        expect(readdirSync(FONT_DIR)).toContain(name)

    const manifest: Record<string, string> = JSON.parse(
      readFileSync(join(DATA_DIR, 'fonts.json'), 'utf8'),
    )
    expect(Object.keys(manifest).toSorted()).toEqual(
      [
        ...['critical', 'ui', 'sans', 'serif'].map((s) => `fonts-${s}.css`),
        ...linked('fonts-critical.css').map(unhashed),
      ].toSorted(),
    )
    for (const [file, url] of Object.entries(manifest))
      expect(url).toBe(`/fonts/${fontFiles.get(file)}`)
  })
})

describe('subset loading', () => {
  // Stored-region indices in the default presentation order. Korea and the
  // optional old-form cell start hidden.
  const visible = [0, 3, 1, 2] as const
  function firstFrequencyPage(region: FrequencyRegion) {
    return data.rows
      .filter((row) => varietyOf(projectSignature(row.glyph, visible)) > 1)
      .toSorted((a, b) => {
        const left = frequencyRankOf(a, region)
        const right = frequencyRankOf(b, region)
        if (left !== right && (left === null || right === null))
          return left === null ? 1 : -1
        return (
          (left ?? Number.MAX_SAFE_INTEGER) -
            (right ?? Number.MAX_SAFE_INTEGER) ||
          a.key.codePointAt(0)! - b.key.codePointAt(0)!
        )
      })
      .slice(0, LIST_PAGE_SIZE)
  }

  it.each(FREQUENCY_REGIONS)(
    'keeps the first %s frequency page in one shard per visible font',
    (frequencyRegion) => {
      const shards = new Set<string>()
      for (const row of firstFrequencyPage(frequencyRegion)) {
        for (const index of visible) {
          const region = fontRegionOf(row, index)
          shards.add(`${region}-${shardOf(region, row.chars[index]!)}`)
        }
      }

      // The hero is visible above the list and follows the same four faces.
      for (const region of ['cn', 'jp', 'hk', 'tw'] as const)
        shards.add(`${region}-${shardOf(region, '返')}`)

      expect([...shards].toSorted()).toEqual(['cn-0', 'hk-0', 'jp-0', 'tw-0'])
    },
  )

  it('publishes only initial display ranges as critical CSS', () => {
    const css = readCss('fonts-critical.css')
    const uiCss = readCss('fonts-ui.css')
    for (const style of STYLES) {
      for (const region of REGIONS)
        expect(css).toContain(`hanji-${style}-${region}-0.woff2`)
      for (const locale of UI_FONT_LOCALES) {
        for (let index = 0; index < 4; index++) {
          const stylesheet =
            style === 'sans' && locale === 'zh-CN' ? css : uiCss
          expect(stylesheet).toContain(`ui-${style}-${locale}-${index}.woff2`)
        }
        expect(css).not.toContain(`ui-${style}-${locale}-4.woff2`)
      }
      expect(style === 'sans' ? css : uiCss).toContain(
        `ui-latin-${style}.woff2`,
      )
    }
    expect(css).not.toContain('hanji-sans-cn-1.woff2')
  })
})

describe('interface subset coverage', () => {
  const uiFontsFor = (style: Style, locale: Locale) =>
    [...fontFiles.keys()]
      .filter((name) =>
        new RegExp(String.raw`^ui-${style}-${locale}-\d+\.woff2$`).test(name),
      )
      .map((name) => ({
        name,
        font: create(readFileSync(fontPath(name))) as Font,
      }))

  it('carries every Korean reading in every distinct UI font family', () => {
    const hangul = [
      ...new Set(
        data.rows.flatMap((row) => row.readings?.korean ?? []).join(''),
      ),
    ]
    const uiFonts = Object.fromEntries(
      UI_FONT_LOCALES.map((locale) => [locale, uiFontsFor('sans', locale)]),
    )

    expect(hangul.length).toBeGreaterThan(300)
    expect(Object.keys(uiFonts)).toHaveLength(
      new Set(locales.map(uiFontLocale)).size,
    )
    for (const [locale, fonts] of Object.entries(uiFonts)) {
      expect(fonts.length).toBeGreaterThan(1)
      for (const char of hangul)
        expect(
          fonts.some(
            ({ font }) => font.glyphForCodePoint(char.codePointAt(0)!).id !== 0,
          ),
          `${locale} UI subsets do not carry ${char}`,
        ).toBe(true)
    }
  })

  it('merges English Han copy into the Simplified Chinese UI family', () => {
    const englishCopy = [
      JSON.stringify(messages['en-US']),
      ...SOURCES.flatMap((source) => [
        source.use['en-US'],
        source.localizedName?.['en-US'] ?? source.name,
        source.localizedLicense?.['en-US'] ?? source.license,
        source.note?.['en-US'] ?? '',
      ]),
    ].join('')
    const han = /\p{Script=Han}/u
    const characters = [
      ...new Set([...englishCopy].filter((char) => han.test(char))),
    ]

    expect(characters.length).toBeGreaterThan(0)
    expect(
      readdirSync(FONT_DIR).filter((name) => name.includes('-en-US-')),
    ).toEqual([])
    for (const style of STYLES) {
      const fonts = uiFontsFor(style, 'zh-CN')
      for (const char of characters)
        expect(
          fonts.some(
            ({ font }) => font.glyphForCodePoint(char.codePointAt(0)!).id !== 0,
          ),
          `UI zh-CN ${style} subsets do not carry English-copy character ${char}`,
        ).toBe(true)
    }
  })
})
