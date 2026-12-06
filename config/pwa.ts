import { messages } from '../app/locales/all.ts'
import { DEFAULT_LOCALE, LOCALES, type Messages } from '../app/locales/index.ts'
import { BRAND_DESCRIPTION, THEME_COLOR_LIGHT } from '#shared/brand.ts'
import { CHARS_REVISION } from './dataset.ts'
import type { NuxtConfig } from 'nuxt/schema'

const byLocale = (pick: (meta: Messages['meta']) => string) =>
  Object.fromEntries(
    LOCALES.map((locale) => [locale, pick(messages[locale].meta)]),
  )

const TITLES = byLocale((meta) => meta.title)

export const pwa = {
  registerType: 'autoUpdate',
  minify: false,
  maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
  additionalManifestEntries: [
    { url: '/data/chars.json', revision: CHARS_REVISION },
  ],
  client: {
    installPrompt: true,
    periodicSyncForUpdates: 60 * 60,
  },
  manifest: {
    // Chromium 148+ picks these from the browser's language preferences.
    name_localized: TITLES,
    short_name_localized: TITLES,
    description_localized: byLocale((meta) => meta.description),
    name: TITLES[DEFAULT_LOCALE],
    short_name: TITLES[DEFAULT_LOCALE],
    description: BRAND_DESCRIPTION,
    lang: DEFAULT_LOCALE,
    background_color: THEME_COLOR_LIGHT,
    theme_color: THEME_COLOR_LIGHT,
    icons: [
      {
        src: '/pwa/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa/maskable-icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    screenshots: [
      {
        src: '/pwa/screenshot-wide.png',
        sizes: '1280x720',
        type: 'image/png',
        form_factor: 'wide',
        label: '汉智桌面端字形对照界面',
      },
      {
        src: '/pwa/screenshot-narrow.png',
        sizes: '390x844',
        type: 'image/png',
        form_factor: 'narrow',
        label: '汉智移动端字形对照界面',
      },
    ],
  },
  generateSW: {
    cacheId: 'hanji',
    // Unlike vite-plugin-pwa's workbox option, generateSW does not default it.
    cleanupOutdatedCaches: true,
    globPatterns: [
      '_nuxt/**/*',
      '200.html',
      'favicon.svg',
      'favicon-32x32.png',
      'favicon.ico',
      'logo.svg',
      'logo-seal.svg',
      'pwa/*.png',
      'notices/**/*',
    ],
    // Nuxt rewrites precached HTML filenames to routes; keep 200.html a real
    // file so it can serve character pages never visited before offline.
    // public/ and the generated manifest also contribute duplicate entries.
    manifestTransforms: [
      (entries) => {
        const seen = new Set<string>()
        return {
          manifest: entries.filter((entry) => {
            if (entry.url === '200.html') entry.url = '/200.html'
            if (seen.has(entry.url)) return false
            seen.add(entry.url)
            return true
          }),
        }
      },
    ],
    navigationPreload: true,
    // The module default `/` would register a precached route ahead of the
    // Network First handler below and bypass the network.
    navigateFallback: null,
    runtimeCaching: [
      {
        urlPattern: ({ request }) => request.mode === 'navigate',
        handler: 'NetworkFirst',
        options: {
          cacheName: 'hanji-pages',
          networkTimeoutSeconds: 3,
          cacheableResponse: { statuses: [0, 200] },
          expiration: {
            maxEntries: 64,
            maxAgeSeconds: 30 * 24 * 60 * 60,
            purgeOnQuotaError: true,
          },
          precacheFallback: { fallbackURL: '/200.html' },
        },
      },
    ],
  },
} satisfies NuxtConfig['pwa']
