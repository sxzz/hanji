import { writeFile } from 'node:fs/promises'
import { createOgRenderer } from './og-renderer.ts'
import { serveJobs } from './worker-pool.ts'
import type { CharRow } from '#shared/types.ts'

export interface OgJob {
  row: CharRow
  path: string
}

const renderer = await createOgRenderer()
serveJobs(async ({ row, path }: OgJob) => {
  const png = await renderer.renderPng(await renderer.renderCharacterSvg(row))
  await writeFile(path, png)
  return png.byteLength
})
