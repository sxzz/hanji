import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'
import { HERO_KEY } from '#shared/brand.ts'
import { createOgRenderer } from './og-renderer.ts'
import { DATA_DIR, ROOT } from './sources.ts'
import { runPool } from './worker-pool.ts'
import type { CharsData } from '#shared/types.ts'
import type { OgJob } from './og-worker.ts'

const { values } = parseArgs({
  options: {
    keys: { type: 'string' },
    limit: { type: 'string' },
    output: { type: 'string' },
  },
})
const limit = values.limit === undefined ? undefined : Number(values.limit)
if (limit !== undefined && (!Number.isInteger(limit) || !(limit >= 0)))
  throw new Error('--limit must be a non-negative integer')
const outputDir = resolve(values.output ?? join(ROOT, '.output/public/og'))

const data: CharsData = JSON.parse(
  await readFile(join(DATA_DIR, 'chars.json'), 'utf8'),
)
const keys = values.keys?.split(',').filter(Boolean)
const wanted = keys?.length ? new Set(keys) : undefined
const selected = data.rows
  .filter((row) => !wanted || wanted.has(row.key))
  .slice(0, limit)
const missing = [...(wanted ?? [])].filter((key) =>
  selected.every((row) => row.key !== key),
)
if (missing.length) throw new Error(`Unknown OG character keys: ${missing}`)
const hero = data.rows.find((row) => row.key === HERO_KEY)
if (!hero) throw new Error(`The OG hero row ${HERO_KEY} is missing`)

await mkdir(join(outputDir, 'char'), { recursive: true })
const renderer = await createOgRenderer()
let bytes = 0
for (const [name, svg] of [
  ['home', await renderer.renderHomeSvg(hero)],
  ['about', await renderer.renderAboutSvg()],
] as const) {
  const png = await renderer.renderPng(svg)
  await writeFile(join(outputDir, `${name}.png`), png)
  bytes += png.byteLength
}

let done = 0
await runPool<OgJob, number>(
  new URL('og-worker.ts', import.meta.url),
  selected.map((row) => ({
    row,
    path: join(outputDir, 'char', `${row.key}.png`),
  })),
  (size) => {
    bytes += size
    if (++done % 250 === 0 || done === selected.length)
      process.stderr.write(
        `OG images ${done}/${selected.length}\r${done === selected.length ? '\n' : ''}`,
      )
  },
)
process.stderr.write(
  `${selected.length + 2} OG images, ${(bytes / 1024 / 1024).toFixed(2)} MB\n`,
)
