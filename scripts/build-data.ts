// One row per abstract character, keyed by its orthodox form, with the
// codepoint each region writes. Many-to-one mappings (发 -> 發/髮) yield several rows.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fontIndexOf, oldFontIndexOf } from '#shared/row.ts'
import {
  REGIONS,
  STYLES,
  type CharRow,
  type Column,
  type ListedAlternative,
  type Region,
  type RegionalTuple,
  type Stats,
  type Style,
  type UncertainRelation,
} from '#shared/types.ts'
import { buildNotices } from './build-notices.ts'
import { buildStrokeData } from './build-strokes.ts'
import { loadCharLists, type Listing } from './charlists.ts'
import { parseCMap, partitionSignature } from './cmap.ts'
import {
  DATA_DIR,
  loadUnihan,
  parseCountFrequencyCsv,
  parseDict,
  parseFrequency,
  parseTaiwanFrequency,
  raw,
  rawText,
  reverseDict,
} from './sources.ts'

const dict = async (name: string) =>
  parseDict(await rawText(`opencc/${name}.txt`))

console.error('Loading sources...')

const { listingOf, rowCovers, rowEntries } = await loadCharLists()

const [st, ts, twVariants, hkVariants, jpShinjitai] = await Promise.all([
  dict('STCharacters'),
  dict('TSCharacters'),
  dict('TWVariants'),
  dict('HKVariants'),
  dict('JPShinjitaiCharacters'),
])

const JP_INDEX = REGIONS.indexOf('jp')
const KR_INDEX = REGIONS.indexOf('kr')

const loadCMaps = (style: 'sans' | 'serif') =>
  Promise.all(
    REGIONS.map(async (region) =>
      parseCMap(await rawText(`cmap/${style}-${region.toUpperCase()}.txt`)),
    ),
  )

const sansCMaps = await loadCMaps('sans')
const serifCMaps = await loadCMaps('serif')

const unihan = await loadUnihan()
const [cnFrequency, hkFrequency, twFrequency, jpFrequency] = await Promise.all([
  rawText('frequency/hanziDB.csv').then(parseFrequency),
  rawText('frequency/words-hk.csv').then((text) =>
    parseCountFrequencyCsv(text, 0, 1),
  ),
  raw('frequency/naer-112.xlsx').then(parseTaiwanFrequency),
  rawText('frequency/kanji-frequency-wikipedia.csv').then((text) =>
    parseCountFrequencyCsv(text, 2, 3),
  ),
])
const frequencyByRegion = [
  cnFrequency,
  hkFrequency,
  twFrequency,
  jpFrequency,
  undefined,
] as const

// JPShinjitaiCharacters already maps shinjitai -> orthodox, so it is not reversed.
const twToStandard = reverseDict(twVariants)
const hkToStandard = reverseDict(hkVariants)
const standardToCn = reverseDict(st)

// Korean list forms encoded at their own codepoints (靑 for 青), per IRG N2200:
// https://www.unicode.org/L2/L2017/17173-irgn2200-unihan-db.pdf
const krToStandard = new Map<string, string[]>([
  ['鎭', ['鎮']],
  ['竝', ['並']],
  ['飮', ['飲']],
  ['墻', ['牆']],
  ['尙', ['尚']],
  ['屛', ['屏']],
  ['慙', ['慚']],
  ['旣', ['既']],
  ['淸', ['清']],
  ['鄕', ['鄉']],
  ['靑', ['青']],
  ['鷄', ['雞']],
  ['𮕩', ['衰']],
  ['郞', ['郎']],
  ['峯', ['峰']],
  ['脣', ['唇']],
])
const standardToKr = reverseDict(krToStandard)

// Several shinjitai can share one orthodox form (鹽 -> 塩/䀋); prefer the one
// Japan's own lists carry.
const standardToJp = ((): Map<string, string[]> => {
  const japanese = (char: string) => listingOf(JP_INDEX, char) !== undefined
  const out = new Map<string, string[]>()
  for (const [shinjitai, orthodox] of jpShinjitai)
    for (const form of orthodox) {
      if (form === shinjitai) continue
      const candidates = out.get(form) ?? []
      if (!candidates.includes(shinjitai)) candidates.push(shinjitai)
      out.set(form, candidates)
    }
  for (const candidates of out.values())
    candidates.sort((a, b) => Number(japanese(b)) - Number(japanese(a)))
  return out
})()

const listsChar = (region: number, char: string) =>
  rowEntries[region]!.has(char)

