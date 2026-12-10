import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'hanji',
    compatibilityDate: '2026-08-22',
    workersDev: false,
    previewUrls: true,
    observability: {
      enabled: false,
    },
    assets: {
      notFoundHandling: '404-page',
      htmlHandling: 'auto-trailing-slash',
    },
  },
})
