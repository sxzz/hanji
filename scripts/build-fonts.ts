// Self-hosted subsets of the same Noto CJK faces whose CMaps judge the
// differences, so what the table claims and what the screen draws match.
// Chunks follow display priority, so the browser fetches only what is shown.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { create, type Font } from 'fontkit'
import { messages } from '../app/locales/all.ts'
import { LOCALE_DICTIONARY_REGION, localeName } from '../app/locales/index.ts'
import { HERO_KEY } from '#shared/brand.ts'
import { dictLinks, formsOf } from '#shared/links.ts'
import { LIST_PAGE_SIZE } from '#shared/listings.ts'
import { LOCALES, type Locale } from '#shared/locales.ts'
import {
  fontIndexOf,
  oldFontIndexOf,
  usesSupplementalFont,
} from '#shared/row.ts'
import { SOURCES } from '#shared/sources.ts'
import {
  FREQUENCY_REGIONS,
  REGIONS,
  STYLES,
  type CharRow,
  type CharsData,
  type Region,
  type Style,
} from '#shared/types.ts'
import {
  hashedName,
  UI_FONT_LOCALES,
  uiFontLocale,
  unicodeRange,
} from './font-utils.ts'
import { DATA_DIR, FONT_DIR, NOTICES_DIR, raw, ROOT } from './sources.ts'
import { runPool } from './worker-pool.ts'
import type { SubsetJob, SubsetResult } from './subset-worker.ts'

const NOTO: Record<string, string> = {
  cn: 'sc',
  hk: 'hk',
  tw: 'tc',
  jp: 'jp',
  kr: 'kr',
}

const otf = (style: Style, region: string) =>
  `font/Noto${style === 'sans' ? 'Sans' : 'Serif'}CJK${NOTO[region]}-Regular.otf`

const SUPPLEMENTAL_FONT: Record<Style, string> = {
  sans: 'font/PlangothicP1-Regular.ttf',
  serif: 'font/WenJinMinchoP2-Regular.otf',
}

const SUPPLEMENTAL_FAMILY: Record<Style, string> = {
  sans: 'Hanji Rare Sans',
  serif: 'Hanji Rare Serif',
}

// The first shard holds the first list page under every frequency corpus,
// plus room for their regional forms and the hero
const DISPLAY_CHUNK_SIZE = LIST_PAGE_SIZE * (FREQUENCY_REGIONS.length + 2)

const UI_READING_CHUNK_SIZE = 200

const data: CharsData = JSON.parse(
  await readFile(join(DATA_DIR, 'chars.json'), 'utf8'),
)

// Every name carries a content hash, so clear the previous build's files
await rm(FONT_DIR, { recursive: true, force: true })
await mkdir(FONT_DIR, { recursive: true })

await mkdir(NOTICES_DIR, { recursive: true })
await Promise.all([
  writeFile(join(NOTICES_DIR, 'noto-ofl.txt'), await raw('font/OFL.txt')),
  writeFile(
    join(NOTICES_DIR, 'plangothic-ofl.txt'),
    await raw('font/Plangothic-OFL.txt'),
  ),
  writeFile(
    join(NOTICES_DIR, 'wenjin-mincho-ofl.md'),
    await raw('font/WenJinMincho-OFL.md'),
  ),
])

// Characters each font must carry, in display-priority order
const needed = Object.fromEntries(
  STYLES.map((style) => [
    style,
    Object.fromEntries(REGIONS.map((region) => [region, new Set<string>()])),
  ]),
) as Record<Style, Record<Region, Set<string>>>
const supplementalNeeded = Object.fromEntries(
  STYLES.map((style) => [style, new Set<string>()]),
) as Record<Style, Set<string>>

const collect = (row: CharRow) => {
  for (const style of STYLES) {
    for (const [i, region] of REGIONS.entries()) {
      if (usesSupplementalFont(row, region, style))
        supplementalNeeded[style].add(row.chars[i]!)
      else needed[style][REGIONS[fontIndexOf(row, i)]!].add(row.chars[i]!)
    }
    if (row.old) {
      if (usesSupplementalFont(row, 'old', style))
        supplementalNeeded[style].add(row.old.char)
      else needed[style][REGIONS[oldFontIndexOf(row)]!].add(row.old.char)
    }
    // Keys and merged names appear on the character page too
    for (const form of formsOf(row)) {
      if (form.column && usesSupplementalFont(row, form.column, style))
        supplementalNeeded[style].add(form.char)
      else needed[style][form.font].add(form.char)
    }
  }
}