// OpenCC variant tables mix true variants (裏/裡) with substitutions (Taiwan
// writes 着 as 著). A region listing both characters says they are two.
function listedTogether(a: string, b: string): boolean {
  return rowEntries.some((entries) => entries.has(a) && entries.has(b))
}

// A character among its own ST values (台, 里, 后) is itself traditional and
// stays a key of its own.
function normalize(char: string): string[] {
  const keys = new Set<string>()

  for (const orthodox of jpShinjitai.get(char) ?? []) keys.add(orthodox)

  for (const standard of twToStandard.get(char) ?? []) keys.add(standard)
  for (const standard of hkToStandard.get(char) ?? []) keys.add(standard)
  for (const standard of krToStandard.get(char) ?? []) keys.add(standard)

  const traditional = st.get(char)
  if (traditional) {
    if (traditional.includes(char)) keys.add(char)
    else for (const value of traditional) keys.add(value)
  }

  if (keys.size === 0) keys.add(char)

  // Keep 著 a row of its own, not only "how Taiwan writes 着"
  if ([...keys].some((key) => key !== char && listedTogether(char, key)))
    keys.add(char)

  return [...keys]
}

// Union-find over keys naming one character. JPShinjitaiCharacters marks such
// pairs by naming the character itself (群 -> 群 羣); substitutions (台 -> 臺) do not.
const nameParent = new Map<string, string>()
const rootName = (name: string): string => {
  const parent = nameParent.get(name)
  if (!parent || parent === name) return name
  const root = rootName(parent)
  nameParent.set(name, root)
  return root
}
const sameName = (a: string, b: string) => {
  const [ra, rb] = [rootName(a), rootName(b)]
  if (ra !== rb) nameParent.set(rb, ra)
}

// Every Korean pair is one character; this keeps ST's 鸡 -> 雞/鷄 from adding a
// Korean-only row.
for (const [regional, standards] of krToStandard)
  for (const standard of standards) sameName(standard, regional)

const keys = new Set<string>()
for (const set of rowCovers)
  for (const char of set) {
    for (const key of normalize(char)) keys.add(key)
    const forms = jpShinjitai.get(char) ?? []
    if (forms.includes(char))
      for (const form of forms)
        if (!listedTogether(char, form)) sameName(char, form)
  }

console.error(
  `union of the five common-character lists: ${new Set(rowCovers.flatMap((s) => [...s])).size} chars -> ${keys.size} orthodox keys`,
)

// https://www.unicode.org/irg/prefixes.html
const IRG_SOURCE: RegionalTuple<string> = ['G', 'H', 'T', 'J', 'K']

// Per-source kAlternateTotalStrokes first, then the Japanese glyph's Adobe-Japan1
// count (海 9, not 10), then kTotalStrokes, whose second value is for zh-Hant.
function unihanStrokeFallback(char: string, region: number): number {
  const entry = unihan.get(char.codePointAt(0)!)
  const alternate = entry?.altStrokes?.[IRG_SOURCE[region]!]
  if (alternate) return alternate
  if (region === JP_INDEX && entry?.adobeStrokes) return entry.adobeStrokes
  const values = entry?.strokes
  if (!values?.length) return 0
  return region === 0 ? values[0]! : (values[1] ?? values[0])!
}

function pick<T extends object, K extends keyof T>(
  source: T | undefined,
  ...keys: K[]
): Partial<T> {
  const out: Partial<T> = {}
  for (const key of keys)
    if (source?.[key] !== undefined) out[key] = source[key]
  return out
}

// Two regions agree if EITHER typeface gives them one glyph: a difference only
// the sans faces make (了, 人) is a design choice. The union is not transitive,
// so groups are connected components.
function unifiedSignature(
  sans: (number | undefined)[],
  serif: (number | undefined)[],
  codePoints: number[],
): string {
  const parent = sans.map((_, i) => i)
  const find = (x: number): number =>
    parent[x] === x ? x : (parent[x] = find(parent[x]!))

  const agree = (a: (number | undefined)[], i: number, j: number) =>
    a[i] !== undefined && a[i] === a[j]

  for (let i = 0; i < parent.length; i++)
    for (let j = i + 1; j < parent.length; j++) {
      // Neither face covers it: only the codepoint can say they agree
      const sameUnmeasuredCodePoint =
        codePoints[i] === codePoints[j] &&
        sans[i] === undefined &&
        sans[j] === undefined &&
        serif[i] === undefined &&
        serif[j] === undefined
      if (!agree(sans, i, j) && !agree(serif, i, j) && !sameUnmeasuredCodePoint)
        continue
      const [ri, rj] = [find(i), find(j)]
      if (ri !== rj) parent[rj] = ri
    }
  return partitionSignature(parent.map((_, i) => find(i)))
}

