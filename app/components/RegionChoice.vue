<script setup lang="ts" generic="T extends string">
import RegionOption from '~/components/RegionOption.vue'
import type { Region } from '#shared/types.ts'

defineProps<{
  groupLabel: string
  options: readonly {
    value: T
    parts: readonly {
      region?: Region
      suffix?: string
    }[]
    title: string
  }[]
  /** Grow to full touch targets on coarse pointers; dense filter rows opt out */
  roomyTouch?: boolean
}>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <span
    role="group"
    :aria-label="groupLabel"
    class="max-w-full min-h-7 inline-flex shrink-0 items-center gap-0.5 overflow-x-auto rounded-md bg-sunk p-[3px]"
    :class="{ 'region-choice-roomy': roomyTouch }"
  >
    <RegionOption
      v-for="option in options"
      :key="option.value"
      :active="model === option.value"
      :label="option.title"
      :parts="option.parts"
      size="compact"
      @select="model = option.value"
    />
  </span>
</template>

<style scoped>
/* 36px options match the stroke player's buttons; their hit areas fill the
   track's padding and split the gaps, so each target is 44px tall and at
   least 44px wide */
@media (pointer: coarse) {
  .region-choice-roomy {
    min-height: 2.75rem;
    gap: 0.25rem;
    padding: 0.25rem;
  }

  .region-choice-roomy :deep(.region-option) {
    min-width: 2.5rem;
    height: 2.25rem;
    padding-inline: 0.625rem;
    font-size: 0.8125rem;
  }

  .region-choice-roomy :deep(.region-option)::after {
    inset: -0.25rem -0.125rem;
  }
}
</style>