// The table can sort by any region's frequency, so order rows by their best
// rank; dataset order alone puts merged rows like 箇 far back.
const bestFrequencyRank = (row: CharRow): number =>
  Math.min(
    ...(row.freq?.filter((rank): rank is number => rank !== null) ?? []),
    Number.MAX_SAFE_INTEGER,
  )

// The hero must sit in every region's first chunk
const hero = data.rows.find((row) => row.key === HERO_KEY)
if (hero) collect(hero)
for (const row of data.rows.toSorted(
  (a, b) => bestFrequencyRank(a) - bestFrequencyRank(b),
))
  collect(row)

// Subsets are queued while the CSS is written, then cut in parallel at the end
const jobs: SubsetJob[] = []
const queue = (job: SubsetJob): number => jobs.push(job) - 1

const faces: Record<string, string[]> = { sans: [], serif: [], ui: [] }
const criticalFaces: string[] = []

const styleChunks: Record<string, number[]> = { sans: [], serif: [] }

for (const style of STYLES) {
  for (const region of REGIONS) {
    const chars = [...needed[style][region]]
    for (
      let start = 0, index = 0;
      start < chars.length;
      start += DISPLAY_CHUNK_SIZE
    ) {
      const chunk = chars.slice(start, start + DISPLAY_CHUNK_SIZE)
      const file = `hanji-${style}-${region}-${index}.woff2`
      styleChunks[style]!.push(
        queue({ font: otf(style, region), text: chunk.join(''), file }),
      )
      const rule = `@font-face {
  font-family: 'Hanji ${style === 'sans' ? 'Sans' : 'Serif'} ${region.toUpperCase()}';
  src: url('./${file}') format('woff2');
  font-display: swap;
  unicode-range: ${unicodeRange(chunk)};
}`
      // Shard zero holds what the first paint shows
      if (index === 0) criticalFaces.push(rule)
      else faces[style]!.push(rule)
      index++
    }
  }
}

// Codepoints Noto lacks get one small supplemental face per style rather
// than an unknown system fallback
for (const style of STYLES) {
  const chars = [...supplementalNeeded[style]]
  if (chars.length === 0) continue

  const source = create(await raw(SUPPLEMENTAL_FONT[style])) as Font
  const missing = chars.filter(
    (char) => source.glyphForCodePoint(char.codePointAt(0)!).id === 0,
  )
  if (missing.length > 0)
    throw new Error(
      `${SUPPLEMENTAL_FONT[style]} does not cover supplemental characters: ${missing.join(' ')}`,
    )

  const file = `hanji-rare-${style}.woff2`
  // A modified OFL font must drop its Reserved Font Name
  const name = style === 'sans' ? 'HJS' : 'HJR'
  styleChunks[style]!.push(
    queue({
      font: SUPPLEMENTAL_FONT[style],
      text: chars.join(''),
      file,
      names: { family: name, postscriptName: name },
    }),
  )
  criticalFaces.push(
    `@font-face {
  font-family: '${SUPPLEMENTAL_FAMILY[style]}';
  src: url('./${file}') format('woff2');
  font-display: block;
  unicode-range: ${unicodeRange(chars)};
}`,
  )
}

// Interface copy is subset from each locale's regional font. All kana, since
// Japanese readings are data rather than copy.
const KANA = String.fromCodePoint(
  ...Array.from({ length: 0x30ff - 0x3040 + 1 }, (_, i) => 0x3040 + i),
)

const KOREAN_READINGS = data.rows
  .flatMap((row) => row.readings?.korean ?? [])
  .join('')

const uiFont = (locale: Locale, style: Style): string =>
  otf(style, LOCALE_DICTIONARY_REGION[locale])

const sample = data.rows[0]!
const DICTIONARY_NAMES = dictLinks(sample.chars[0]!)
  .map((link) => link.name)
  .join('')
const LOCALE_NAMES = LOCALES.map(localeName).join('')

const sourceSummary = (locale: Locale): string =>
  SOURCES.flatMap((source) => [
    source.use[locale],
    source.localizedName?.[locale] ?? source.name,
    source.localizedLicense?.[locale] ?? source.license,
  ]).join('')

const sourceNotes = (locale: Locale): string =>
  SOURCES.map((source) => source.note?.[locale] ?? '').join('')

