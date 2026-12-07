<script setup vapor lang="ts">
import CharTable from '~/components/CharTable.vue'
import FilterBar from '~/components/FilterBar.vue'
import HeroOverprint from '~/components/HeroOverprint.vue'
import { provideChars } from '~/composables/chars.ts'
import { useBrandName, useT } from '~/composables/i18n.ts'
import { usePageSeo } from '~/composables/seo.ts'
import { HOME_OG_PATH } from '#shared/brand.ts'

const { t } = useT()
provideChars()

const brandName = useBrandName()

usePageSeo({
  path: '/',
  pageType: 'CollectionPage',
  socialTitle: () => `${brandName.value} · ${t('meta.slogan')}`,
  description: () => t('meta.description'),
  imagePath: HOME_OG_PATH,
  imageAlt: () => `${t('meta.title')} — ${t('meta.slogan')}`,
})
</script>

<template>
  <div class="flex flex-col gap-8 pb-4 sm:gap-10">
    <h1 class="sr-only">{{ brandName }} · {{ t('meta.slogan') }}</h1>
    <HeroOverprint />
    <FilterBar />
    <CharTable />
  </div>
</template>
