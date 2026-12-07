// The full @font-face sheets load without blocking first paint: prerendered
// pages link them as style preloads whose onload handler turns them into
// stylesheets. Unhead adopts server-rendered links by rel and href, so the
// client must declare the state that handler leaves behind. Declaring the
// preload again misses the swapped link and appends a second copy.
export const FONT_STYLESHEETS = [
  '/fonts/fonts-ui.css',
  '/fonts/fonts-sans.css',
] as const

const PRELOAD_SWAP = "this.onload=null;this.rel='stylesheet'"

export type FontStylesheetLink =
  | { rel: 'preload'; as: 'style'; href: string; onload: string }
  | { rel: 'stylesheet'; href: string }

export function fontStylesheetLinks(server: boolean): FontStylesheetLink[] {
  return FONT_STYLESHEETS.map((href) =>
    server
      ? { rel: 'preload', as: 'style', href, onload: PRELOAD_SWAP }
      : { rel: 'stylesheet', href },
  )
}

/**
 * Finishes the swap for sheets still downloading when the app boots, so every
 * prerendered font link already matches the client declaration when unhead
 * adopts the head. The sheet reuses the in-flight preload request.
 */
export function settleFontPreloads(root: ParentNode): void {
  const hrefs: readonly string[] = FONT_STYLESHEETS
  for (const link of root.querySelectorAll<HTMLLinkElement>(
    'link[rel="preload"][as="style"]',
  )) {
    const href = link.getAttribute('href')
    if (href && hrefs.includes(href)) link.rel = 'stylesheet'
  }
}
