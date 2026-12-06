<script setup lang="ts">
import { computed } from 'vue'
import CharTable from '~/components/CharTable.vue'
import FilterBar from '~/components/FilterBar.vue'
import HeroOverprint from '~/components/HeroOverprint.vue'
import { provideChars } from '~/composables/chars.ts'
import { useT } from '~/composables/i18n.ts'
import { usePageSeo } from '~/composables/seo.ts'
import { HOME_OG_PATH } from '#shared/brand.ts'

const { t } = useT()
provideChars()

const brandName = computed(() =>
  t('meta.title') === t('meta.name')
    ? t('meta.title')
    : `${t('meta.title')} ${t('meta.name')}`,
)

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
    <HeroOverprint />
    <FilterBar />
    <CharTable />
  </div>
</template>
