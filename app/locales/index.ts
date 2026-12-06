import { REGIONS, type FrequencyRegion, type Region } from '#shared/types.ts'
import { zhCN } from './zh-cn.ts'
import type { Locale } from '#shared/locales.ts'

export { LOCALES, type Locale } from '#shared/locales.ts'

/** What the prerendered HTML carries, and what anything unmatched falls back to. */
export const DEFAULT_LOCALE: Locale = 'zh-CN'

/** The regional dictionaries native to each interface language. */
export const LOCALE_DICTIONARY_REGION = {
  'zh-CN': 'cn',
  'zh-TW': 'tw',
  'zh-HK': 'hk',
  'ja-JP': 'jp',
  'ko-KR': 'kr',
  'en-US': 'cn',
} as const satisfies Record<Locale, Region>

/** Korea has no frequency corpus, so Korean falls back to the mainland one. */
export const LOCALE_FREQUENCY_REGION = {
  ...LOCALE_DICTIONARY_REGION,
  'ko-KR': 'cn',
} as const satisfies Record<Locale, FrequencyRegion>

/** The old-form explainer follows the reader to the matching Wikipedia. */
export const LOCALE_OLD_FORM_WIKIPEDIA = {
  'zh-CN': 'https://zh.wikipedia.org/zh-cn/%E8%88%8A%E5%AD%97%E9%AB%94',
  'zh-TW': 'https://zh.wikipedia.org/zh-tw/%E8%88%8A%E5%AD%97%E9%AB%94',
  'zh-HK': 'https://zh.wikipedia.org/zh-hk/%E8%88%8A%E5%AD%97%E9%AB%94',
  'ja-JP': 'https://ja.wikipedia.org/wiki/%E6%97%A7%E5%AD%97%E4%BD%93',
  'ko-KR': 'https://ko.wikipedia.org/wiki/%EA%B5%AC%EC%9E%90%EC%B2%B4',
  'en-US': 'https://en.wikipedia.org/wiki/Ky%C5%ABjitai',
} as const satisfies Record<Locale, string>

/** Dictionaries follow either the comparison or the active interface locale. */
export function dictionaryRegionsFor(
  locale: Locale,
  visible: readonly Region[],
): Region[] {
  const local = LOCALE_DICTIONARY_REGION[locale]
  return REGIONS.filter(
    (region) => region === local || visible.includes(region),
  )
}

export type Messages = typeof zhCN

/**
 * Each language named in its own words, so a reader can find theirs whatever
 * the interface is currently set to. The names come from the platform rather
 * than a hand-kept list -- CLDR already knows what to call these.
 */
export const localeName = (code: Locale): string =>
  new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code

/**
 * Only the default is bundled with the app. The others arrive as their own
 * chunk the first time someone asks for them, so a reader never downloads a
 * language they do not read.
 */
export const LOADERS: Record<Locale, () => Promise<Messages>> = {
  'zh-CN': () => Promise.resolve(zhCN),
  'zh-TW': async () => (await import('./zh-tw.ts')).zhTW,
  'zh-HK': async () => (await import('./zh-hk.ts')).zhHK,
  'ja-JP': async () => (await import('./ja-jp.ts')).jaJP,
  'ko-KR': async () => (await import('./ko-kr.ts')).koKR,
  'en-US': async () => (await import('./en-us.ts')).enUS,
}

/**
 * The best locale for a browser's language list, in the browser's own order of
 * preference. English, Japanese, and Korean tags take their respective copy.
 * A Chinese tag naming Hong Kong or Macao takes the Hong Kong copy, one naming
 * Taiwan or the traditional script takes the Taiwanese copy, and any other
 * Chinese tag takes the simplified. Anything else leaves it undecided, so the
 * caller can fall back.
 */
export function matchLocale(tags: readonly string[]): Locale | undefined {
  for (const tag of tags) {
    const lower = tag.toLowerCase()
    const language = lower.split('-', 1)[0]
    if (language === 'en') return 'en-US'
    if (language === 'ja') return 'ja-JP'
    if (language === 'ko') return 'ko-KR'
    if (language !== 'zh') continue
    const parts = new Set(lower.split('-'))
    if (parts.has('hk') || parts.has('mo')) return 'zh-HK'
    if (parts.has('tw') || parts.has('hant')) return 'zh-TW'
    return 'zh-CN'
  }
  return undefined
}
