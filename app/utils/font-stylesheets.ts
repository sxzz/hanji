// Unhead adopts prerendered links by rel and href, so the client declares the
// stylesheets that the preloads' onload swap leaves behind; redeclaring the
// preloads would append a second copy of each.
const FONT_STYLESHEETS: readonly string[] = [
  '/fonts/fonts-ui.css',
  '/fonts/fonts-sans.css',
]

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

export const FONT_NOSCRIPT = FONT_STYLESHEETS.map(
  (href) => `<link rel="stylesheet" href="${href}">`,
).join('')

// Only the small critical sheet blocks first paint.
export function fontHeadLinks(
  server: boolean,
  fontPreloads: readonly string[] = [],
): FontHeadLink[] {
  return [
    { rel: 'stylesheet', href: '/fonts/fonts-critical.css' },
    ...fontPreloads.map((href): FontHeadLink => ({
      rel: 'preload',
      as: 'font',
      type: 'font/woff2',
      crossorigin: 'anonymous',
      fetchpriority: 'high',
      href,
    })),
    ...FONT_STYLESHEETS.map((href): FontHeadLink =>
      server
        ? {
            rel: 'preload',
            as: 'style',
            href,
            onload: "this.onload=null;this.rel='stylesheet'",
          }
        : { rel: 'stylesheet', href },
    ),
  ]
}

// Sheets still downloading when the app boots would not match the client
// declaration yet; swapping them now reuses the in-flight request.
export function settleFontPreloads(root: ParentNode): void {
  for (const link of root.querySelectorAll<HTMLLinkElement>(
    'link[rel="preload"][as="style"]',
  )) {
    const href = link.getAttribute('href')
    if (href && FONT_STYLESHEETS.includes(href)) link.rel = 'stylesheet'
  }
}
