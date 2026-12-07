<script setup lang="ts">
import { computed } from 'vue'
import AppHeader from '~/components/AppHeader.vue'
import DataSources from '~/components/DataSources.vue'
import { useDocumentHead } from '~/composables/document.ts'
import { useBrandName, useT } from '~/composables/i18n.ts'
import { useHead, useRoute } from '#app'
import { NuxtLink, NuxtPage } from '#components'

const { t } = useT()
const brandName = useBrandName()
const route = useRoute()

const isHome = computed(() => route.name === 'index')
const showFooter = computed(() => route.name !== 'about')
const homeFontPreloads = [
  '/fonts/ui-latin-sans.woff2',
  '/fonts/ui-sans-zh-CN-0.woff2',
  '/fonts/ui-sans-zh-CN-1.woff2',
  '/fonts/hanji-sans-cn-0.woff2',
  '/fonts/hanji-sans-hk-0.woff2',
  '/fonts/hanji-sans-tw-0.woff2',
  '/fonts/hanji-sans-jp-0.woff2',
] as const

useDocumentHead({ fontPreloads: () => (isHome.value ? homeFontPreloads : []) })
useHead({
  titleTemplate: (title) => {
    if (title) return `${title} \u00B7 ${t('meta.title')}`
    return `${brandName.value} \u00B7 ${t('meta.slogan')}`
  },
})
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <AppHeader />

    <div class="mx-auto max-w-6xl w-full flex flex-1 flex-col px-4 sm:px-6">
      <main class="flex-1">
        <NuxtPage />
      </main>

      <footer
        v-if="showFooter"
        class="mt-16 border-t border-rule"
        :class="isHome ? 'py-8' : 'py-6'"
      >
        <template v-if="isHome">
          <h2 class="mb-3 eyebrow">{{ t('footer.sources') }}</h2>
          <DataSources />
        </template>
        <p class="text-xs text-mute" :class="{ 'mt-4': isHome }">
          <NuxtLink to="/about" class="focus-ring rule-link">
            {{ t('footer.detail') }}
          </NuxtLink>
        </p>
      </footer>
    </div>
  </div>
</template>
