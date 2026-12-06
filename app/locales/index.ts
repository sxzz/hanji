import { REGIONS, type FrequencyRegion, type Region } from '#shared/types.ts'
import { zhCN } from './zh-cn.ts'
import type { Locale } from '#shared/locales.ts'

export { LOCALES, type Locale } from '#shared/locales.ts'

export const DEFAULT_LOCALE: Locale = 'zh-CN'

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

/** Each language in its own words, so readers can find theirs */
export const localeName = (code: Locale): string =>
  new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code

/** Only the default is bundled; the others load on first use */
export const LOADERS: Record<Locale, () => Promise<Messages>> = {
  'zh-CN': () => Promise.resolve(zhCN),
  'zh-TW': async () => (await import('./zh-tw.ts')).zhTW,
  'zh-HK': async () => (await import('./zh-hk.ts')).zhHK,
  'ja-JP': async () => (await import('./ja-jp.ts')).jaJP,
  'ko-KR': async () => (await import('./ko-kr.ts')).koKR,
  'en-US': async () => (await import('./en-us.ts')).enUS,
}

/**
 * First supported locale in the browser's order. Chinese tags for Hong Kong or
 * Macao take zh-HK; Taiwan or Hant take zh-TW. Undefined lets the caller fall back.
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
