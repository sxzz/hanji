import {
  defineConfig,
  presetIcons,
  presetWind3,
  transformerDirectives,
} from 'unocss'

const HOVER_SELECTOR = /:hover\b/

export default defineConfig({
  theme: {
    // Replaces the preset's scale rather than merging, so it is repeated in
    // full. `xs` is where the nav has room for the wordmark beside the title.
    breakpoints: {
      xs: '380px',
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
    },
    colors: {
      ink: 'var(--c-ink)',
      'ink-soft': 'var(--c-ink-soft)',
      'ink-mute': 'var(--c-ink-mute)',
      paper: 'var(--c-paper)',
      'paper-sunk': 'var(--c-paper-sunk)',
      rule: 'var(--c-rule)',
      // Proof-sheet accents. These encode grouping, never region identity.
      g1: 'var(--c-g1)',
      g2: 'var(--c-g2)',
      g3: 'var(--c-g3)',
      g4: 'var(--c-g4)',
      g5: 'var(--c-g5)',
    },
  },

  // Use the self-hosted face from vars.css instead of the preset's stack.
  rules: [['font-mono', { 'font-family': 'var(--font-mono)' }]],

  shortcuts: {
    'bg-sunk': 'bg-$c-paper-sunk',
    'text-soft': 'text-$c-ink-soft',
    'text-mute': 'text-$c-ink-mute',
    'flex-center': 'flex items-center justify-center',
    eyebrow: 'font-mono text-[0.6875rem] tracking-[0.04em] text-mute',

    // global.css matches `focus-ring` by class name, so focusable elements
    // list it beside these shortcuts instead of inside them.
    'icon-btn':
      'size-8 flex-center rounded-md text-mute transition-colors duration-150 hover:text-ink active:text-ink',
    'btn-ghost':
      'border border-rule rounded-md text-soft transition-colors duration-150 hover:border-ink/25 active:border-ink/25 hover:text-ink active:text-ink',
    'btn-pager':
      'border border-rule rounded-md px-3 py-1.5 text-soft transition-colors duration-150 disabled:opacity-35 enabled:hover:border-ink/25 enabled:active:border-ink/25 enabled:hover:text-ink enabled:active:text-ink',
    chip: 'h-7 flex items-center border rounded-md px-2 transition duration-150',
    'chip-on': 'border-$c-ink bg-$c-ink text-$c-paper',
    'chip-off':
      'border-rule bg-paper text-soft hover:border-ink/30 active:border-ink/30',
    // Not `link-rule`: presetWind3 reads a leading `link-` as the :link variant.
    'rule-link':
      'underline decoration-rule underline-offset-4 hover:decoration-ink active:decoration-ink',
  },

  // Touch browsers leave :hover on the last tapped element, so every `hover:`
  // paint (also `group-hover:` and stacked ones) only applies to real
  // pointers. Elements where hover was the only feedback add an `active:` twin
  // so a tap still answers.
  postprocess: (util) => {
    if (!HOVER_SELECTOR.test(util.selector)) return
    util.parent = [util.parent, '@media (hover: hover)']
      .filter(Boolean)
      .join(' $$ ')
  },

  // The preset would also read the hand-written `focus-ring` as `focus:ring`
  // and paint a second ring on every click.
  blocklist: ['focus-ring'],

  presets: [
    presetWind3(),
    presetIcons({
      scale: 1.1,
      extraProperties: { color: 'inherit', 'min-width': '1.1em' },
    }),
  ],

  transformers: [transformerDirectives()],
})
