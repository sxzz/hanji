/**
 * Generates the character dataset and stroke assets consumed by Vite.
 *
 * A row is a character group: one abstract character, with each of the five
 * columns holding the codepoint that region actually uses. The row key is the
 * orthodox (traditional) form, derived by deterministic normalization rather
 * than union-find -- many-to-one relations like 台 -> 臺/檯/颱 and 发 -> 發/髮
 * make union-find merge chains blow up.
 *
 * Every common character is listed, including the ~40% written identically
 * everywhere. Difference is a facet to filter on, not the entry condition.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { format, resolveConfig } from 'prettier'
import { fontIndexOf, oldFontIndexOf } from '#shared/row.ts'
import { SOURCES } from '#shared/sources.ts'
import {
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
import { buildStrokeData } from './build-strokes.ts'
import { parseCMap, partitionSignature } from './cmap.ts'
import {
  DATA_DIR,
  loadUnihan,
  NOTICES_DIR,
  parseCharList,
  parseCountFrequencyCsv,
  parseDict,
  parseFrequency,
  parsePrimaryCharList,
  parseTaiwanFrequency,
  raw,
  rawText,
  reverseDict,
  ROOT,
} from './sources.ts'
const dict = async (name: string) =>
  parseDict(await rawText(`opencc/${name}.txt`))

console.error('Loading sources...')

const LISTS = [
  'cn-1',
  'cn-2',
  'cn-3',
  'tw-common',
  'tw-sub',
  'hk-common',
  'jp-joyo',
  'jp-grade',
  'kr-basic',
] as const
type ListName = (typeof LISTS)[number]

const listTexts = await Promise.all(
  LISTS.map((name) => rawText(`charlist/${name}.txt`)),
)
const sets = (parse: (text: string) => string[]) =>
  Object.fromEntries(
    LISTS.map((name, index) => [name, new Set(parse(listTexts[index]!))]),
  ) as Record<ListName, Set<string>>

/** Every character a list covers, glossed variants included: listing levels. */
const covers = sets(parseCharList)
/** Only what a list enters in its own right: whether two characters are two. */
const entries = sets(parsePrimaryCharList)

const {
  'cn-1': cn1,
  'cn-2': cn2,
  'cn-3': cn3,
  'tw-common': twCommon,
  'tw-sub': twSub,
  'hk-common': hk,
  'jp-joyo': jpJoyo,
  'jp-grade': jpGrade,
  'kr-basic': krBasic,
} = covers

const [st, ts, twVariants, hkVariants, jpShinjitai] = await Promise.all([
  dict('STCharacters'),
  dict('TSCharacters'),
  dict('TWVariants'),
  dict('HKVariants'),
  dict('JPShinjitaiCharacters'),
])

const CMAP_REGION = ['CN', 'HK', 'TW', 'JP', 'KR'] as const
const REGION_IDS = ['cn', 'hk', 'tw', 'jp', 'kr'] as const
const JP_INDEX = REGION_IDS.indexOf('jp')
const KR_INDEX = REGION_IDS.indexOf('kr')

