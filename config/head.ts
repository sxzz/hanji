import { messages } from '../app/locales/all.ts'
import { DEFAULT_LOCALE } from '../app/locales/index.ts'
import { HEAD_SCRIPT } from '../app/utils/head-script.ts'
import {
  BRAND_DESCRIPTION,
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
} from '#shared/brand.ts'
import type { NuxtConfig } from 'nuxt/schema'

const TITLE = messages[DEFAULT_LOCALE].meta.title

// app.vue refines these per locale, but 200.html and 404.html only get this.
export const head = {
  htmlAttrs: { lang: DEFAULT_LOCALE, 'data-style': 'sans' },
  script: [{ innerHTML: HEAD_SCRIPT, tagPosition: 'head' }],
  link: [
    { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
    {
      rel: 'icon',
      type: 'image/png',
      sizes: '32x32',
      href: '/favicon-32x32.png',
    },
    {
      rel: 'apple-touch-icon',
      sizes: '180x180',
      href: '/pwa/apple-touch-icon-180.png',
    },
    { rel: 'manifest', href: '/manifest.webmanifest' },
  ],
  meta: [
    {
      name: 'viewport',
      content: 'width=device-width, initial-scale=1, viewport-fit=cover',
    },
    {
      name: 'theme-color',
      media: '(prefers-color-scheme: light)',
      content: THEME_COLOR_LIGHT,
    },
    {
      name: 'theme-color',
      media: '(prefers-color-scheme: dark)',
      content: THEME_COLOR_DARK,
    },
    { name: 'mobile-web-app-capable', content: 'yes' },
    { name: 'apple-mobile-web-app-capable', content: 'yes' },
    { name: 'application-name', content: TITLE },
    { name: 'apple-mobile-web-app-title', content: TITLE },
    { name: 'description', content: BRAND_DESCRIPTION },
  ],
} satisfies NonNullable<NonNullable<NuxtConfig['app']>['head']>
