<script setup vapor lang="ts">
import { computed } from 'vue'
import { groupColor } from '~/utils/glyph-group.ts'
import { segmentsOf } from '#shared/row.ts'

const props = defineProps<{
  /** Partition signature, e.g. "0112". */
  signature: string
  count: number
  active: boolean
  label: string
}>()
defineEmits<{ toggle: [] }>()

const segments = computed(() => segmentsOf(props.signature))

// One run means one form everywhere, which color cannot usefully encode. The
// ink baseline turns to paper on the selected ink fill so it stays visible.
const colorOf = (group: number) =>
  segments.value.length === 1
    ? 'var(--c-ink-mute)'
    : group === 0 && props.active
      ? 'var(--c-paper)'
      : groupColor(group)
</script>

<template>
  <!--
    Selection is a filled state rather than a border, so which chips are on
    reads at a glance across the grid.
  -->
  <button
    type="button"
    class="focus-ring chip gap-2 disabled:opacity-30"
    :class="active ? 'chip-on' : 'chip-off'"
    :disabled="count === 0 && !active"
    :title="label"
    :aria-label="label"
    :aria-pressed="active"
    @click="$emit('toggle')"
  >
    <!-- Gaps between runs carry the count, so it survives grayscale -->
    <span class="h-[9px] w-[30px] flex gap-[2px]" aria-hidden="true">
      <span
        v-for="segment in segments"
        :key="segment.start"
        class="rounded-[1px]"
        :style="{
          flexGrow: segment.span,
          background: colorOf(segment.group),
        }"
      />
    </span>
    <span class="tabular text-[0.6875rem] font-mono">{{ count }}</span>
  </button>
</template>