// Group copy by where it appears, so the home page loads only shared and home copy
function uiTextGroups(locale: Locale): string[] {
  const message = messages[locale]
  return [
    JSON.stringify({
      meta: message.meta,
      region: message.region,
      nav: message.nav,
      error: message.error,
      options: message.options,
      style: message.style,
      pwa: message.pwa,
      footer: message.footer,
      sourceHeaders: [
        message.about.use,
        message.about.source,
        message.about.license,
      ],
    }) + LOCALE_NAMES,
    JSON.stringify({
      hero: message.hero,
      filter: message.filter,
      sort: message.sort,
      table: message.table,
    }) + sourceSummary(locale),
    JSON.stringify(message.char) + DICTIONARY_NAMES,
    JSON.stringify(message.about) + sourceNotes(locale),
    KANA,
    KOREAN_READINGS,
  ]
}

function uiFamilyTextGroups(locale: Locale): string[] {
  const groups = LOCALES.filter(
    (candidate) => uiFontLocale(candidate) === locale,
  ).map(uiTextGroups)
  return groups[0]!.map((_, index) =>
    groups.map((group) => group[index]!).join(''),
  )
}

const uiText = (): string =>
  LOCALES.flatMap((locale) => uiTextGroups(locale)).join('')

const uiSubsets: { index: number; file: string; chars: number }[] = []

for (const locale of UI_FONT_LOCALES) {
  const seen = new Set<string>()
  const groups = uiFamilyTextGroups(locale).flatMap((text, groupIndex) => {
    const chars = [...new Set(text)].filter((char) => !seen.has(char))
    for (const char of chars) seen.add(char)
    if (groupIndex < 4) return chars.length ? [chars] : []

    const chunks: string[][] = []
    for (let start = 0; start < chars.length; start += UI_READING_CHUNK_SIZE)
      chunks.push(chars.slice(start, start + UI_READING_CHUNK_SIZE))
    return chunks
  })

  for (const style of STYLES) {
    for (const [chunkIndex, chunk] of groups.entries()) {
      const file = `ui-${style}-${locale}-${chunkIndex}.woff2`
      uiSubsets.push({
        index: queue({
          font: uiFont(locale, style),
          text: chunk.join(''),
          file,
        }),
        file,
        chars: chunk.length,
      })
      const rule = `@font-face {
  font-family: 'UI ${locale} ${style === 'sans' ? 'Sans' : 'Serif'}';
  src: url('./${file}') format('woff2');
  font-display: optional;
  unicode-range: ${unicodeRange(chunk)};
}`
      // Only the prerendered default (zh-CN sans) is paint-critical
      if (locale === 'zh-CN' && style === 'sans' && chunkIndex < 4)
        criticalFaces.push(rule)
      else faces.ui!.push(rule)
    }
  }
}

// Latin from dedicated variable faces, so the page never needs
// fonts.gstatic.com, which is blocked in mainland China
const TONE_MARKS = 'āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿüê'

// Punctuation templates use outside the message files
const PUNCTUATION = '–—…‘’“”·×÷→←↑↓•§¶†‡'
const ASCII = Array.from({ length: 0x7e - 0x20 + 1 }, (_, i) =>
  String.fromCodePoint(0x20 + i),
).join('')

const LATIN_SOURCE: Record<Style, string> = {
  sans: 'font/NotoSans-VF.ttf',
  serif: 'font/NotoSerif-VF.ttf',
}

const latinSubsets: { index: number; file: string }[] = []

for (const style of STYLES) {
  const chars = [...new Set(ASCII + TONE_MARKS + PUNCTUATION + uiText())].join(
    '',
  )
  const file = `ui-latin-${style}.woff2`
  latinSubsets.push({
    index: queue({ font: LATIN_SOURCE[style], text: chars, file }),
    file,
  })
  const rule = `@font-face {
  font-family: 'UI Latin ${style === 'sans' ? 'Sans' : 'Serif'}';
  src: url('./${file}') format('woff2');
  font-weight: 100 900;
  font-display: optional;
}`
  if (style === 'sans') criticalFaces.push(rule)
  else faces.ui!.push(rule)
}

// Workers read the cache directly, so verify and fetch each source here first
for (const font of new Set(jobs.map((job) => job.font))) await raw(font)
console.error(`${jobs.length} subsets`)
const results = await runPool<SubsetJob, SubsetResult>(
  new URL('subset-worker.ts', import.meta.url),
  jobs,
)
const sizes = results.map((result) => result.bytes)
const hashed = new Map(
  results.map((result, index) => [jobs[index]!.file, result.file]),
)

let totalBytes = 0
for (const style of STYLES) {
  const styleBytes = styleChunks[style]!.reduce((sum, i) => sum + sizes[i]!, 0)
  totalBytes += styleBytes
  console.error(`${style}  ${(styleBytes / 1024 / 1024).toFixed(2)} MB`)
}
for (const { index, file, chars } of uiSubsets)
  console.error(
    `${file}  ${chars} chars  ${(sizes[index]! / 1024).toFixed(0)} KB`,
  )