let rows: CharRow[] = []

const choices = (
  fallback: string,
  ...groups: (string[] | undefined)[]
): string[] => {
  const forms = [...new Set(groups.flatMap((group) => group ?? []))]
  return forms.length > 0 ? forms : [fallback]
}

const mainlandCandidates = (key: string): string[] => {
  const direct = ts.get(key)
  const reversed = standardToCn.get(key)
  // ST also holds substitutions; a reversed form the mainland lists separately
  // stays an alternative rather than replacing the key.
  if (
    !direct?.length &&
    listsChar(0, key) &&
    reversed?.some((char) => listsChar(0, char))
  )
    return choices(key, [key], reversed)
  return choices(key, direct, reversed)
}

const convertedCandidates = (key: string): RegionalTuple<string[]> => [
  mainlandCandidates(key),
  choices(key, hkVariants.get(key)),
  choices(key, twVariants.get(key)),
  choices(key, standardToJp.get(key)),
  choices(key, standardToKr.get(key)),
]

const candidatesByRow = new Map<CharRow, RegionalTuple<string[]>>()

function buildRow(
  key: string,
  chars: RegionalTuple<string>,
  { aka, alternatives }: Pick<CharRow, 'aka' | 'alternatives'> = {},
): CharRow {
  const codePoints = chars.map((c) => c.codePointAt(0)) as RegionalTuple<number>
  const sansCids = codePoints.map((cp, i) => sansCMaps[i]!.get(cp))
  const serifCids = codePoints.map((cp, i) => serifCMaps[i]!.get(cp))

  // Only an explicit JPShinjitaiCharacters pair makes the key Japan's old form
  const oldChar = standardToJp.get(key)?.includes(chars[JP_INDEX]!)
    ? key
    : undefined
  const oldPoint = oldChar?.codePointAt(0)
  const signature =
    oldPoint === undefined
      ? unifiedSignature(sansCids, serifCids, codePoints)
      : unifiedSignature(
          [...sansCids, sansCMaps[JP_INDEX]!.get(oldPoint)],
          [...serifCids, serifCMaps[JP_INDEX]!.get(oldPoint)],
          [...codePoints, oldPoint],
        )
  const glyph = signature.slice(0, REGIONS.length)
  const cp = partitionSignature(codePoints)

  const listings = chars.map((char, region) => listingOf(region, char))
  const tier = listings.map((entry) => entry?.tier ?? 0) as CharRow['tier']
  const listing = listings.map((entry) =>
    entry ? (entry.primary ? 'primary' : 'glossed') : 'unlisted',
  ) as CharRow['listing']
  // Each language's reading comes from its own region's codepoint
  const readings = {
    ...unihan.get(codePoints[0])?.readings,
    ...pick(unihan.get(codePoints[1])?.readings, 'cantonese'),
    ...pick(unihan.get(codePoints[JP_INDEX]!)?.readings, 'on', 'kun'),
    ...pick(unihan.get(codePoints[KR_INDEX]!)?.readings, 'korean'),
  }
  const freq = chars.map(
    (char, region) => frequencyByRegion[region]?.get(char) ?? null,
  ) as RegionalTuple<number | null>

  const row: CharRow = {
    key,
    chars,
    ...(aka?.length ? { aka } : {}),
    ...(alternatives && Object.keys(alternatives).length > 0
      ? { alternatives }
      : {}),
    ...(oldChar
      ? {
          old: {
            char: oldChar,
            glyph: Number(signature[REGIONS.length]),
            strokes: unihanStrokeFallback(oldChar, JP_INDEX),
            ...(jpFrequency.has(oldChar)
              ? { freq: jpFrequency.get(oldChar) }
              : {}),
          },
        }
      : {}),
    cp,
    glyph,
    strokes: chars.map(unihanStrokeFallback) as RegionalTuple<number>,
    ...(freq.some((rank) => rank !== null) ? { freq } : {}),
    tier,
    listing,
    common: tier.filter(Boolean).length,
    ...(Object.keys(readings).length > 0 ? { readings } : {}),
  }

  const supplementalFont: Partial<Record<Style, Column[]>> = {}
  for (const style of STYLES) {
    const maps = style === 'sans' ? sansCMaps : serifCMaps
    const columns: Column[] = []
    for (const [region, id] of REGIONS.entries()) {
      const font = fontIndexOf(row, region)
      if (!maps[font]!.has(codePoints[region]!)) columns.push(id)
    }
    if (oldPoint !== undefined && !maps[oldFontIndexOf(row)]!.has(oldPoint))
      columns.push('old')
    if (columns.length > 0) supplementalFont[style] = columns
  }
  if (Object.keys(supplementalFont).length > 0)
    row.supplementalFont = supplementalFont

  return row
}

