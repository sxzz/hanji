import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DATA_DIR } from '../scripts/sources.ts'
import { OVERPRINT_PLATE_SRGB, overprintDense } from '#shared/overprint.ts'
import type { CharRow, CharsData, Column } from '#shared/types.ts'

/** OKLCH to 8-bit sRGB, per Björn Ottosson's reference matrices. */
function oklchToSrgb(l: number, c: number, h: number): number[] {
  const a = c * Math.cos((h * Math.PI) / 180)
  const b = c * Math.sin((h * Math.PI) / 180)
  const lms = [
    l + 0.396_337_777_4 * a + 0.215_803_757_3 * b,
    l - 0.105_561_345_8 * a - 0.063_854_172_8 * b,
    l - 0.089_484_177_5 * a - 1.291_485_548 * b,
  ].map((value) => value ** 3)
  const [x, y, z] = lms as [number, number, number]
  const linear = [
    4.076_741_662_1 * x - 3.307_711_591_3 * y + 0.230_969_929_2 * z,
    -1.268_438_004_6 * x + 2.609_757_401_1 * y - 0.341_319_396_5 * z,
    -0.004_196_086_3 * x - 0.703_418_614_7 * y + 1.707_614_701 * z,
  ]
  return linear.map((value) => {
    const encoded =
      value <= 0.003_130_8 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055
    return Math.round(Math.min(1, Math.max(0, encoded)) * 255)
  })
}

const hexToRgb = (hex: string) =>
  [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))

describe('overprint plates', () => {
  // The light-paper inks, i.e. the first :root block of vars.css
  const css = readFileSync(
    join(import.meta.dirname, '../app/styles/vars.css'),
    'utf8',
  )
  const root = css.slice(0, css.indexOf('}'))
  const inks = [
    ...root.matchAll(/--c-o\d: oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/g),
  ]

  it('keeps the sRGB fallbacks in step with the CSS inks', () => {
    expect(inks).toHaveLength(OVERPRINT_PLATE_SRGB.length)
    for (const [index, [, l, c, h]] of inks.entries()) {
      const expected = oklchToSrgb(Number(l), Number(c), Number(h))
      const actual = hexToRgb(OVERPRINT_PLATE_SRGB[index]!)
      for (const [channel, value] of actual.entries())
        expect(Math.abs(value - expected[channel]!)).toBeLessThanOrEqual(1)
    }
  })

  const data: CharsData = JSON.parse(
    readFileSync(join(DATA_DIR, 'chars.json'), 'utf8'),
  )
  const rows = new Map(data.rows.map((row) => [row.key, row]))
  const columns: Column[] = ['cn', 'jp', 'hk', 'tw']

  it.each([
    ['龜', true],
    ['鬱', true],
    ['有', false],
    ['國', false],
  ])('treats %s as dense: %s', (key, dense) => {
    const row = rows.get(key) as CharRow
    expect(overprintDense(row, columns)).toBe(dense)
  })
})
