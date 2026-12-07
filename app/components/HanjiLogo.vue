<script setup vapor lang="ts">
import HanjiMark from '~/components/HanjiMark.vue'
import { useBrandName, useT } from '~/composables/i18n.ts'

const { t } = useT()
const brandName = useBrandName()
</script>

<template>
  <span class="inline-flex items-center gap-2.5">
    <HanjiMark class="size-8 md:size-9" />
    <span class="sr-only xs:hidden">{{ brandName }}</span>
    <span class="hidden flex-col justify-center leading-none xs:flex">
      <span
        class="whitespace-nowrap text-[0.9375rem] font-medium tracking-wide"
      >
        {{ t('meta.title') }}
      </span>
      <span
        v-if="t('meta.name') !== t('meta.title')"
        class="mt-1 whitespace-nowrap text-[0.6875rem] text-mute tracking-[0.16em]"
      >
        {{ t('meta.name') }}
      </span>
    </span>
  </span>
</template>
