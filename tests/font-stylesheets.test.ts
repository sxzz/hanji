import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import {
  fontHeadLinks,
  settleFontPreloads,
} from '../app/utils/font-stylesheets.ts'

interface FakeLink {
  rel: string
  as: string
  href: string
  onload: unknown
  getAttribute: (name: string) => string | null
}

function fakeLink(rel: string, as: string, href: string): FakeLink {
  return {
    rel,
    as,
    href,
    onload: null,
    getAttribute(name) {
      return name === 'href' ? this.href : name === 'as' ? this.as : null
    },
  }
}

// Mirrors how unhead adopts a server-rendered link on the client.
const identity = (link: { rel: string; href: string }) =>
  `${link.rel} ${link.href}`

describe('fontHeadLinks', () => {
  it('declares on the client what the prerendered links turn into', () => {
    const preloads = ['/fonts/ui-latin-sans.woff2']
    const prerendered = fontHeadLinks(true, preloads).map((props) => {
      const link = fakeLink(
        props.rel,
        'as' in props ? props.as : '',
        props.href,
      )
      if ('onload' in props)
        runInNewContext(`(function(){${props.onload}}).call(link)`, { link })
      return link
    })

    expect(prerendered.map(identity)).toEqual([
      'stylesheet /fonts/fonts-critical.css',
      'preload /fonts/ui-latin-sans.woff2',
      'stylesheet /fonts/fonts-ui.css',
      'stylesheet /fonts/fonts-sans.css',
    ])
    expect(fontHeadLinks(false, preloads).map(identity)).toEqual(
      prerendered.map(identity),
    )
  })
})

describe('settleFontPreloads', () => {
  it('swaps only font preloads that have not loaded yet', () => {
    const pendingUi = fakeLink('preload', 'style', '/fonts/fonts-ui.css')
    const loadedSans = fakeLink('stylesheet', 'style', '/fonts/fonts-sans.css')
    const otherStyle = fakeLink('preload', 'style', '/other.css')
    const links = [pendingUi, loadedSans, otherStyle]

    settleFontPreloads({
      querySelectorAll: () =>
        links.filter((link) => link.rel === 'preload' && link.as === 'style'),
    } as unknown as ParentNode)

    expect(links.map(identity)).toEqual([
      'stylesheet /fonts/fonts-ui.css',
      'stylesheet /fonts/fonts-sans.css',
      'preload /other.css',
    ])
  })
})
