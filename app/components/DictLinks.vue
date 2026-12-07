<script setup lang="ts">
import { computed } from 'vue'
import RegionLabel from '~/components/RegionLabel.vue'
import { useT } from '~/composables/i18n.ts'
import { COLUMN_LANG } from '~/utils/glyph-group.ts'
import type { DictLink, Form } from '#shared/links.ts'

const props = defineProps<{
  groups: readonly { form: Form; links: readonly DictLink[] }[]
  flags: boolean
}>()
const { t } = useT()

// One entry per dictionary with a link per form, rather than every dictionary
// repeated under each form
const entries = computed(() =>
  (props.groups[0]?.links ?? []).map((link) => ({
    link,
    forms: props.groups.map(({ form, links }) => ({
      form,
      url: links.find((other) => other.id === link.id)!.url,
      label: t('char.dictLookup', { char: form.char, dict: link.name }),
    })),
  })),
)

const oneForm = computed(() => props.groups.length === 1)
</script>

<template>
  <!-- Bare names flow and wrap at their own width; with form buttons the
       entries line up in columns sized to the longest one, so the buttons
       read as rows. Half-width cells left most of their space empty. -->
  <ul
    class="gap-x-8"
    :class="oneForm ? 'flex flex-wrap gap-y-1' : 'dict-grid grid gap-y-2'"
  >
    <li
      v-for="entry in entries"
      :key="entry.link.id"
      class="dict-entry flex flex-wrap items-center gap-1.5"
    >
      <!-- With a single form the name itself is the link -->
      <component
        :is="oneForm ? 'a' : 'span'"
        v-bind="
          oneForm
            ? { href: entry.forms[0]!.url, target: '_blank', rel: 'noreferrer' }
            : {}
        "
        class="dict-name flex items-center gap-1.5 whitespace-nowrap text-sm text-soft"
        :class="{
          'focus-ring rounded-sm transition-colors duration-150 hover:text-ink active:text-ink':
            oneForm,
        }"
      >
        <span v-if="entry.link.region" class="eyebrow"
          ><RegionLabel :flag="flags" :region="entry.link.region"
        /></span>
        <span
          v-else-if="entry.link.icon"
          :class="entry.link.icon"
          class="block shrink-0"
        />
        {{ entry.link.name }}
        <span
          v-if="oneForm"
          class="i-ri-external-link-line block shrink-0 text-xs opacity-50"
        />
      </component>
      <span v-if="!oneForm" class="dict-forms flex items-center gap-1">
        <a
          v-for="{ form, url, label } in entry.forms"
          :key="form.char"
          :href="url"
          target="_blank"
          rel="noreferrer"
          :aria-label="label"
          :title="label"
          class="dict-form focus-ring relative size-9 flex shrink-0 items-center justify-center border border-rule rounded-md text-xl text-soft leading-none transition-colors duration-150 active:border-ink/30 hover:border-ink/30 active:text-ink hover:text-ink"
        >
          <span :lang="COLUMN_LANG[form.font]" :class="`hanji-${form.font}`">{{
            form.char
          }}</span>
        </a>
      </span>
    </li>
  </ul>
</template>

<style scoped>
.dict-grid {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
}

/* A bare name is a link as tall as its row */
.dict-entry,
.dict-name:is(a) {
  min-height: 2.25rem;
}

/* Touch targets reach 44px: the names grow to full height, and the form
   buttons grow to 40px with hit areas that split the gaps between them */
@media (pointer: coarse) {
  .dict-entry,
  .dict-name:is(a) {
    min-height: 2.75rem;
  }

  .dict-forms {
    gap: 0.25rem;
  }

  .dict-form {
    width: 2.5rem;
    height: 2.5rem;
  }

  .dict-form::after {
    position: absolute;
    inset: -0.125rem;
    content: '';
  }
}
</style>
