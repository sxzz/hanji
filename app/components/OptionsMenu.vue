<script setup lang="ts">
import { onClickOutside, onKeyStroke } from '@vueuse/core'
import { nextTick, ref, useTemplateRef } from 'vue'
import OldFormHelp from '~/components/OldFormHelp.vue'
import RegionOption from '~/components/RegionOption.vue'
import { useT } from '~/composables/i18n.ts'
import { usePrefs } from '~/composables/prefs.ts'
import { COLUMNS } from '#shared/types.ts'

const { t } = useT()
const { flags, outline, shown, locked, toggleColumn } = usePrefs()

/** Reader preferences, each labeled by `options.<key>` and `<key>Hint`. */
const options = [
  { key: 'flags', model: flags },
  { key: 'outline', model: outline },
]

const open = ref(false)
const root = useTemplateRef<HTMLElement>('root')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
onClickOutside(root, () => (open.value = false))
onKeyStroke('Escape', () => {
  if (!open.value) return
  open.value = false
  nextTick(() => trigger.value?.focus())
})
</script>

<template>
  <div ref="root" class="static md:relative">
    <button
      ref="trigger"
      type="button"
      class="focus-ring icon-btn"
      :title="t('nav.options')"
      :aria-label="t('nav.options')"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="i-ri-settings-3-line block" />
    </button>

    <Transition name="pop">
      <div
        v-if="open"
        class="absolute left-0 right-0 top-full z-20 mt-1 w-auto border border-rule rounded-lg bg-paper p-3 text-ink shadow-black/5 shadow-lg md:left-auto md:right-0 md:mt-2 md:w-80"
      >
        <h2 class="mb-2 eyebrow">{{ t('options.title') }}</h2>
        <label
          v-for="option in options"
          :key="option.key"
          class="flex cursor-pointer items-start gap-2.5 not-last:mb-3"
        >
          <input
            v-model="option.model.value"
            type="checkbox"
            class="focus-ring mt-0.5 size-4 shrink-0 accent-$c-g2"
          />
          <span>
            <!-- The panel hangs inside a muted nav, so the label has to
                 reclaim ink color or it inherits the nav's gray -->
            <span class="text-sm text-ink font-medium">{{
              t(`options.${option.key}`)
            }}</span>
            <span class="mt-1 block text-xs text-soft">{{
              t(`options.${option.key}Hint`)
            }}</span>
          </span>
        </label>

        <!-- One track per column, in the order the table itself draws them,
             kyujitai included: what the row switches off is exactly what stops
             appearing, in the same places. Every control shares RegionOption's
             edge-and-key selected state. -->
        <div class="mt-3 border-t border-rule pt-3">
          <span class="text-sm text-ink font-medium">{{
            t('options.columns')
          }}</span>
          <span class="mt-1 block text-xs text-soft">{{
            t('options.columnsHint')
          }}</span>
          <div class="grid grid-cols-6 mt-2 gap-1.5">
            <template v-for="column in COLUMNS" :key="column">
              <OldFormHelp
                v-if="column === 'old'"
                v-slot="{ describedby }"
                class="w-full"
              >
                <RegionOption
                  class="w-full"
                  :active="shown('old')"
                  :aria-describedby="describedby"
                  :label="t('region.old.full')"
                  title=""
                  :parts="[{ suffix: t('region.old.short') }]"
                  @select="toggleColumn('old')"
                />
              </OldFormHelp>
              <RegionOption
                v-else
                class="w-full"
                :active="shown(column)"
                :disabled="locked(column)"
                :label="t(`region.${column}.full`)"
                :parts="[{ region: column }]"
                :title="
                  locked(column)
                    ? t('options.columnsLast')
                    : t(`region.${column}.full`)
                "
                @select="toggleColumn(column)"
              />
            </template>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
