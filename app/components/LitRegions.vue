<script setup vapor lang="ts">
import { computed } from 'vue'
import RegionLabel from '~/components/RegionLabel.vue'
import { useT } from '~/composables/i18n.ts'
import { usePrefs } from '~/composables/prefs.ts'
import type { Column } from '#shared/types.ts'

/** Names the columns writing the form a walking stack has lit. */
const props = defineProps<{
  columns: readonly Column[]
  /** The lit layer's color, so name and shape read as one. */
  color: string
}>()

const { t } = useT()
const { flags: flagsOn } = usePrefs()

const marks = computed(() =>
  props.columns.map((column) => ({
    column,
    region: column === 'old' ? undefined : column,
    old: column === 'old' ? t('region.old.short') : undefined,
  })),
)
</script>

<template>
  <span class="lit-regions eyebrow" :style="{ color }">
    <span v-for="mark in marks" :key="mark.column" class="lit-region">
      <RegionLabel v-if="mark.region" :flag="flagsOn" :region="mark.region" />
      <template v-if="mark.old">{{ mark.old }}</template>
    </span>
  </span>
</template>

<style scoped>
.lit-regions {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4em;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.lit-region {
  display: inline-flex;
  align-items: center;
  gap: 0.2em;
}
</style>
