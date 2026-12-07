<script setup lang="ts">
import { useGoatCounter } from 'goat-counter/nuxt/use-goat-counter'
import CharCells from '~/components/CharCells.vue'
import OverprintChar from '~/components/OverprintChar.vue'
import {
  charPath,
  morphName,
  opensElsewhere,
  useMorphingKey,
  useMorphTo,
} from '~/composables/char-navigation.ts'
import { injectChars } from '~/composables/chars.ts'
import { GOATCOUNTER_EVENTS } from '~/utils/goatcounter.ts'
import { listPlace } from '~/utils/list-place.ts'
import { useRoute } from '#app'
import { NuxtLink } from '#components'
import type { CharRow } from '#shared/types.ts'

const props = defineProps<{
  row: CharRow
  dimension: 'glyph' | 'cp'
}>()

const morphing = useMorphingKey()
const morphTo = useMorphTo()
const chars = injectChars()
const route = useRoute()
const goatCounter = useGoatCounter()

// The only writer of listPlace; see router.options.ts
async function open(event: MouseEvent) {
  if (chars.query.value.trim())
    goatCounter?.event(...GOATCOUNTER_EVENTS.searchResultOpen)
  if (opensElsewhere(event)) return
  event.preventDefault()
  listPlace.value = { fullPath: route.fullPath, scrollY: window.scrollY }
  await morphTo(props.row.key, 'row')
}
</script>

<template>
  <NuxtLink
    :to="charPath(row.key)"
    class="row-grid focus-ring items-center gap-2 border-b border-rule px-2 py-2.5 transition-colors duration-100 sm:gap-3 active:bg-sunk hover:bg-sunk sm:px-5"
    @click="open"
  >
    <div class="flex-center">
      <OverprintChar
        :row="row"
        :common-regions="chars.common.value"
        size="clamp(1.75rem, 7vw, 60px)"
        :morph="
          morphing?.from === 'row' && morphing.key === row.key
            ? morphName(row.key)
            : undefined
        "
      />
    </div>

    <CharCells :row="row" :dimension="dimension" />
  </NuxtLink>
</template>
