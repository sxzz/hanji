import type { Column } from '#shared/types.ts'

// The first group is the baseline and stays in ink; later groups take accents
export const groupColor = (group: number) =>
  group === 0 ? 'var(--c-ink)' : `var(--c-g${group})`

/** BCP-47 tag per column, independent of the interface language. */
export const COLUMN_LANG: Record<Column, string> = {
  cn: 'zh-CN',
  hk: 'zh-HK',
  tw: 'zh-TW',
  jp: 'ja',
  kr: 'ko',
  old: 'ja',
}