for (const key of keys) {
  const candidates = convertedCandidates(key)
  const chars = candidates.map((forms) => forms[0]!) as RegionalTuple<string>
  const row = buildRow(key, chars)
  candidatesByRow.set(row, candidates)
  rows.push(row)
}

interface PendingUncertain {
  from: string
  to: string
  char: string
  region: Region
}

const pendingUncertain: PendingUncertain[] = []
const rootsByRow = new WeakMap<CharRow, string[]>()

const listedRegions = (char: string) =>
  REGIONS.filter((_, region) => listingOf(region, char) !== undefined).length

const rowListedRegions = (char: string, regions: number = REGIONS.length) =>
  rowCovers.slice(0, regions).filter((covers) => covers.has(char)).length

function chooseKey(
  names: string[],
  chars: RegionalTuple<string>,
  fallback: string[] = [],
): string {
  // Korean forms must not rename rows (and URLs) that CN/HK/TW/JP already
  // settle, so those four decide the key whenever they can.
  const baseChars = chars.slice(0, JP_INDEX + 1)
  const baseEligible = names.filter(
    (name) =>
      baseChars.includes(name) || rowListedRegions(name, JP_INDEX + 1) > 0,
  )
  const eligible = names.filter(
    (name) => chars.includes(name) || rowListedRegions(name) > 0,
  )
  const candidates =
    baseEligible.length > 0
      ? baseEligible
      : fallback.length > 0
        ? fallback
        : eligible.length > 0
          ? eligible
          : names
  const keyChars = baseEligible.length > 0 ? baseChars : chars
  const scoredRegions = baseEligible.length > 0 ? JP_INDEX + 1 : REGIONS.length
  return candidates.toSorted(
    (a, b) =>
      keyChars.filter((char) => char === b).length -
        keyChars.filter((char) => char === a).length ||
      rowListedRegions(b, scoredRegions) - rowListedRegions(a, scoredRegions) ||
      a.codePointAt(0)! - b.codePointAt(0)!,
  )[0]!
}

