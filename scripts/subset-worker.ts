import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import subsetFont from 'subset-font'
import { hashedName } from './font-utils.ts'
import { renameSfnt, type SfntNames } from './sfnt.ts'
import { FONT_DIR, RAW_DIR } from './sources.ts'
import { serveJobs } from './worker-pool.ts'
import type { Buffer } from 'node:buffer'

// subset-font serializes all calls over one wasm heap, so parallel woff2
// encoding needs separate threads.

export interface SubsetJob {
  /** Source under data/raw, already verified by the parent. */
  font: string
  text: string
  /** Unhashed file name; the written file carries a content hash. */
  file: string
  /** Replacement names for a modified OFL font. */
  names?: SfntNames
}

export interface SubsetResult {
  file: string
  bytes: number
}

// Jobs arrive in order, so consecutive ones usually share a source
let loadedKey: string | undefined
let loadedFont: Buffer | undefined

serveJobs(async (job: SubsetJob): Promise<SubsetResult> => {
  const key = `${job.font}\0${JSON.stringify(job.names)}`
  if (loadedKey !== key) {
    const source = await readFile(join(RAW_DIR, job.font))
    loadedFont = job.names ? renameSfnt(source, job.names) : source
    loadedKey = key
  }
  const subset = await subsetFont(loadedFont!, job.text, {
    targetFormat: 'woff2',
    // Isolated characters need no OpenType layout; skipping it halves the size
    noLayoutClosure: true,
  })
  const file = hashedName(job.file, subset)
  await writeFile(join(FONT_DIR, file), subset)
  return { file, bytes: subset.length }
})
