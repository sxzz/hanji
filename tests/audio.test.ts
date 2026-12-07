import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cantoneseReadings } from '../scripts/build-audio.ts'
import { DATA_DIR, YUE_AUDIO_DIR } from '../scripts/sources.ts'
import type { CharsData } from '#shared/types.ts'

const data: CharsData = JSON.parse(
  readFileSync(join(DATA_DIR, 'chars.json'), 'utf8'),
)

describe('Cantonese reading clips', () => {
  it('cover exactly the Jyutping readings the dataset shows', () => {
    const readings = cantoneseReadings(data)
    expect(readings.length).toBeGreaterThan(1000)
    const clips = readdirSync(YUE_AUDIO_DIR)
      .map((file) => file.replace(/\.mp3$/, ''))
      .toSorted()
    expect(clips).toEqual(readings)
  })

  it.each(['hang4', 'jat1', 'ngo5'])('%s is a non-empty MP3 file', (name) => {
    const bytes = readFileSync(join(YUE_AUDIO_DIR, `${name}.mp3`))
    expect(bytes.length).toBeGreaterThan(1000)
    // Plain MPEG audio frames, with no ID3 tag carried over from upstream
    expect(bytes[0]).toBe(0xff)
    expect(bytes[1]! & 0xe0).toBe(0xe0)
  })
})
