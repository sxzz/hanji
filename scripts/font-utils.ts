import { createHash } from 'node:crypto'
import { LOCALES, type Locale } from '#shared/locales.ts'

/** Sorted codepoints with consecutive runs merged, e.g. `U+4E00-4E02,U+4E09`. */
export function unicodeRange(chars: Iterable<string>): string {
  const points = [...chars]
    .map((char) => char.codePointAt(0)!)
    .toSorted((a, b) => a - b)
  const hex = (point: number) => point.toString(16).toUpperCase()
  const parts: string[] = []
  for (let start = 0; start < points.length;) {
    let end = start
    while (points[end + 1] === points[end]! + 1) end++
    parts.push(
      start === end
        ? `U+${hex(points[start]!)}`
        : `U+${hex(points[start]!)}-${hex(points[end]!)}`,
    )
    start = end + 1
  }
  return parts.join(',')
}

/** English copy shares the zh-CN interface subsets for any Han it shows. */
export const uiFontLocale = (locale: Locale): Locale =>
  locale === 'en-US' ? 'zh-CN' : locale

/** Locales with interface subsets of their own, named `UI <locale> Sans`. */
export const UI_FONT_LOCALES = LOCALES.filter(
  (locale) => uiFontLocale(locale) === locale,
)

/** `name.ext` -> `name.<hash>.ext`, so the host can cache it immutably. */
export function hashedName(file: string, content: string | Uint8Array): string {
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 8)
  return file.replace(/(\.\w+)$/, `.${hash}$1`)
}