for (const { index, file } of latinSubsets)
  console.error(`${file}  ${(sizes[index]! / 1024).toFixed(0)} KB`)

// The typeface switch draws 黑 and 宋 each in its own face; inlining two
// outlines is cheaper than two font requests.
async function faceMarks(): Promise<string> {
  const marks: Record<string, Record<string, string>> = {}
  // The ideographic em box with the baseline at y=0
  const viewBox = '0 -880 1000 1000'
  for (const style of STYLES) {
    for (const locale of Object.keys(messages) as Locale[]) {
      const char = messages[locale].style[style]
      // Shared labels keep the first (Chinese) locale's outline
      if (marks[style]?.[char]) continue
      const source =
        locale === 'en-US' ? LATIN_SOURCE[style] : uiFont(locale, style)
      const font = create(await raw(source)) as Font
      const scale = 1000 / font.unitsPerEm
      const glyph = font.glyphForCodePoint(char.codePointAt(0)!)
      ;(marks[style] ??= {})[char] = glyph.path.scale(scale, -scale).toSVG()
    }
  }
  return `/* Generated by scripts/build-fonts.ts -- do not edit.
 * The typeface switch names each face in that face, so both designs are on
 * screen at once and no single font file can serve them. Two glyphs are not
 * worth two requests, so their outlines are inlined instead.
 * Noto Sans CJK / Noto Serif CJK, SIL OFL 1.1.
 */
export const FACE_VIEW_BOX = ${JSON.stringify(viewBox)}

export const FACE_MARKS: Record<string, Record<string, string>> = ${JSON.stringify(marks, undefined, 2)}
`
}

await writeFile(join(ROOT, 'app/generated/face-marks.ts'), await faceMarks())
console.error('app/generated/face-marks.ts')

const banners: Record<string, string> = {
  critical: `/* Generated by scripts/build-fonts.ts -- do not edit.
 * Paint-critical Noto CJK comparison and default-interface subsets (SIL OFL
 * 1.1). Remaining unicode ranges and optional faces load asynchronously.
 * Licence text is served at /notices/noto-ofl.txt.
 */`,
  ui: `/* Generated by scripts/build-fonts.ts -- do not edit.
 * Noto Sans CJK and Noto Serif CJK (SIL OFL 1.1), subset to the characters
 * this app uses. Licence text is served at /notices/noto-ofl.txt.
 */`,
  sans: `/* Generated by scripts/build-fonts.ts -- do not edit.
 * Noto Sans CJK plus a data-driven Plangothic P1 supplement, both under SIL
 * OFL 1.1. Notices: /notices/noto-ofl.txt and /notices/plangothic-ofl.txt.
 */`,
  serif: `/* Generated by scripts/build-fonts.ts -- do not edit.
 * Noto Serif CJK plus a data-driven WenJin Mincho P2 supplement, both under
 * SIL OFL 1.1. Notices: /notices/noto-ofl.txt and
 * /notices/wenjin-mincho-ofl.md.
 */`,
}

// Pages link the sheets and preload critical faces directly, so the app
// needs their hashed names; everything else is reached through the sheets.
const manifest: Record<string, string> = {}
const linkFaces = (css: string, critical: boolean): string =>
  css.replaceAll(/url\('\.\/([^']+)'\)/g, (_, file: string) => {
    const name = hashed.get(file)
    if (!name) throw new Error(`no subset was written for ${file}`)
    if (critical) manifest[file] = `/fonts/${name}`
    return `url('./${name}')`
  })

let cssBytes = 0
const sheets: [string, string[]][] = [
  ['critical', criticalFaces],
  ...Object.entries(faces),
]
for (const [name, rules] of sheets) {
  const file = `fonts-${name}.css`
  const css = linkFaces(
    `${banners[name]}\n\n${rules.join('\n\n')}\n`,
    name === 'critical',
  )
  const output = hashedName(file, css)
  await writeFile(join(FONT_DIR, output), css)
  manifest[file] = `/fonts/${output}`
  cssBytes += css.length
  console.error(`${output}  ${(css.length / 1024).toFixed(0)} KB`)
}

await writeFile(
  join(DATA_DIR, 'fonts.json'),
  `${JSON.stringify(manifest, undefined, 2)}\n`,
)

console.error(
  `\ntotal ${(totalBytes / 1024 / 1024).toFixed(2)} MB of fonts, ${(cssBytes / 1024).toFixed(0)} KB of CSS`,
)
