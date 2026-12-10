import { BUILD_INFO } from './config/build-info.ts'
import {
  assertGeneratedAssets,
  DATA_DIR,
  DATASET_STATS,
  FONT_URLS,
  ROUTES,
} from './config/dataset.ts'
import { head } from './config/head.ts'
import { pwa } from './config/pwa.ts'
import type { NuxtConfig } from 'nuxt/schema'

export default {
  hooks: {
    ready: (nuxt) => {
      if (!nuxt.options._prepare) assertGeneratedAssets()
    },

    // Nuxt prefetches every dynamic import eagerly. The stroke shards are only
    // needed once a stroke panel scrolls into view, so let them load on demand.
    'build:manifest': (manifest) => {
      for (const chunk of Object.values(manifest))
        chunk.dynamicImports = chunk.dynamicImports?.filter(
          (id) => !id.startsWith('assets/strokes/'),
        )
    },
  },

  modules: [
    'goat-counter/nuxt',
    '@nuxtjs/sitemap',
    '@nuxtjs/robots',
    '@unocss/nuxt',
    '@vite-pwa/nuxt',
    'nuxt-explicit-imports',
  ],

  explicitImports: {
    mode: 'strict',
  },

  build: {
    // An external @vueuse/router would import its own vue-router during SSR
    // and inject a router that does not exist. Bundle it with the app.
    transpile: ['@vueuse/router'],
  },

  goatCounter: {
    endpoint: 'https://stats.hanji.sxzz.moe/count',
    autoPageviews: false,
    params: { query: '' },
  },

  site: {
    url: 'https://hanji.sxzz.moe',
  },

  appConfig: {
    buildInfo: BUILD_INFO,
    datasetStats: DATASET_STATS,
    fontUrls: FONT_URLS,
  },

  pwa,

  sitemap: {
    excludeAppSources: true,
    urls: ROUTES,
    discoverImages: false,
    discoverVideos: false,
    xsl: false,
    zeroRuntime: true,
  },

  typescript: {
    nodeTsConfig: {
      compilerOptions: {
        checkJs: true,
        types: ['node'],
      },
      include: ['../config/*.ts', '../scripts/*.ts', '../*.config.*'],
    },
  },

  experimental: {
    // One payload file per character would spend the host's file quota.
    payloadExtraction: false,
    viewTransition: true,
  },

  nitro: {
    // nuxt preview reloads this config as a node-server build and would run
    // the missing .output/server/index.mjs; generate's static preset instead
    // records `npx serve`, which npm refuses under our pnpm devEngines. With no
    // command, nuxt preview serves .output/public itself.
    commands: { preview: '' },
    // The app bundles the dataset through Vite; external users and the
    // production client fetch this stable copy instead.
    publicAssets: [{ dir: DATA_DIR, baseURL: '/data' }],
    prerender: {
      crawlLinks: false,
      // Cloudflare serves /char/學 from char/學.html; a directory index would
      // redirect to /char/學/ first.
      autoSubfolderIndex: false,
      routes: ROUTES.map(encodeURI),
    },
  },

  css: [
    '@unocss/reset/tailwind.css',
    '~/styles/vars.css',
    '~/styles/global.css',
    '~/styles/overprint.css',
  ],

  app: {
    // The route middleware opts in only for home <-> character navigation.
    viewTransition: false,
    head,
  },

  devtools: { enabled: false },
  future: { compatibilityVersion: 5 },
  compatibilityDate: 'latest',
} satisfies NuxtConfig