// Merge rows whose keys name one character (群/羣) or that share all five
// columns (才/纔). Columns are settled before the key: an unmapped 戸 fills all
// five only because OpenCC knows nothing about it.
function fold(all: CharRow[]): CharRow[] {
  const byQuad = new Map<string, string>()
  for (const row of all) {
    const quad = row.chars.join('')
    const first = byQuad.get(quad)
    if (first) sameName(first, row.key)
    else byQuad.set(quad, row.key)
  }

  const groups = new Map<string, CharRow[]>()
  for (const row of all) {
    const id = rootName(row.key)
    groups.set(id, [...(groups.get(id) ?? []), row])
  }

  const groupRoots = new Set(groups.keys())
  const namedRoots = new Map<string, Set<string>>()
  for (const [root, group] of groups)
    for (const name of group.flatMap((row) => [row.key, ...(row.aka ?? [])]))
      namedRoots.set(name, new Set([...(namedRoots.get(name) ?? []), root]))
  const normalizedRoots = new Map<string, Set<string>>()
  const rootsOf = (char: string): Set<string> => {
    const held = normalizedRoots.get(char)
    if (held) return held
    const roots = new Set([
      ...(namedRoots.get(char) ?? []),
      ...normalize(char)
        .map(rootName)
        .filter((root) => groupRoots.has(root)),
    ])
    normalizedRoots.set(char, roots)
    return roots
  }

  const out: CharRow[] = []
  for (const [groupRoot, group] of groups) {
    const names = [...new Set(group.flatMap((r) => [r.key, ...(r.aka ?? [])]))]
    const regionalCandidates = REGIONS.map((_, region) => [
      ...new Set(group.flatMap((row) => candidatesByRow.get(row)![region])),
    ]) as RegionalTuple<string[]>

    const ownersOf = (char: string): Set<string> => {
      // Even when the name is also a simplification of others (台, 后, 里)
      if (names.includes(char)) return new Set([groupRoot])
      const owners = rootsOf(char)
      return owners.size > 0 ? owners : new Set([groupRoot])
    }
    const belongsOnlyHere = (char: string) => {
      const owners = ownersOf(char)
      return owners.size === 1 && owners.has(groupRoot)
    }

    const safeForms = [
      ...new Set([...names, ...regionalCandidates.flat()]),
    ].filter(belongsOnlyHere)
    const support = REGIONS.filter((_, region) =>
      safeForms.some((char) => listingOf(region, char) !== undefined),
    ).length

    const reference = names.toSorted(
      (a, b) =>
        listedRegions(b) - listedRegions(a) ||
        a.codePointAt(0)! - b.codePointAt(0)!,
    )[0]!

    const allowed = regionalCandidates.map((candidates, region) =>
      candidates.filter((char) => {
        // A group attested in one region only keeps forms it does not share,
        // and records the shared ones as uncertain links instead
        if (belongsOnlyHere(char) || support !== 1) return true
        for (const other of ownersOf(char))
          if (other !== groupRoot)
            pendingUncertain.push({
              from: groupRoot,
              to: other,
              char,
              region: REGIONS[region]!,
            })
        return false
      }),
    ) as RegionalTuple<string[]>

    // A listed form wins, searched across the whole group: JPShinjitaiCharacters
    // keys pre-reform shapes (郞 for 郎) that OpenCC cannot map back.
    const chars = REGIONS.map((_, region) => {
      const produced = allowed[region]!
      return (
        produced.find((char) => listsChar(region, char)) ??
        names.find((name) => listsChar(region, name)) ??
        safeForms.find((char) => listsChar(region, char)) ??
        produced.find((char) => sansCMaps[region]!.has(char.codePointAt(0)!)) ??
        reference
      )
    }) as RegionalTuple<string>

    const alternatives: NonNullable<CharRow['alternatives']> = {}
    for (const [region, id] of REGIONS.entries()) {
      const selected = chars[region]!
      const candidates = [
        ...new Set([...regionalCandidates[region]!, ...safeForms]),
      ]
      const listed = candidates
        .filter(belongsOnlyHere)
        .filter((char) => char !== selected)
        .map((char) => listingOf(region, char))
        .filter((entry): entry is Listing => entry !== undefined)
        .map(({ char, tier, primary }) => ({
          char,
          tier,
          kind: primary ? ('primary' as const) : ('glossed' as const),
        }))
      if (listed.length > 0) alternatives[id] = listed
    }

    const key = chooseKey(
      names,
      chars,
      [...new Set(chars)].filter(belongsOnlyHere),
    )
    const aka = names.filter((name) => name !== key)

    const folded = buildRow(key, chars, { aka, alternatives })
    rootsByRow.set(folded, [groupRoot])
    out.push(folded)
  }
  return out
}

// An unlisted normalization target is not a row (戱 is covered by 戯 under 戲)
rows = fold(rows).filter((row) => row.common > 0)

// Give any primary list entry normalization lost its own row, e.g. ST targets
// missing from TS (昵 -> 暱).
const accounted = REGIONS.map(
  (region, index) =>
    new Set(
      rows.flatMap((row) => [
        row.chars[index],
        ...(row.alternatives?.[region] ?? []).map((entry) => entry.char),
      ]),
    ),
)
for (const [region, source] of rowEntries.entries())
  for (const char of source) {
    if (accounted[region]!.has(char)) continue
    const fallback = buildRow(
      char,
      REGIONS.map(() => char) as RegionalTuple<string>,
    )
    for (const set of accounted) set.add(char)
    rootsByRow.set(fallback, [rootName(char)])
    rows.push(fallback)
  }

