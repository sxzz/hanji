/** Interface languages. The language never enters the URL: one prerendered
 * build in the default locale, the reader's choice applied on the client. */
export const LOCALES = [
  'zh-CN',
  'zh-TW',
  'zh-HK',
  'ja-JP',
  'ko-KR',
  'en-US',
] as const
export type Locale = (typeof LOCALES)[number]
