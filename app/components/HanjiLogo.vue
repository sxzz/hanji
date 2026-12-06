<script setup lang="ts">
import { computed } from 'vue'
import HanjiMark from '~/components/HanjiMark.vue'
import { useT } from '~/composables/i18n.ts'

const { t } = useT()
const hasDistinctEnglishName = computed(
  () => t('meta.title') !== t('meta.name'),
)
</script>

<template>
  <span class="inline-flex items-center gap-2.5">
    <HanjiMark class="size-8 md:size-9" />
    <span class="sr-only xs:hidden">
      {{ t('meta.title')
      }}<template v-if="hasDistinctEnglishName">
        · {{ t('meta.name') }}</template
      >
    </span>
    <span class="hidden flex-col justify-center leading-none xs:flex">
      <span
        class="whitespace-nowrap text-[0.9375rem] font-medium tracking-wide"
      >
        {{ t('meta.title') }}
      </span>
      <span
        v-if="hasDistinctEnglishName"
        class="mt-1 whitespace-nowrap text-[0.6875rem] text-mute tracking-[0.16em]"
      >
        {{ t('meta.name') }}
      </span>
    </span>
  </span>
</template>
