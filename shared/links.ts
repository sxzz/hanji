// @unocss-include -- DictLink.icon holds UnoCSS icon classes
import { fontRegionOf } from './row.ts'
import { REGIONS, type CharRow, type Column, type Region } from './types.ts'

export const REPO_URL = 'https://github.com/sxzz/hanji'
export const ISSUES_URL = `${REPO_URL}/issues`

export interface DictLink {
  id: string
  name: string
  /** The region whose dictionary this is, if it belongs to one. */
  region?: Region
  /** UnoCSS icon class, for references that have a mark of their own. */
  icon?: string
  url: string
}

export interface DictGroupOptions {
  /** Regions whose forms are represented by reference rows. */
  formRegions?: readonly Region[]
  /** Regions whose own dictionaries are included in each row. */
  dictionaryRegions?: readonly Region[]
}

/** A character the group is written with, and the font that draws it. */
export interface Form {
  char: string
  font: Region
  /** Display column that supplied this form, when it is one of the columns. */
  column?: Column
}

/**
 * Every distinct character in the group: the five columns, plus the orthodox
 * forms that name it -- 唇 alongside 脣, 国 alongside 國.
 *
 * The references are listed per character rather than per region, because a
 * reader looking something up has a character in mind, and most dictionaries
 * carry the variants as entries of their own. One that does not simply
 * answers nothing, which costs the reader a click and no more.
 */
export function formsOf(
  row: CharRow,
  /** Regions to draw the columns from; a reader may have hidden some. */
  regions: readonly Region[] = REGIONS,
): Form[] {
  const out: Form[] = []
  const add = (char: string, font: Region, column?: Column) => {
    if (char && out.every((form) => form.char !== char))
      out.push({ char, font, ...(column ? { column } : {}) })
  }
  for (const region of regions) {
    const index = REGIONS.indexOf(region)
    add(row.chars[index]!, fontRegionOf(row, index), region)
  }
  // The key and the names it merged with are not always a column of their own
  add(row.key, 'cn')
  for (const name of row.aka ?? []) add(name, 'cn')
  for (const region of regions)
    for (const entry of row.alternatives?.[region] ?? [])
      add(entry.char, region, region)
  return out
}

const enc = encodeURIComponent
const hex = (char: string) => char.codePointAt(0)!.toString(16)

interface Dictionary extends Omit<DictLink, 'url'> {
  url: (char: string) => string
  /** Whether a lookup can work; the default is to always link. */
  covers?: (char: string) => boolean
}

const DICTIONARIES: Dictionary[] = [
  {
    id: 'zdic',
    name: '汉典',
    region: 'cn',
    url: (char) => `https://www.zdic.net/hans/${enc(char)}`,
  },
  {
    id: 'humanum',
    name: '漢語多功能字庫',
    region: 'hk',
    url: (char) =>
      `https://humanum.arts.cuhk.edu.hk/Lexis/lexi-mf/search.php?word=${enc(char)}`,
  },
  {
    id: 'shyyp',
    name: '羊羊粵語',
    region: 'hk',
    // Either script finds both forms; the site shows its visitor's own choice
    url: (char) => `https://shyyp.net/w/${enc(char)}`,
    // Only the original unified block (U+4E00-U+9FA5) answers reliably. Later
    // additions and everything beyond the BMP get a server error, and
    // Extension A does for two thirds of its characters.
    covers: (char) => {
      const code = char.codePointAt(0)!
      return code >= 0x4e_00 && code <= 0x9f_a5
    },
  },
  {
    id: 'moedict',
    name: '萌典',
    region: 'tw',
    url: (char) => `https://www.moedict.tw/${enc(char)}`,
  },
  {
    id: 'jitenon',
    name: '漢字辞典オンライン',
    region: 'jp',
    // Looked up by codepoint rather than by the character: the plain-text
    // form only reaches the search page, this one lands on the entry.
    url: (char) =>
      `https://kanji.jitenon.jp/cat/search?getdata=${hex(char)}&search=match&how=${enc('漢字')}`,
  },
  {
    id: 'jisho',
    name: 'Jisho',
    region: 'jp',
    url: (char) => `https://jisho.org/search/${enc(char)}%20%23kanji`,
  },
  {
    id: 'naver',
    name: 'NAVER 한자사전',
    region: 'kr',
    url: (char) =>
      `https://hanja.dict.naver.com/#/search?range=letter&query=${enc(char)}`,
  },
  {
    id: 'zitools',
    name: '字統网',
    url: (char) => `https://zi.tools/zi/${enc(char)}`,
  },
  {
    id: 'wiktionary',
    name: 'Wiktionary',
    icon: 'i-ooui-logo-wiktionary',
    url: (char) => `https://en.wiktionary.org/wiki/${enc(char)}`,
  },
  {
    id: 'unihan',
    name: 'Unihan',
    icon: 'i-simple-icons-unicode',
    url: (char) =>
      `https://www.unicode.org/cgi-bin/GetUnihanData.pl?codepoint=${hex(char).toUpperCase()}`,
  },
]

/** Every dictionary's own name, as the interface fonts must draw them. */
export const DICTIONARY_NAMES: readonly string[] = DICTIONARIES.map(
  (dictionary) => dictionary.name,
)

/** Outside references for one character. */
export function dictLinks(
  char: string,
  regions: readonly Region[] = REGIONS,
): DictLink[] {
  return DICTIONARIES.filter(
    (dictionary) =>
      (!dictionary.region || regions.includes(dictionary.region)) &&
      (dictionary.covers?.(char) ?? true),
  ).map(({ url, covers: _, ...dictionary }) => ({
    ...dictionary,
    url: url(char),
  }))
}

/** Every character the group is written with, each with its references. */
export function dictGroups(
  row: CharRow,
  { formRegions = REGIONS, dictionaryRegions = REGIONS }: DictGroupOptions = {},
): { form: Form; links: DictLink[] }[] {
  return formsOf(row, formRegions).map((form) => ({
    form,
    links: dictLinks(form.char, dictionaryRegions),
  }))
}

/**
 * The same references turned around: each dictionary once, with a link for
 * every form it can look up. A dictionary that covers only some of the forms
 * still keeps its place in the order.
 */
export function dictEntries(
  groups: readonly { form: Form; links: readonly DictLink[] }[],
): { link: DictLink; forms: { form: Form; url: string }[] }[] {
  const entries = new Map<
    string,
    { link: DictLink; forms: { form: Form; url: string }[] }
  >()
  for (const { form, links } of groups)
    for (const link of links) {
      const entry = entries.get(link.id) ?? { link, forms: [] }
      entry.forms.push({ form, url: link.url })
      entries.set(link.id, entry)
    }
  const order = DICTIONARIES.map((dictionary) => dictionary.id)
  return [...entries.values()].toSorted(
    (a, b) => order.indexOf(a.link.id) - order.indexOf(b.link.id),
  )
}
