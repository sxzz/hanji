<script setup lang="ts">
import BrandMenu from '~/components/BrandMenu.vue'
import LocaleMenu from '~/components/LocaleMenu.vue'
import OptionsMenu from '~/components/OptionsMenu.vue'
import PwaInstallPrompt from '~/components/PwaInstallPrompt.vue'
import StyleToggle from '~/components/StyleToggle.vue'
import ThemeToggle from '~/components/ThemeToggle.vue'
import { useT } from '~/composables/i18n.ts'
import { useRoute } from '#app'
import { ClientOnly, NuxtLink } from '#components'

const { t } = useT()
const route = useRoute()

// The filters put dozens of tab stops before the table
function skipToTable() {
  document.querySelector<HTMLElement>('#chars')?.focus()
}
</script>

<template>
  <!-- Fixed height so --nav-h holds for everything sticky below -->
  <header class="sticky top-0 z-40 bg-paper">
    <a
      v-if="route.name === 'index'"
      href="#chars"
      class="skip-link focus-ring"
      @click.prevent="skipToTable"
      >{{ t('table.skip') }}</a
    >
    <div class="mx-auto max-w-6xl px-4 sm:px-6">
      <!-- Anchors the options panel, full width on narrow screens -->
      <div class="relative h-[var(--nav-h)] flex items-center">
        <BrandMenu />

        <nav class="flex items-center gap-1 text-sm text-mute md:gap-3">
          <ClientOnly>
            <PwaInstallPrompt
              class="order-3 hidden md:order-0 sm:inline-flex"
            />
          </ClientOnly>

          <NuxtLink
            to="/about"
            class="nav-link focus-ring order-3 h-8 w-8 flex-center rounded-md md:order-1 md:h-auto md:w-auto"
            :aria-label="t('nav.about')"
          >
            <span
              class="i-ri-information-line block md:hidden"
              aria-hidden="true"
            />
            <span class="hidden whitespace-nowrap md:inline">{{
              t('nav.about')
            }}</span>
          </NuxtLink>

          <StyleToggle class="order-1 md:order-2" />
          <LocaleMenu class="order-2 md:order-3" />
          <OptionsMenu class="order-4" />
          <ThemeToggle class="order-5" />

          <a
            href="https://github.com/sxzz/hanji"
            target="_blank"
            rel="noopener noreferrer"
            class="focus-ring order-6 icon-btn"
            :title="t('nav.github')"
            :aria-label="t('nav.github')"
          >
            <span class="i-simple-icons-github block" aria-hidden="true" />
          </a>
        </nav>
      </div>
    </div>
  </header>
</template>

<style scoped>
.skip-link {
  position: absolute;
  top: 0.75rem;
  left: 1rem;
  z-index: 1;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--c-rule);
  border-radius: 6px;
  background: var(--c-paper);
  font-size: 0.875rem;
  transform: translateY(-200%);
}

.skip-link:focus {
  transform: none;
}
</style>
