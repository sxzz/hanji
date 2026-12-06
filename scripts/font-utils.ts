import { LOCALE_META, LOCALES } from '../app/locales/index.ts'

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

/** The first locale of each distinct UI font family. */
export const UI_FONT_LOCALES = LOCALES.filter(
  (locale, index) =>
    LOCALES.findIndex(
      (other) => LOCALE_META[other].uiFamily === LOCALE_META[locale].uiFamily,
    ) === index,
)
