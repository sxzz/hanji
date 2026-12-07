<script setup vapor lang="ts">
import { useDark, useToggle } from '@vueuse/core'
import { useT } from '~/composables/i18n.ts'
import { COLOR_KEY } from '~/utils/theme.ts'

const { t } = useT()

const isDark = useDark({ storageKey: COLOR_KEY })
const toggleDark = useToggle(isDark)

function toggleDarkClick() {
  if (!document.startViewTransition) {
    toggleDark()
    return
  }

  document.startViewTransition(() => {
    toggleDark()
  })
}
</script>

<template>
  <!-- CSS picks the icon from the root class, which survives prerendering -->
  <button
    type="button"
    class="focus-ring icon-btn"
    :title="t('nav.theme')"
    :aria-label="t('nav.theme')"
    @click="toggleDarkClick()"
  >
    <span class="i-ri-moon-line theme-icon theme-icon-light" />
    <span class="i-ri-sun-line theme-icon theme-icon-dark" />
  </button>
</template>
