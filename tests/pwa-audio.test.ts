import { describe, expect, it } from 'vitest'
import { pwa } from '../config/pwa.ts'

const route = pwa.generateSW.runtimeCaching.find(
  (entry) => entry.options.cacheName === 'hanji-audio',
)!
const plugin = route.options.plugins![0]!
const URL = 'https://hanji.invalid/audio/yue/jat1.mp3'
const CLIP = new Uint8Array(Array.from({ length: 1000 }, (_, i) => i % 256))

const respond = (range: string | undefined, response: Response) =>
  plugin.handlerWillRespond!({
    request: new Request(URL, range ? { headers: { range } } : {}),
    response,
  } as never)

describe('Cantonese clip runtime caching', () => {
  it('stays out of the precache and keeps only full responses', () => {
    expect(pwa.generateSW.globPatterns.join(' ')).not.toContain('audio')
    expect(route.options).toMatchObject({
      rangeRequests: true,
      cacheableResponse: { statuses: [200] },
      expiration: { maxAgeSeconds: 86400 },
    })
  })

  it('fetches the whole clip whatever range the media element asks for', async () => {
    const request = await plugin.requestWillFetch!({
      request: new Request(URL, { headers: { range: 'bytes=0-1' } }),
    } as never)
    expect(request.url).toBe(URL)
    expect(request.headers.has('range')).toBe(false)
  })

  it.each([
    ['bytes=0-1', 0, 1],
    ['bytes=0-', 0, 999],
    ['bytes=100-199', 100, 199],
    ['bytes=900-5000', 900, 999],
  ])('answers an uncached %s request with a 206', async (range, start, end) => {
    const full = new Response(CLIP, {
      headers: { 'content-type': 'audio/mpeg' },
    })
    const partial = await respond(range, full)
    expect(partial.status).toBe(206)
    expect(partial.headers.get('content-range')).toBe(
      `bytes ${start}-${end}/1000`,
    )
    expect(partial.headers.get('content-length')).toBe(String(end - start + 1))
    expect(partial.headers.get('content-type')).toBe('audio/mpeg')
    expect(new Uint8Array(await partial.arrayBuffer())).toEqual(
      CLIP.slice(start, end + 1),
    )
  })

  it('passes through unranged requests and responses already sliced', async () => {
    const full = new Response(CLIP)
    expect(await respond(undefined, full)).toBe(full)
    const sliced = new Response(CLIP.slice(0, 2), { status: 206 })
    expect(await respond('bytes=0-1', sliced)).toBe(sliced)
  })
})
