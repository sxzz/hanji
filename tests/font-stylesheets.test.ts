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

const urls = {
  'fonts-critical.css': '/fonts/fonts-critical.1111aaaa.css',
  'fonts-ui.css': '/fonts/fonts-ui.2222bbbb.css',
  'fonts-sans.css': '/fonts/fonts-sans.3333cccc.css',
  'ui-latin-sans.woff2': '/fonts/ui-latin-sans.4444dddd.woff2',
}

// Mirrors how unhead adopts a server-rendered link on the client.
const identity = (link: { rel: string; href: string }) =>
  `${link.rel} ${link.href}`

describe('fontHeadLinks', () => {
  it('declares on the client what the prerendered links turn into', () => {
    const preloads = ['ui-latin-sans.woff2']
    const prerendered = fontHeadLinks(urls, true, preloads).map((props) => {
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
      'stylesheet /fonts/fonts-critical.1111aaaa.css',
      'preload /fonts/ui-latin-sans.4444dddd.woff2',
      'stylesheet /fonts/fonts-ui.2222bbbb.css',
      'stylesheet /fonts/fonts-sans.3333cccc.css',
    ])
    expect(fontHeadLinks(urls, false, preloads).map(identity)).toEqual(
      prerendered.map(identity),
    )
  })

  it('refuses a font the build did not generate', () => {
    expect(() => fontHeadLinks(urls, true, ['ui-latin-serif.woff2'])).toThrow(
      'ui-latin-serif.woff2',
    )
  })
})

describe('settleFontPreloads', () => {
  it('swaps only font preloads that have not loaded yet', () => {
    const pendingUi = fakeLink('preload', 'style', urls['fonts-ui.css'])
    const loadedSans = fakeLink('stylesheet', 'style', urls['fonts-sans.css'])
    const otherStyle = fakeLink('preload', 'style', '/other.css')
    const links = [pendingUi, loadedSans, otherStyle]

    settleFontPreloads(
      {
        querySelectorAll: () =>
          links.filter((link) => link.rel === 'preload' && link.as === 'style'),
      } as unknown as ParentNode,
      urls,
    )

    expect(links.map(identity)).toEqual([
      'stylesheet /fonts/fonts-ui.2222bbbb.css',
      'stylesheet /fonts/fonts-sans.3333cccc.css',
      'preload /other.css',
    ])
  })
})
