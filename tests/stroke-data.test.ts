import { afterEach, describe, expect, it, vi } from 'vitest'
import { mergeStrokeOrderChoices } from '../app/utils/animcjk.ts'
import { loadStrokeGroup, strokeDuration } from '../app/utils/stroke-data.ts'

describe('stroke data', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('fetches a Vite-built shard once for every form in a group', async () => {
    const body = {
      groups: {
        時: {
          variants: [
            {
              medians: [[0, 512, 1024, 512]],
              outlines: ['M0 500L1024 500'],
            },
            {
              medians: [[0, 500, 1024, 500]],
              outlines: ['M0 488L1024 488'],
            },
          ],
        },
      },
    }
    const fetcher = vi.fn(() => Promise.resolve(Response.json(body)))
    vi.stubGlobal('fetch', fetcher)

    const [first, second] = await Promise.all([
      loadStrokeGroup('時'),
      loadStrokeGroup('時'),
    ])

    expect(first).toEqual(body.groups.時)
    expect(second).toBe(first)
    expect(fetcher).toHaveBeenCalledOnce()
    // 時 is U+6642, in shard 0x02; Vite fingerprints the asset URL.
    const [url] = fetcher.mock.calls[0] as unknown as [string]
    expect(url).toContain('02')
    expect(url).not.toBe('/strokes/02.json')
  })

  it('refetches a shard after a failed request', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({ groups: { 説: { variants: [] } } }),
      )
    vi.stubGlobal('fetch', fetcher)

    await expect(loadStrokeGroup('説')).rejects.toThrow('503')
    await expect(loadStrokeGroup('説')).resolves.toEqual({ variants: [] })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('merges visible regions that share one geometry variant', () => {
    expect(
      mergeStrokeOrderChoices('時', [
        {
          column: 'cn',
          char: '时',
          data: { char: '时', region: 'cn', variant: 0 },
        },
        {
          column: 'jp',
          char: '時',
          data: { char: '時', region: 'jp', variant: 1 },
        },
        {
          column: 'hk',
          char: '時',
          data: { char: '時', region: 'tw', variant: 1 },
        },
        {
          column: 'tw',
          char: '時',
          data: { char: '時', region: 'tw', variant: 1 },
        },
      ]),
    ).toEqual([
      {
        column: 'cn',
        columns: ['cn'],
        char: '时',
        groupKey: '時',
        variant: 0,
      },
      {
        column: 'jp',
        columns: ['jp', 'hk', 'tw'],
        char: '時',
        groupKey: '時',
        variant: 1,
      },
    ])
  })

  it.each([
    [1, 360],
    [60 * (1024 / 109), 540],
    [10_000, 780],
  ])('times a %d-unit stroke at %d ms', (length, duration) => {
    expect(strokeDuration(length)).toBe(duration)
  })
})
