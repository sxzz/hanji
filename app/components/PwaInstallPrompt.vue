<script setup vapor lang="ts">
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

<!--
  Styled like its neighbors rather than as an alert, and placed where it
  appearing late moves nothing: the left end of the right-aligned nav, and
  as an icon at the end of the hero's one row of buttons.

  This note sits outside the template: a comment next to the v-if root makes
  Vapor warn in development that the passed class cannot be inherited.
-->
<template>
  <span v-if="$pwa?.showInstallPrompt" class="shrink-0 items-center">
    <button
      type="button"
      class="focus-ring inline-flex items-center"
      :class="
        variant === 'hero'
          ? 'btn-ghost px-2 py-1.5 text-sm'
          : 'nav-link h-8 gap-1 rounded-md px-1.5 transition-colors duration-150 md:px-0'
      "
      :title="t('pwa.description')"
      :aria-label="t('pwa.install')"
      @click="$pwa?.install()"
    >
      <span class="h-5 flex items-center" aria-hidden="true">
        <span class="i-ri-download-2-line block" />
      </span>
      <span v-if="variant === 'nav'" class="hidden whitespace-nowrap md:inline">
        {{ t('pwa.install') }}
      </span>
    </button>
  </span>
</template>
