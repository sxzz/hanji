import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from '#shared/brand.ts'

export const STYLE_KEY = 'hanji:style'
export const COLOR_KEY = 'hanji:color'

export type ColorMode = 'auto' | 'light' | 'dark'

/**
 * Browser UI tint for one system scheme. An explicit mode overrides the scheme
 * the media query follows. Weight 40 places the tag before the inline head
 * script (50), which retints it for a stored mode before first paint.
 */
export function themeColorMeta(scheme: 'light' | 'dark', mode: ColorMode) {
  return {
    name: 'theme-color',
    media: `(prefers-color-scheme: ${scheme})`,
    content:
      (mode === 'auto' ? scheme : mode) === 'dark'
        ? THEME_COLOR_DARK
        : THEME_COLOR_LIGHT,
    tagPriority: 40,
  }
}
