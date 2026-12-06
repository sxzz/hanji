<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { useGoatCounter } from 'goat-counter/nuxt/use-goat-counter'
import { useT } from '~/composables/i18n.ts'
import { GOATCOUNTER_EVENTS } from '~/utils/goatcounter.ts'
import { useNuxtApp, useState } from '#app'

const { variant = 'nav' } = defineProps<{ variant?: 'nav' | 'hero' }>()

const { t } = useT()
const { $pwa } = useNuxtApp()
const goatCounter = useGoatCounter()

// The header and the hero each mount this control; count one installation.
const installCounted = useState('pwa-install-counted', () => false)
useEventListener(window, 'appinstalled', () => {
  if (installCounted.value) return
  installCounted.value = true
  goatCounter?.event(...GOATCOUNTER_EVENTS.pwaInstall)
})
</script>

<template>
  <span v-if="$pwa?.showInstallPrompt" class="shrink-0 items-center text-$c-g1">
    <button
      type="button"
      class="pwa-install-control focus-ring inline-flex items-center"
      :class="
        variant === 'hero'
          ? 'gap-1.5 btn-ghost px-3 py-1.5 text-sm'
          : 'h-8 gap-1 rounded-md px-1.5 transition-colors duration-150 hover:bg-sunk'
      "
      :title="t('pwa.description')"
      @click="$pwa?.install()"
    >
      <span class="i-ri-download-2-line block text-sm" aria-hidden="true" />
      <span class="whitespace-nowrap">{{ t('pwa.install') }}</span>
    </button>
  </span>
</template>

<style scoped>
.pwa-install-control {
  color: var(--c-g1);
}
</style>