const loadCMaps = (style: 'sans' | 'serif') =>
  Promise.all(
    CMAP_REGION.map(async (r) =>
      parseCMap(await rawText(`cmap/${style}-${r}.txt`)),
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

// Regional form -> OpenCC standard form. JPShinjitaiCharacters already runs
// shinjitai -> orthodox, so it needs no reversing.
const twToStandard = reverseDict(twVariants)
const hkToStandard = reverseDict(hkVariants)
const standardToCn = reverseDict(st)

/**
 * Korean education-list form -> the shared character used as row identity.
 *
 * These are encoded regional/old forms, not merely KR-font outlines: Korea's
 * source list enters 靑 while the other four enter 青, for example. Unicode
 * IRG N2200 reproduces the official education list and its permitted standard
 * forms; U+2E569 is its encoded replacement for the listed old form of 衰.
 * Keeping the finite cross-codepoint pairs here lets the Korean column retain
 * the official form without inventing a second abstract character.
 *
 * https://www.unicode.org/L2/L2017/17173-irgn2200-unihan-db.pdf
 */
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
/**
 * Orthodox form -> the shinjitai Japan writes.
 *
 * Several shinjitai can share one orthodox form, and taking whichever came
 * first hands Japan a character its tables never mention: 鹽 came back as 䀋
 * rather than 塩, 莊 as 庄 rather than 荘. Japan's own tables break the tie.
 */
const standardToJp = ((): Map<string, string[]> => {
  const japanese = new Set([...covers['jp-joyo'], ...covers['jp-grade']])
  const out = new Map<string, string[]>()
  for (const [shinjitai, orthodox] of jpShinjitai)
    for (const form of orthodox) {
      if (form === shinjitai) continue
      const candidates = out.get(form) ?? []
      if (!candidates.includes(shinjitai)) candidates.push(shinjitai)
      out.set(form, candidates)
    }
  for (const candidates of out.values())
    candidates.sort((a, b) => Number(japanese.has(b)) - Number(japanese.has(a)))
  return out
})()

/**
 * The lists that generate rows, grouped by the region publishing them.
 * Taiwan's secondary list and Japan's grade list only set listing levels.
 */
const REGION_LISTS: Set<string>[][] = [
  [entries['cn-1'], entries['cn-2'], entries['cn-3']],
  [entries['hk-common']],
  [entries['tw-common']],
  [entries['jp-joyo']],
  [entries['kr-basic']],
]

/**
 * True when one region's own lists carry both characters.
 *
 * OpenCC's variant tables mix two relations. One is a regional way of writing
 * a single character (裏 / 裡) -- an identity, and reversing it is right. The
 * other is one character standing in for another: Taiwan writes 着 as 著,
 * postwar Japan writes 缺 as 欠, 罐 as 缶, 辯 as 弁. Reversing those is wrong,
 * because the character on the arrow's tail is current in its own right.
 *
 * A region listing the two side by side is that region saying they are two
 * characters, which is the evidence this uses -- no hand-kept exception list.
 */
function listedTogether(a: string, b: string): boolean {
  return REGION_LISTS.some(
    (lists) => lists.some((l) => l.has(a)) && lists.some((l) => l.has(b)),
  )
}

/**
 * Map any regional form back to its orthodox form. This can yield several --
 * 发 normalizes to both 發 and 髮, which are genuinely different characters.
 *
 * A character listed among its own ST values is itself a traditional form
 * (台, 里, 后, 只, 面, 干). Those keep themselves as a key, and additionally
 * keep whatever orthodox form they stand in for as a simplified or shinjitai
 * character.
 */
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

  // Folded into another character that its own region lists separately: keep
  // a row of its own as well, so 著 is not only "how Taiwan writes 着".
  if ([...keys].some((key) => key !== char && listedTogether(char, key)))
    keys.add(char)

  return [...keys]
}

/**
 * Keys that name the same character.
 *
 * `JPShinjitaiCharacters` names the character itself alongside the orthodox
 * form when the two are one character written two ways: `群 -> 群 羣`,
 * `唇 -> 唇 脣`, `峰 -> 峰 峯`. Both then become keys -- the regional variant
 * tables point the other way -- and the character ends up with two rows, one
 * of them carrying Hong Kong's form and one everybody else's.
 *
 * The self-naming is what marks the relation. A substitution names only the
 * other character (`台 -> 臺`, `欠 -> 缺`), and a simplification that stands
 * for several characters comes from STCharacters instead (`复 -> 復 複 覆`),
 * so neither is caught here.
 */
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

// Unlike a simplification that can stand for several characters, every pair
// in the Korean normalization table is explicitly one character. Joining the
// names here prevents a many-to-one ST mapping (鸡 -> 雞/鷄) from generating a
// second Korean-only row for the regional form.
for (const [regional, standards] of krToStandard)
  for (const standard of standards) sameName(standard, regional)

const regionSets = [cn1, cn2, cn3, twCommon, hk, jpJoyo, krBasic]
const keys = new Set<string>()
for (const set of regionSets)
  for (const char of set) {
    for (const key of normalize(char)) keys.add(key)
    const forms = jpShinjitai.get(char) ?? []
    if (forms.includes(char))
      for (const form of forms)
        // Unless a region's own table enters them side by side, in which case
        // that region has already said they are two characters
        if (!listedTogether(char, form)) sameName(char, form)
  }

console.error(
  `union of the five common-character lists: ${new Set(regionSets.flatMap((s) => [...s])).size} chars -> ${keys.size} orthodox keys`,
)

function tierOf(chars: RegionalTuple<string>): RegionalTuple<number> {
  const [cn, hkChar, tw, jp, kr] = chars
  return [
    cn1.has(cn) ? 1 : cn2.has(cn) ? 2 : cn3.has(cn) ? 3 : 0,
    hk.has(hkChar) ? 1 : 0,
    twCommon.has(tw) ? 1 : twSub.has(tw) ? 2 : 0,
    jpGrade.has(jp) ? 2 : jpJoyo.has(jp) ? 1 : 0,
    krBasic.has(kr) ? 1 : 0,
  ]
}

/** IRG source letter per region, per https://www.unicode.org/irg/prefixes.html */
const IRG_SOURCE: RegionalTuple<string> = ['G', 'H', 'T', 'J', 'K']

/**
 * Unihan fallback for regions without a resolved stroke-order drawing.
 *
 * 1. kAlternateTotalStrokes names the IRG sources whose count differs from
 *    kTotalStrokes, so a region listed there is answered outright. It is the
 *    purpose-built field and the most authoritative, but it reaches only
 *    about a hundred codepoints.
 * 2. kRSAdobe_Japan1_6 analyzes the glyph in Adobe-Japan1-6, a Japanese
 *    collection, so radical plus residue is the count for the Japanese form
 *    -- 突 8 rather than 9, 海 9 rather than 10. It covers about 90% of the
 *    Japanese column, and applies to that column alone.
 * 3. kTotalStrokes otherwise. It carries at most two values, the first
 *    preferred for zh-Hans and the second for zh-Hant, with no finer split,
 *    so HK/TW/JP/KR fall back to the second.
 */
function unihanStrokeFallback(char: string, region: number): number {
  const entry = unihan.get(char.codePointAt(0)!)
  const alternate = entry?.altStrokes?.[IRG_SOURCE[region]!]
  if (alternate) return alternate
  if (region === JP_INDEX && entry?.adobeStrokes) return entry.adobeStrokes
  const values = entry?.strokes
  if (!values?.length) return 0
  return region === 0 ? values[0]! : (values[1] ?? values[0])!
}

function initialStrokesOf(chars: RegionalTuple<string>): RegionalTuple<number> {
  return chars.map(unihanStrokeFallback) as RegionalTuple<number>
}

/** Keep only the named keys, dropping the ones that are absent. */
function pick<T extends object, K extends keyof T>(
  source: T | undefined,
  ...keys: K[]
): Partial<T> {
  const out: Partial<T> = {}
  for (const key of keys)
    if (source?.[key] !== undefined) out[key] = source[key]
  return out
}

/**
 * Two regions write a character the same way if EITHER typeface gives them one
 * glyph. Source Han Sans hands Japan its own glyph for a fifth of common
 * characters; for a couple of hundred of those the serif faces do not, which
 * marks the difference as that typeface's design decision rather than a
 * regional one. Agreement in either face is therefore taken as agreement. If
 * neither face covers a codepoint, its same-codepoint columns remain one
 * unmeasured group; different codepoints still remain distinct and are drawn
 * by the project's supplemental fonts.
 *
 * The union of two equivalence relations need not be transitive, so the groups
 * are the connected components rather than the pairs themselves.
 */
function unifiedSignature(
  sans: (number | undefined)[],
  serif: (number | undefined)[],
  codePoints?: (number | undefined)[],
): string {
  const parent = sans.map((_, i) => i)
  const find = (x: number): number =>
    parent[x] === x ? x : (parent[x] = find(parent[x]!))

  const agree = (a: (number | undefined)[], i: number, j: number) =>
    a[i] !== undefined && a[i] === a[j]

  for (let i = 0; i < parent.length; i++)
    for (let j = i + 1; j < parent.length; j++) {
      const sameUnmeasuredCodePoint =
        codePoints?.[i] !== undefined &&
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
  // Groups are numbered by first appearance, so adding a participant at the
  // end never renumbers the ones before it.
  return partitionSignature(parent.map((_, i) => find(i)))
}

let rows: CharRow[] = []
const byGlyph: Record<string, number> = {}
const byCp: Record<string, number> = {}
let done = 0

/** Every form OpenCC says a region can write an orthodox form as. */
const choices = (
  fallback: string,
  ...groups: (string[] | undefined)[]
): string[] => {
  const forms = [...new Set(groups.flatMap((group) => group ?? []))]
  return forms.length > 0 ? forms : [fallback]
}

const mainlandListsChar = (char: string) =>
  REGION_LISTS[0]!.some((list) => list.has(char))

const mainlandCandidates = (key: string): string[] => {
  const direct = ts.get(key)
  const reversed = standardToCn.get(key)
  // ST contains lexical substitutions as well as missing reverse mappings.
  // When both sides are independent mainland entries, the reverse evidence
  // remains an alternative but cannot replace the row's own listed form.
  if (
    !direct?.length &&
    mainlandListsChar(key) &&
    reversed?.some(mainlandListsChar)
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

const candidatesByRow = new WeakMap<CharRow, RegionalTuple<string[]>>()

function buildRow(
  key: string,
  chars: RegionalTuple<string>,
  aka?: string[],
  candidates: RegionalTuple<string[]> = chars.map((char) => [
    char,
  ]) as RegionalTuple<string[]>,
  alternatives?: CharRow['alternatives'],
): CharRow {
  const codePoints = chars.map((c) => c.codePointAt(0)) as RegionalTuple<number>
  const sansCids = codePoints.map((cp, i) => sansCMaps[i]!.get(cp))
  const serifCids = codePoints.map((cp, i) => serifCMaps[i]!.get(cp))

  /**
   * Japan's pre-reform form must be an explicit JPShinjitaiCharacters pair.
   * A different key and Japanese column alone proves nothing: it can also be
   * a regional substitution or a conservative unlisted fallback.
   */
  const oldChar = standardToJp.get(key)?.includes(chars[JP_INDEX]!)
    ? key
    : undefined
  const oldPoint = oldChar?.codePointAt(0)
  const oldSans =
    oldPoint === undefined ? undefined : sansCMaps[JP_INDEX]!.get(oldPoint)
  const hasOld = oldChar !== undefined
  const oldSerif =
    oldPoint === undefined ? undefined : serifCMaps[JP_INDEX]!.get(oldPoint)

  const signature = unifiedSignature(
    hasOld ? [...sansCids, oldSans] : sansCids,
    hasOld ? [...serifCids, oldSerif] : serifCids,
    hasOld ? [...codePoints, oldPoint] : codePoints,
  )
  const glyph = signature.slice(0, REGION_IDS.length)
  const cp = partitionSignature(codePoints)

  const tier = tierOf(chars)
  const listing = chars.map((char, region) => {
    const entry = listingOf(region, char)
    return entry ? (entry.primary ? 'primary' : 'glossed') : 'unlisted'
  }) as CharRow['listing']
  // Readings belong to the character, and each region's own codepoint carries
  // its own: 国 has the Mandarin reading, 国 the Japanese one.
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
    ...(hasOld
      ? {
          old: {
            char: oldChar,
            glyph: Number(signature[REGION_IDS.length]),
            strokes: unihanStrokeFallback(oldChar, JP_INDEX),
            ...(jpFrequency.has(oldChar)
              ? { freq: jpFrequency.get(oldChar) }
              : {}),
          },
        }
      : {}),
    cp,
    glyph,
    strokes: initialStrokesOf(chars),
    ...(freq.some((rank) => rank !== null) ? { freq } : {}),
    tier,
    listing,
    common: tier.filter(Boolean).length,
    ...(Object.keys(readings).length > 0 ? { readings } : {}),
  }

  const mapsByStyle: Record<Style, typeof sansCMaps> = {
    sans: sansCMaps,
    serif: serifCMaps,
  }
  const supplementalFont: Partial<Record<Style, Column[]>> = {}
  for (const style of STYLES) {
    const maps = mapsByStyle[style]
    const columns: Column[] = []
    for (const [region, id] of REGION_IDS.entries()) {
      const font = fontIndexOf(row, region)
      if (!maps[font]!.has(codePoints[region]!)) columns.push(id)
    }
    if (
      hasOld &&
      oldPoint !== undefined &&
      !maps[oldFontIndexOf(row)]!.has(oldPoint)
    )
      columns.push('old')
    if (columns.length > 0) supplementalFont[style] = columns
  }
  if (Object.keys(supplementalFont).length > 0)
    row.supplementalFont = supplementalFont

  candidatesByRow.set(row, candidates)
  return row
}

for (const key of keys) {
  const candidates = convertedCandidates(key)
  const chars = candidates.map(
    (forms) => forms[0] ?? key,
  ) as RegionalTuple<string>
  const row = buildRow(key, chars, undefined, candidates)
  rows.push(row)
  if (++done % 1000 === 0) console.error(`  ${done}/${keys.size}`)
}

/** Does one of a region's own primary tables enter this character? */
const listsChar = (region: number, char: string) =>
  REGION_LISTS[region]!.some((list) => list.has(char))

interface Listing {
  char: string
  tier: number
  primary: boolean
}

/** Listing evidence for one form, without losing whether it was only glossed. */
function listingOf(region: number, char: string): Listing | undefined {
  if (region === 0) {
    const tier = cn1.has(char) ? 1 : cn2.has(char) ? 2 : cn3.has(char) ? 3 : 0
    if (!tier) return undefined
    return {
      char,
      tier,
      primary:
        entries['cn-1'].has(char) ||
        entries['cn-2'].has(char) ||
        entries['cn-3'].has(char),
    }
  }
  if (region === 1) {
    if (!hk.has(char)) return undefined
    return {
      char,
      tier: 1,
      primary: entries['hk-common'].has(char),
    }
  }
  if (region === 2) {
    const tier = twCommon.has(char) ? 1 : twSub.has(char) ? 2 : 0
    if (!tier) return undefined
    return {
      char,
      tier,
      primary: entries['tw-common'].has(char) || entries['tw-sub'].has(char),
    }
  }
  if (region === JP_INDEX) {
    const tier = jpGrade.has(char) ? 2 : jpJoyo.has(char) ? 1 : 0
    if (!tier) return undefined
    return {
      char,
      tier,
      primary: entries['jp-joyo'].has(char) || entries['jp-grade'].has(char),
    }
  }
  if (!krBasic.has(char)) return undefined
  return { char, tier: 1, primary: entries['kr-basic'].has(char) }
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
  REGION_IDS.filter((_, region) => listingOf(region, char) !== undefined).length

/** Row-generating common lists, with bracketed forms included. */
const addressListedRegions = (char: string) =>
  [
    cn1.has(char) || cn2.has(char) || cn3.has(char),
    hk.has(char),
    twCommon.has(char),
    jpJoyo.has(char),
    krBasic.has(char),
  ].filter(Boolean).length

/** The original four-region scope, used to keep existing canonical keys. */
const addressListedBaseRegions = (char: string) =>
  [
    cn1.has(char) || cn2.has(char) || cn3.has(char),
    hk.has(char),
    twCommon.has(char),
    jpJoyo.has(char),
  ].filter(Boolean).length

/** Prefer a group name; use a proven-safe displayed form only as a fallback. */
function chooseKey(
  names: string[],
  chars: RegionalTuple<string>,
  fallback: string[] = [],
): string {
  // Korea is opt-in, so adding its often older encoded forms must not rename
  // an established row or canonical URL. Choose exactly as the original
  // CN/HK/TW/JP table would when it has any evidence; Korean-only rows still
  // fall through to the full five-region choice below.
  const baseChars = chars.slice(0, JP_INDEX + 1)
  const baseEligible = names.filter(
    (name) => baseChars.includes(name) || addressListedBaseRegions(name) > 0,
  )
  const eligible = names.filter(
    (name) => chars.includes(name) || addressListedRegions(name) > 0,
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
  const addressScore =
    baseEligible.length > 0 ? addressListedBaseRegions : addressListedRegions
  return candidates.toSorted(
    (a, b) =>
      keyChars.filter((char) => char === b).length -
        keyChars.filter((char) => char === a).length ||
      addressScore(b) - addressScore(a) ||
      a.codePointAt(0)! - b.codePointAt(0)!,
  )[0]!
}

/**
 * Fold the rows that name one character into a single one.
 *
 * Two things can put a character in the table twice. The tables can disagree
 * about which form is orthodox, which `sameName` has already recorded -- 群
 * and 羣, 唇 and 脣, 戸 and 戶. Or two orthodox forms can simply come out with
 * the same five columns, as 才 and 纔 do.
 *
 * The columns are settled first and the key chosen from them afterwards. A
 * key that no table maps anywhere fills all five of its own columns, which
 * would otherwise make it look like the form everyone writes: 戸 fills 戸戸戸戸
 * only because OpenCC has nothing to say about it, while 戶 knows it is 户 on
 * the mainland.
 */
function fold(all: CharRow[]): CharRow[] {
  // Rows join a group either because the tables call their keys one character
  // or because they come out with the same five columns anyway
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
    /** All OpenCC candidates survive until the regional form is selected. */
    const regionalCandidates = CMAP_REGION.map((_, region) => [
      ...new Set(
        group.flatMap(
          (row) =>
            (candidatesByRow.get(row)?.[region] ?? [
              row.chars[region]!,
            ]) as string[],
        ),
      ),
    ]) as RegionalTuple<string[]>

    const ownersOf = (char: string): Set<string> => {
      // A name is authoritative for its own group even when that spelling is
      // also a simplification standing for other characters (台, 后, 里).
      if (names.includes(char)) return new Set([groupRoot])
      const owners = rootsOf(char)
      // A form known only through this group's explicit regional mapping has
      // no competing final group, so it belongs here unless evidence appears.
      return owners.size > 0 ? owners : new Set([groupRoot])
    }
    const belongsOnlyHere = (char: string) => {
      const owners = ownersOf(char)
      return owners.size === 1 && owners.has(groupRoot)
    }

    /** Forms safe to carry across regions because no other final group owns them. */
    const safeForms = [
      ...new Set([...names, ...regionalCandidates.flat()]),
    ].filter(belongsOnlyHere)
    const support = REGION_IDS.filter((_, region) =>
      safeForms.some((char) => listingOf(region, char) !== undefined),
    ).length

    const reference = names.toSorted(
      (a, b) =>
        listedRegions(b) - listedRegions(a) ||
        a.codePointAt(0)! - b.codePointAt(0)!,
    )[0]!

    const allowed = regionalCandidates.map((candidates, region) =>
      candidates.filter((char) => {
        // The conservative split applies to a group attested in exactly one
        // region. A zero-attestation normalization target still needs its
        // source region's explicit form in order to represent that source.
        if (belongsOnlyHere(char) || support !== 1) return true
        for (const other of ownersOf(char))
          if (other !== groupRoot)
            pendingUncertain.push({
              from: groupRoot,
              to: other,
              char,
              region: REGION_IDS[region]!,
            })
        return false
      }),
    ) as RegionalTuple<string[]>

    /**
     * What each region writes. OpenCC's answer wins when that region's own
     * table lists it; otherwise whichever form of the group the table does
     * list, because the standard tables are what this app is built on.
     *
     * Looking across the whole group rather than at one column matters:
     * `JPShinjitaiCharacters` records Japanese pre-reform shapes -- 郎 -> 郞,
     * 研 -> 硏, 晃 -> 晄 -- as plain orthodox forms, and unlike 群 -> 群 羣 it
     * does not name the character itself, so the pre-reform shape became the
     * key and OpenCC had nothing to convert it back to for the other three
     * columns. They ended up showing a form no region writes, with a listing
     * level of zero to match.
     */
    const chars = CMAP_REGION.map((_, region) => {
      const produced = allowed[region]!
      return (
        // This region's explicit mapping, when its own table enters it
        produced.find((char) => listsChar(region, char)) ??
        // A group name or uniquely-owned form may safely cross regions
        names.find((name) => listsChar(region, name)) ??
        safeForms.find((char) => listsChar(region, char)) ??
        // Otherwise retain a drawable form from this region's own mapping
        produced.find((char) => sansCMaps[region]!.has(char.codePointAt(0)!)) ??
        // With no listing evidence, preserve the group's inherited name
        reference
      )
    }) as RegionalTuple<string>

    const alternatives: NonNullable<CharRow['alternatives']> = {}
    for (const [region, id] of REGION_IDS.entries()) {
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

    const folded = buildRow(key!, chars, aka, regionalCandidates, alternatives)
    rootsByRow.set(folded, [groupRoot])
    out.push(folded)
  }
  return out
}

// A normalization target that no region lists and that accounts for no source
// entry is not a row of its own (戱 is already represented by 戯 under 戲).
rows = fold(rows).filter((row) => row.common > 0)

/**
 * Every primary source entry must be represented as either the displayed form
 * or a listed alternative. A few mainland entries have an ST mapping whose
 * orthodox target is absent from the reverse TS table (昵 -> 暱, 稆 -> 穭).
 * Anything normalization still failed to account for gets its own row rather
 * than disappearing; font coverage is recorded separately by buildRow and
 * never changes the codepoint selected here.
 */
const rowEntries: Set<string>[] = [
  new Set([...entries['cn-1'], ...entries['cn-2'], ...entries['cn-3']]),
  entries['hk-common'],
  entries['tw-common'],
  entries['jp-joyo'],
  entries['kr-basic'],
]
const accountsFor = (region: number, char: string) =>
  rows.some(
    (row) =>
      row.chars[region] === char ||
      row.alternatives?.[REGION_IDS[region]!]?.some(
        (entry) => entry.char === char,
      ),
  )
for (const [region, source] of rowEntries.entries())
  for (const char of source) {
    if (accountsFor(region, char)) continue
    const chars = REGION_IDS.map(() => char) as RegionalTuple<string>
    const fallback = buildRow(char, chars)
    rootsByRow.set(fallback, [rootName(char)])
    rows.push(fallback)
  }

/**
 * Substituting a form can leave two rows with the same five columns -- one of
 * them named by a pre-reform shape nobody writes. One group, one row.
 */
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
    for (const [region, id] of REGION_IDS.entries()) {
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
    const merged = buildRow(
      key,
      first!.chars,
      names.filter((name) => name !== key),
      undefined,
      alternatives,
    )
    if (!merged) throw new Error(`cannot render merged row ${key}`)
    rootsByRow.set(merged, [
      ...new Set(group.flatMap((row) => rootsByRow.get(row) ?? [])),
    ])
    return merged
  })
}

/** Resolve conservative relationships only after every root has its final key. */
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
        regions: REGION_IDS.filter((region) =>
          relation.regions.includes(region),
        ),
      }))
      .toSorted(
        (a, b) =>
          a.key.codePointAt(0)! - b.key.codePointAt(0)! ||
          a.char.codePointAt(0)! - b.char.codePointAt(0)!,
      )
  }
}

