/** Hashed font URLs keyed by unhashed file name, from `pnpm build:fonts`. */
export type FontUrls = Readonly<Record<string, string>>

export function fontUrl(urls: FontUrls, file: string): string {
  const url = urls[file]
  if (!url) throw new Error(`No generated font ${file}; run pnpm build:fonts`)
  return url
}

// Unhead adopts prerendered links by rel and href, so the client declares the
// stylesheets that the preloads' onload swap leaves behind; redeclaring the
// preloads would append a second copy of each.
const FONT_STYLESHEETS = ['fonts-ui.css', 'fonts-sans.css']

type FontHeadLink =
  | { rel: 'stylesheet'; href: string }
  | { rel: 'preload'; as: 'style'; href: string; onload: string }
  | {
      rel: 'preload'
      as: 'font'
      type: 'font/woff2'
      crossorigin: 'anonymous'
      fetchpriority: 'high'
      href: string
    }

export function fontNoscript(urls: FontUrls): string {
  return FONT_STYLESHEETS.map(
    (file) => `<link rel="stylesheet" href="${fontUrl(urls, file)}">`,
  ).join('')
}

// Only the small critical sheet blocks first paint.
export function fontHeadLinks(
  urls: FontUrls,
  server: boolean,
  fontPreloads: readonly string[] = [],
): FontHeadLink[] {
  return [
    { rel: 'stylesheet', href: fontUrl(urls, 'fonts-critical.css') },
    ...fontPreloads.map((file): FontHeadLink => ({
      rel: 'preload',
      as: 'font',
      type: 'font/woff2',
      crossorigin: 'anonymous',
      fetchpriority: 'high',
      href: fontUrl(urls, file),
    })),
    ...FONT_STYLESHEETS.map((file): FontHeadLink => {
      const href = fontUrl(urls, file)
      return server
        ? {
            rel: 'preload',
            as: 'style',
            href,
            onload: "this.onload=null;this.rel='stylesheet'",
          }
        : { rel: 'stylesheet', href }
    }),
  ]
}

// Sheets still downloading when the app boots would not match the client
// declaration yet; swapping them now reuses the in-flight request.
export function settleFontPreloads(root: ParentNode, urls: FontUrls): void {
  const hrefs = new Set(FONT_STYLESHEETS.map((file) => fontUrl(urls, file)))
  for (const link of root.querySelectorAll<HTMLLinkElement>(
    'link[rel="preload"][as="style"]',
  )) {
    const href = link.getAttribute('href')
    if (href && hrefs.has(href)) link.rel = 'stylesheet'
  }
}