// Fallback rows can duplicate another row's five columns; merge them
{
  const byQuad = new Map<string, CharRow[]>()
  for (const row of rows) {
    const id = row.chars.join('')
    byQuad.set(id, [...(byQuad.get(id) ?? []), row])
  }
  rows = [...byQuad.values()].map(([first, ...rest]) => {
    if (rest.length === 0) return first!
    const group = [first!, ...rest]
    const alternatives: NonNullable<CharRow['alternatives']> = {}
    for (const [region, id] of REGIONS.entries()) {
      const selected = first!.chars[region]!
      const listed = new Map<string, ListedAlternative>()
      for (const row of group)
        for (const entry of row.alternatives?.[id] ?? [])
          if (entry.char !== selected) {
            const held = listed.get(entry.char)
            listed.set(entry.char, {
              char: entry.char,
              tier: Math.min(held?.tier ?? entry.tier, entry.tier),
              kind:
                held?.kind === 'primary' || entry.kind === 'primary'
                  ? 'primary'
                  : 'glossed',
            })
          }
      if (listed.size > 0) alternatives[id] = [...listed.values()]
    }
    const names = [
      ...new Set(group.flatMap((row) => [row.key, ...(row.aka ?? [])])),
    ]
    const key = chooseKey(names, first!.chars)
    const merged = buildRow(key, first!.chars, {
      aka: names.filter((name) => name !== key),
      alternatives,
    })
    rootsByRow.set(merged, [
      ...new Set(group.flatMap((row) => rootsByRow.get(row) ?? [])),
    ])
    return merged
  })
}

// Resolve uncertain links once every root has its final row
{
  const rowByRoot = new Map<string, CharRow>()
  for (const row of rows)
    for (const root of rootsByRow.get(row) ?? []) rowByRoot.set(root, row)

  const held = new Map<CharRow, Map<string, UncertainRelation>>()
  const add = (row: CharRow, other: CharRow, char: string, region: Region) => {
    if (row === other) return
    const relations = held.get(row) ?? new Map<string, UncertainRelation>()
    const id = `${other.key}\0${char}`
    const relation = relations.get(id) ?? {
      key: other.key,
      char,
      regions: [],
    }
    if (!relation.regions.includes(region)) relation.regions.push(region)
    relations.set(id, relation)
    held.set(row, relations)
  }

  for (const relation of pendingUncertain) {
    const from = rowByRoot.get(relation.from)
    const to = rowByRoot.get(relation.to)
    if (!from || !to) continue
    add(from, to, relation.char, relation.region)
    add(to, from, relation.char, relation.region)
  }

  for (const [row, relations] of held) {
    row.uncertain = [...relations.values()]
      .map((relation) => ({
        ...relation,
        regions: REGIONS.filter((region) => relation.regions.includes(region)),
      }))
      .toSorted(
        (a, b) =>
          a.key.codePointAt(0)! - b.key.codePointAt(0)! ||
          a.char.codePointAt(0)! - b.char.codePointAt(0)!,
      )
  }
}

// Duplicates would make key and alias lookups silently overwrite each other
{
  const keysSeen = new Set<string>()
  const quadsSeen = new Set<string>()
  for (const row of rows) {
    if (keysSeen.has(row.key)) throw new Error(`duplicate row key: ${row.key}`)
    keysSeen.add(row.key)
    const quad = row.chars.join('\0')
    if (quadsSeen.has(quad))
      throw new Error(`duplicate regional columns: ${row.chars.join(' / ')}`)
    quadsSeen.add(quad)
  }
  const namedBy = new Map<string, string>()
  for (const row of rows)
    for (const name of [row.key, ...(row.aka ?? [])])
      if (!namedBy.has(name)) namedBy.set(name, row.key)
  for (const row of rows)
    for (const region of REGIONS)
      for (const alternative of row.alternatives?.[region] ?? [])
        if (
          namedBy.has(alternative.char) &&
          namedBy.get(alternative.char) !== row.key
        )
          throw new Error(
            `${row.key}.${region} alternative belongs to row ${namedBy.get(alternative.char)}`,
          )
}

const FREQ_LAST = Number.MAX_SAFE_INTEGER
rows.sort(
  (a, b) =>
    b.common - a.common ||
    (a.freq?.[0] ?? FREQ_LAST) - (b.freq?.[0] ?? FREQ_LAST) ||
    a.key.codePointAt(0)! - b.key.codePointAt(0)!,
)

const stats: Stats = {
  rows: rows.length,
  identical: rows.filter((row) => row.glyph === '00000').length,
  allDiffer: rows.filter((row) => row.glyph === '01234').length,
}

await buildStrokeData(rows)

await mkdir(DATA_DIR, { recursive: true })
await writeFile(
  join(DATA_DIR, 'chars.json'),
  `${JSON.stringify({ stats, rows })}\n`,
)
await buildNotices()

console.error(
  `\n${rows.length} rows, ${stats.identical} identical everywhere, ${stats.allDiffer} differ in all five`,
)