/** Duplicate identities make aliases and row lookup silently overwrite data. */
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
    for (const region of REGION_IDS)
      for (const alternative of row.alternatives?.[region] ?? [])
        if (
          namedBy.has(alternative.char) &&
          namedBy.get(alternative.char) !== row.key
        )
          throw new Error(
            `${row.key}.${region} alternative belongs to row ${namedBy.get(alternative.char)}`,
          )
}

for (const row of rows) {
  byGlyph[row.glyph] = (byGlyph[row.glyph] ?? 0) + 1
  byCp[row.cp] = (byCp[row.cp] ?? 0) + 1
}

// Default order: most regions first, then mainland frequency, unranked last
const FREQ_LAST = Number.MAX_SAFE_INTEGER
rows.sort(
  (a, b) =>
    b.common - a.common ||
    (a.freq?.[0] ?? FREQ_LAST) - (b.freq?.[0] ?? FREQ_LAST) ||
    a.key.codePointAt(0)! - b.key.codePointAt(0)!,
)

// Whole-CMap tally, so the page can say how much of it this table covers
const HAN_BLOCKS: [number, number][] = [
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xf900, 0xfaff],
  [0x2_0000, 0x2_fa1f],
]
let cmapTotal = 0
let cmapDiffer = 0
const identicalSignature = '0'.repeat(REGION_IDS.length)
const allDifferSignature = REGION_IDS.map((_, index) => index).join('')
for (const [lo, hi] of HAN_BLOCKS) {
  for (let cp = lo; cp <= hi; cp++) {
    const cids = sansCMaps.map((m) => m.get(cp))
    if (cids.includes(undefined)) continue
    const serif = serifCMaps.map((m) => m.get(cp))
    cmapTotal++
    if (unifiedSignature(cids, serif) !== identicalSignature) cmapDiffer++
  }
}

