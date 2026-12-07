import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { CharsData } from '#shared/types.ts'

export const DATA_DIR = path.resolve(import.meta.dirname, '../app/assets/data')
const CHARS_PATH = path.join(DATA_DIR, 'chars.json')
const FONTS_PATH = path.join(DATA_DIR, 'fonts.json')

export function assertGeneratedAssets(): void {
  if ([CHARS_PATH, FONTS_PATH].some((file) => !existsSync(file)))
    throw new Error(
      'Missing generated character data or fonts; run pnpm build:data first.',
    )
}

// `nuxt prepare` runs before the dataset exists and only needs types.
const source = existsSync(CHARS_PATH) ? readFileSync(CHARS_PATH) : undefined
const data = source && (JSON.parse(source.toString()) as CharsData)

export const CHARS_REVISION = source
  ? createHash('sha256').update(source).digest('hex')
  : null

// Only canonical rows get a page. Aliases fall back to 404.html and redirect
// on the client, because a file per alias would eat the host's file quota.
export const ROUTES = [
  '/',
  '/about',
  ...(data?.rows.map((row) => `/char/${row.key}`) ?? []),
]

/** Hashed URLs of the font files pages link directly, by unhashed name. */
export const FONT_URLS: Record<string, string> = existsSync(FONTS_PATH)
  ? JSON.parse(readFileSync(FONTS_PATH, 'utf8'))
  : {}

export const DATASET_STATS = {
  rows: data?.stats.rows,
  identical: data?.stats.identical,
  allDiffer: data?.stats.allDiffer,
}
