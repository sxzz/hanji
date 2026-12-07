// Cantonese reading clips: the jyutnet recordings of exactly the Jyutping
// syllables the dataset shows, transcoded from Ogg Opus to MP3 because iOS
// Safari cannot be relied on to play Ogg. Needs ffmpeg on PATH.
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdir, readdir, rm } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { DATA_DIR, raw, YUE_AUDIO_DIR } from './sources.ts'
import type { CharsData } from '#shared/types.ts'

const ARCHIVE = 'audio/jyutnet-cantonese-syllables.zip'
// <root>/sound/kt/<final>/<tone>/<syllable>.opus; kt is the only speaker
const CLIP = /^[^/]+\/sound\/kt\/[^/]+\/\d\/([a-z]+\d)\.opus$/

export function cantoneseReadings(data: CharsData): string[] {
  const readings = new Set(
    data.rows.flatMap((row) => row.readings?.cantonese ?? []),
  )
  return [...readings].toSorted()
}

function transcode(opus: Uint8Array, output: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // 40 kbps mono at 24 kHz is about 7 KB a syllable and keeps speech up to
    // the 12 kHz band edge. No ID3 tag and bitexact keep tool versions out.
    const ffmpeg = spawn(
      'ffmpeg',
      // prettier-ignore
      [
        '-v', 'error', '-y', '-i', 'pipe:0', '-map_metadata', '-1',
        '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '40k',
        '-fflags', '+bitexact', '-flags:a', '+bitexact', '-id3v2_version', '0',
        output,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] },
    )
    let stderr = ''
    ffmpeg.stderr.on('data', (chunk) => (stderr += chunk))
    ffmpeg.on('error', reject)
    ffmpeg.on('close', (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`ffmpeg failed on ${output}: ${stderr}`)),
    )
    ffmpeg.stdin.end(opus)
  })
}

export async function buildAudio(): Promise<void> {
  const data: CharsData = JSON.parse(
    readFileSync(join(DATA_DIR, 'chars.json'), 'utf8'),
  )
  const wanted = new Set(cantoneseReadings(data))
  const clips = new Map<string, Uint8Array>()
  const files = unzipSync(new Uint8Array(await raw(ARCHIVE)), {
    filter: (file) => wanted.has(CLIP.exec(file.name)?.[1] ?? ''),
  })
  for (const [name, bytes] of Object.entries(files))
    clips.set(CLIP.exec(name)![1]!, bytes)

  // Like a missing font glyph, a missing clip fails the build rather than
  // leaving a reading without its button
  const missing = [...wanted].filter((reading) => !clips.has(reading))
  if (missing.length)
    throw new Error(`no jyutnet recording for ${missing.join(' ')}`)

  await rm(YUE_AUDIO_DIR, { recursive: true, force: true })
  await mkdir(YUE_AUDIO_DIR, { recursive: true })
  const queue = [...clips]
  await Promise.all(
    Array.from({ length: availableParallelism() }, async () => {
      for (let item; (item = queue.shift());)
        await transcode(item[1], join(YUE_AUDIO_DIR, `${item[0]}.mp3`))
    }),
  )
  const written = await readdir(YUE_AUDIO_DIR)
  console.error(`${written.length} Cantonese clips in public/audio/yue`)
}

if (import.meta.main) await buildAudio()