const stats: Stats = {
  cmapTotal,
  cmapDiffer,
  rows: rows.length,
  identical: byGlyph[identicalSignature] ?? 0,
  allDiffer: byGlyph[allDifferSignature] ?? 0,
  byGlyph,
  byCp,
}

await buildStrokeData(rows)

await Promise.all([
  mkdir(DATA_DIR, { recursive: true }),
  mkdir(NOTICES_DIR, { recursive: true }),
])
// Older builds emitted this redundant runtime copy of shared/sources.ts.
await rm(join(DATA_DIR, 'sources.json'), { force: true })
await writeFile(
  join(DATA_DIR, 'chars.json'),
  `${JSON.stringify({ stats, rows })}\n`,
)
await writeFile(
  join(NOTICES_DIR, 'data-sources.md'),
  String(
    [
      '# Data source notice / 数据来源声明',
      '',
      'Hanji 的程序代码、界面实现与项目原创文档采用 MIT 许可；除另有注明外，Hanji 原创的数据库结构、数据选择与编排及原创元数据采用 CC BY 4.0 许可。来源数据及其派生字段仍须遵守下列各自条款，Hanji 的许可不覆盖本项目无权再授权的内容。转换方式与语料口径记录在每项备注中。',
      '',
      ...SOURCES.flatMap((source) => [
        `## ${source.name}`,
        '',
        `- 用途：${source.use['zh-CN']}`,
        `- 来源：${source.homepage}`,
        `- 许可：${source.license} (${source.licenseUrl})`,
        ...(source.note ? [`- 备注：${source.note['zh-CN']}`] : []),
        '',
      ]),
    ].join('\n'),
  ),
)

