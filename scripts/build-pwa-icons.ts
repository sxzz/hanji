import { Buffer } from 'node:buffer'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'

const ROOT = resolve(import.meta.dirname, '..')
const SOURCE = resolve(ROOT, 'public/logo-seal.svg')
const OUTPUT_DIR = resolve(ROOT, 'public/pwa')
const PROOF_RED = '#d1503f'

const ICONS = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  {
    background: PROOF_RED,
    file: 'maskable-icon-512.png',
    size: 512,
  },
  {
    background: PROOF_RED,
    file: 'apple-touch-icon-180.png',
    size: 180,
  },
]

const source = await readFile(SOURCE)
if (!source.includes(Buffer.from(`fill="${PROOF_RED}"`)))
  throw new Error(`Expected ${SOURCE} to use proof red ${PROOF_RED}`)

await mkdir(OUTPUT_DIR, { recursive: true })
await Promise.all(
  ICONS.map(async ({ background, file, size }) => {
    let pipeline = sharp(source).resize(size, size, { fit: 'contain' })
    if (background) pipeline = pipeline.flatten({ background })
    const image = await pipeline
      .png({ compressionLevel: 9, palette: true })
      .toBuffer()
    await writeFile(resolve(OUTPUT_DIR, file), image)
  }),
)