// Keep the README's table generated from the same list the app renders, so
// there is only ever one place to update attribution.
const readmePath = join(ROOT, 'README.md')
const readme = await readFile(readmePath, 'utf8')
const table = [
  '| 用途 | 来源 | 许可 |',
  '| --- | --- | --- |',
  ...SOURCES.map(
    (source) =>
      `| ${source.use['zh-CN']} | [${source.name}](${source.homepage}) | [${source.license}](${source.licenseUrl}) |`,
  ),
].join('\n')
await writeFile(
  readmePath,
  readme.replace(
    /<!-- sources:start -->[\s\S]*?<!-- sources:end -->/,
    `<!-- sources:start -->\n${table}\n<!-- sources:end -->`,
  ),
)
await writeFile(
  readmePath,
  await format(await readFile(readmePath, 'utf8'), {
    ...(await resolveConfig(readmePath)),
    filepath: readmePath,
  }),
)

const tally = (counts: Record<string, number>) =>
  Object.entries(counts)
    .toSorted((a, b) => b[1] - a[1])
    .map(([signature, count]) => `${signature}=${count}`)
    .join(' ')

console.error(`
whole CMap: ${cmapTotal} Han codepoints, ${cmapDiffer} differ between the five regions
listed:     ${rows.length} rows, ${stats.identical} identical everywhere, ${stats.allDiffer} differ in all five
by glyph:   ${tally(byGlyph)}
by cp:      ${tally(byCp)}
`)
