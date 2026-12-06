import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import { create, type Font } from 'fontkit'
import satori, { type Font as SatoriFont } from 'satori'
import { createElement, type JSXNode } from 'satori/jsx'
import sharp from 'sharp'
import subsetFont from 'subset-font'
import {
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
  THEME_COLOR_LIGHT,
} from '#shared/brand.ts'
import {
  OVERPRINT_PLATE_SRGB,
  overprintOpacity,
  overprintPlateIndex,
} from '#shared/overprint.ts'
import {
  fontRegionOf,
  projectSignature,
  usesSupplementalFont,
} from '#shared/row.ts'
import { REGIONS, type CharRow, type Region } from '#shared/types.ts'
import { raw, ROOT } from './sources.ts'
import type { Buffer } from 'node:buffer'

const COLORS = {
  ink: '#16151a',
  soft: '#4a4852',
  mute: '#86838d',
  sunk: '#f2f0ea',
  rule: '#dfdcd4',
  red: '#d1503f',
  blue: '#3f72bd',
  ochre: '#b8871f',
  violet: '#8d5cb4',
} as const

const GROUP_COLORS = [
  COLORS.ink,
  COLORS.red,
  COLORS.blue,
  COLORS.ochre,
  COLORS.violet,
] as const

const CJK_FAMILY = 'Hanji OG Serif CJK'
const LATIN_FAMILY = 'Hanji OG Serif Latin'
const MONO_FAMILY = 'Hanji OG Mono'
const GLYPH_VIEW_BOX = '0 -880 1000 1000'
const OG_REGIONS = ['cn', 'jp', 'hk', 'tw'] as const
const REGION_LABELS: Record<(typeof OG_REGIONS)[number], string> = {
  cn: '中國大陸',
  jp: '日本',
  hk: '香港',
  tw: '臺灣',
}

const OG_SLOGAN = '一字之間，照見五地字形'
const OG_DESCRIPTION =
  '把同一個漢字並排、疊印，照見中國大陸、香港、臺灣、日本與韓國之間細微而真實的字形差異。'
const OG_SHORT_DESCRIPTION = '並排五地字形，疊印彼此間的細微差異。'

const FEATURE_LAYOUT = {
  specimen: { left: 58, top: 126, width: 442, height: 374, size: 338 },
  copy: { left: 576, top: 155, width: 580, height: 315 },
} as const
const ABOUT_CONTENT_OFFSET_Y = 32

const OG_COPY = [
  OG_SLOGAN,
  OG_DESCRIPTION,
  OG_SHORT_DESCRIPTION,
  '漢智關於漢智四地字形疊印',
  '中國大陸香港臺灣日本韓國',
  '·',
].join('')

const ASCII = Array.from({ length: 0x7e - 0x20 + 1 }, (_, index) =>
  String.fromCodePoint(0x20 + index),
).join('')

type Style = Record<string, string | number | undefined>

interface RegionalForm {
  char: string
  group: number
  path: string
  region: (typeof OG_REGIONS)[number]
}

export interface OgRenderer {
  renderAboutSvg: () => Promise<string>
  renderCharacterSvg: (row: CharRow) => Promise<string>
  renderHomeSvg: (hero: CharRow) => Promise<string>
  renderPng: (svg: string) => Promise<Buffer>
}

interface RendererContext {
  fonts: SatoriFont[]
  logoDataUrl: string
  regionalForms: (row: CharRow) => RegionalForm[]
}

function element(
  type: string,
  props: Record<string, unknown> = {},
  ...children: JSXNode[]
): JSXNode {
  return createElement(type, props, ...children) as JSXNode
}

const box = (style: Style, ...children: JSXNode[]): JSXNode =>
  element(
    'div',
    {
      style: Object.fromEntries(
        Object.entries({ display: 'flex', ...style }).filter(
          (entry) => entry[1] !== undefined,
        ),
      ),
    },
    ...children,
  )

const cjk = (content: string, style: Style = {}): JSXNode =>
  box({ fontFamily: CJK_FAMILY, ...style }, content)

const latin = (content: string, style: Style = {}): JSXNode =>
  box({ fontFamily: LATIN_FAMILY, ...style }, content)

const mono = (content: string, style: Style = {}): JSXNode =>
  box({ fontFamily: MONO_FAMILY, ...style }, content)

function glyph(
  path: string,
  size: number,
  color: string,
  opacity = 1,
  style: Style = {},
  pathProps: Record<string, unknown> = {},
): JSXNode {
  return box(
    {
      width: size,
      height: size,
      ...style,
    },
    element(
      'svg',
      { width: size, height: size, viewBox: GLYPH_VIEW_BOX },
      element('path', { d: path, fill: color, opacity, ...pathProps }),
    ),
  )
}

function overprint(row: CharRow, forms: RegionalForm[], size: number): JSXNode {
  const representatives = new Map<number, RegionalForm>()
  for (const form of forms)
    if (!representatives.has(form.group)) representatives.set(form.group, form)

  const layers = [...representatives.values()]
  const differs = layers.length > 1
  const fillOpacity = differs ? overprintOpacity(row, OG_REGIONS) : 1

  return box(
    {
      position: 'relative',
      width: size,
      height: size,
      overflow: 'hidden',
    },
    ...layers.map((form) => {
      const color = differs
        ? OVERPRINT_PLATE_SRGB[overprintPlateIndex(form.group)]!
        : COLORS.ink
      return glyph(
        form.path,
        size,
        color,
        1,
        { position: 'absolute', left: 0, top: 0 },
        {
          fillOpacity,
          paintOrder: 'stroke fill',
          stroke: color,
          strokeOpacity: 0.76,
          strokeWidth: 2,
          style: { mixBlendMode: 'darken' },
        },
      )
    }),
  )
}

function proofBackground(): JSXNode[] {
  const gridColor = 'rgba(22,21,26,0.045)'
  return [
    box({
      position: 'absolute',
      left: 0,
      top: 0,
      width: '100%',
      height: '100%',
      backgroundImage: `repeating-linear-gradient(to right, ${gridColor} 0px, ${gridColor} 1px, transparent 1px, transparent 64px)`,
    }),
    box({
      position: 'absolute',
      left: 0,
      top: 0,
      width: '100%',
      height: '100%',
      backgroundImage: `repeating-linear-gradient(to bottom, ${gridColor} 0px, ${gridColor} 1px, transparent 1px, transparent 64px)`,
    }),
    box({
      position: 'absolute',
      left: 0,
      bottom: 0,
      width: '100%',
      height: 16,
      backgroundColor: COLORS.red,
    }),
  ]
}

function brandHeader(context: RendererContext): JSXNode {
  return box(
    {
      position: 'absolute',
      left: 48,
      top: 39,
      width: OG_IMAGE_WIDTH - 96,
      height: 48,
      alignItems: 'center',
    },
    box(
      { alignItems: 'center', gap: 14 },
      element('img', {
        src: context.logoDataUrl,
        width: 46,
        height: 46,
      }),
      box(
        { alignItems: 'baseline', gap: 10 },
        cjk('漢智', { fontSize: 32, color: COLORS.ink, lineHeight: 1 }),
        latin('Hanji', {
          fontSize: 32,
          color: COLORS.ink,
          letterSpacing: '0.2px',
          lineHeight: 1,
        }),
      ),
    ),
  )
}

function footer(): JSXNode {
  return box(
    {
      position: 'absolute',
      right: 48,
      bottom: 37,
      width: 560,
      height: 24,
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 18,
    },
    box({ width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.red }),
    box({ width: 96, height: 1, backgroundColor: COLORS.rule }),
    cjk(OG_SLOGAN, {
      fontSize: 18,
      color: COLORS.soft,
      letterSpacing: '1px',
      lineHeight: 1,
    }),
  )
}

function sealDivider(): JSXNode {
  return box({
    width: 52,
    height: 3,
    marginTop: 24,
    marginBottom: 21,
    backgroundColor: COLORS.red,
  })
}

function root(context: RendererContext, ...children: JSXNode[]): JSXNode {
  return box(
    {
      position: 'relative',
      width: '100%',
      height: '100%',
      overflow: 'hidden',
      color: COLORS.ink,
      backgroundColor: THEME_COLOR_LIGHT,
    },
    ...proofBackground(),
    brandHeader(context),
    box({
      position: 'absolute',
      left: 28,
      top: 104,
      width: OG_IMAGE_WIDTH - 56,
      height: 1,
      backgroundColor: COLORS.rule,
    }),
    ...children,
  )
}

function registrationStage(
  row: CharRow,
  forms: RegionalForm[],
  left: number,
  top: number,
  width: number,
  height: number,
  glyphSize: number,
  showTopBorder = true,
): JSXNode {
  return box(
    {
      position: 'absolute',
      left,
      top,
      width,
      height,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderTop: showTopBorder ? `1px solid ${COLORS.rule}` : undefined,
      borderBottom: `1px solid ${COLORS.rule}`,
    },
    ...(showTopBorder
      ? []
      : [
          box({
            position: 'absolute',
            left: 0,
            top: 0,
            width,
            height: 4,
            backgroundColor: THEME_COLOR_LIGHT,
          }),
        ]),
    box({
      position: 'absolute',
      left: Math.round(width / 2),
      top: 0,
      width: 1,
      height,
      backgroundColor: COLORS.rule,
      opacity: 0.65,
    }),
    box({
      position: 'absolute',
      left: 0,
      top: Math.round(height / 2),
      width,
      height: 1,
      backgroundColor: COLORS.rule,
      opacity: 0.65,
    }),
    overprint(row, forms, glyphSize),
  )
}

function regionCell(
  form: RegionalForm,
  style: Style,
  content: JSXNode,
): JSXNode {
  return box(
    {
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'center',
      ...style,
    },
    box({
      position: 'absolute',
      left: 0,
      bottom: 0,
      width: style.width,
      height: 4,
      backgroundColor: GROUP_COLORS[form.group]!,
    }),
    latin(form.region.toUpperCase(), {
      fontSize: 14,
      color: COLORS.mute,
      letterSpacing: '1.5px',
      lineHeight: 1,
    }),
    content,
  )
}

function regionStrip(
  forms: RegionalForm[],
  left: number,
  top: number,
  width: number,
): JSXNode {
  const cellWidth = width / forms.length
  return box(
    {
      position: 'absolute',
      left,
      top,
      width,
      height: 60,
      borderTop: `1px solid ${COLORS.rule}`,
    },
    ...forms.map((form, index) =>
      regionCell(
        form,
        {
          width: cellWidth,
          height: '100%',
          gap: 7,
          borderLeft: index ? `1px solid ${COLORS.rule}` : undefined,
        },
        cjk(REGION_LABELS[form.region], {
          fontSize: 16,
          color: COLORS.soft,
          lineHeight: 1,
        }),
      ),
    ),
  )
}

function regionGrid(
  forms: RegionalForm[],
  left: number,
  top: number,
  width: number,
  height: number,
): JSXNode {
  const cellWidth = width / 2
  const cellHeight = height / 2
  return box(
    {
      position: 'absolute',
      left,
      top,
      width,
      height,
      flexDirection: 'column',
      border: `1px solid ${COLORS.rule}`,
    },
    ...[0, 1].map((row) =>
      box(
        {
          width,
          height: cellHeight,
          borderTop: row ? `1px solid ${COLORS.rule}` : undefined,
        },
        ...forms.slice(row * 2, row * 2 + 2).map((form, column) =>
          regionCell(
            form,
            {
              width: cellWidth,
              height: cellHeight,
              flexDirection: 'column',
              gap: 2,
              borderLeft: column ? `1px solid ${COLORS.rule}` : undefined,
            },
            glyph(form.path, 76, GROUP_COLORS[form.group]!, 1, {
              transform: 'translateY(4px)',
            }),
          ),
        ),
      ),
    ),
  )
}

function homeTree(context: RendererContext, hero: CharRow): JSXNode {
  const forms = context.regionalForms(hero)
  const { copy, specimen } = FEATURE_LAYOUT
  return root(
    context,
    box(
      {
        position: 'absolute',
        left: copy.left,
        top: copy.top,
        width: copy.width,
        height: copy.height,
        flexDirection: 'column',
        justifyContent: 'center',
      },
      cjk('一字之間，', {
        fontSize: 76,
        color: COLORS.ink,
        lineHeight: 1.15,
        letterSpacing: '-1px',
      }),
      cjk('照見五地字形', {
        marginTop: 2,
        fontSize: 76,
        color: COLORS.ink,
        lineHeight: 1.15,
        letterSpacing: '-1px',
      }),
      sealDivider(),
      cjk(OG_SHORT_DESCRIPTION, {
        fontSize: 32,
        color: COLORS.soft,
        lineHeight: 1.5,
      }),
    ),
    registrationStage(
      hero,
      forms,
      specimen.left,
      specimen.top,
      specimen.width,
      specimen.height,
      specimen.size,
      false,
    ),
    regionStrip(
      forms,
      specimen.left,
      specimen.top + specimen.height,
      specimen.width,
    ),
  )
}

function aboutTree(context: RendererContext): JSXNode {
  const logoSize = FEATURE_LAYOUT.specimen.size
  const logoLeft =
    FEATURE_LAYOUT.specimen.left +
    (FEATURE_LAYOUT.specimen.width - logoSize) / 2
  const logoTop =
    FEATURE_LAYOUT.specimen.top +
    (FEATURE_LAYOUT.specimen.height - logoSize) / 2 +
    ABOUT_CONTENT_OFFSET_Y

  return root(
    context,
    element('img', {
      src: context.logoDataUrl,
      width: logoSize,
      height: logoSize,
      style: { position: 'absolute', left: logoLeft, top: logoTop },
    }),
    box(
      {
        position: 'absolute',
        left: FEATURE_LAYOUT.copy.left,
        top: FEATURE_LAYOUT.copy.top + ABOUT_CONTENT_OFFSET_Y,
        width: FEATURE_LAYOUT.copy.width,
        height: FEATURE_LAYOUT.copy.height,
        flexDirection: 'column',
        justifyContent: 'center',
      },
      cjk('關於漢智', {
        fontSize: 76,
        color: COLORS.ink,
        lineHeight: 1.15,
        letterSpacing: '-1px',
      }),
      sealDivider(),
      cjk(OG_SHORT_DESCRIPTION, {
        fontSize: 32,
        color: COLORS.soft,
        lineHeight: 1.5,
      }),
    ),
    footer(),
  )
}

function characterTree(context: RendererContext, row: CharRow): JSXNode {
  const forms = context.regionalForms(row)
  const taiwan = forms.find((form) => form.region === 'tw')!
  const codePoint = `U+${row.key.codePointAt(0)!.toString(16).toUpperCase()}`
  return root(
    context,
    glyph(taiwan.path, 520, COLORS.red, 0.055, {
      position: 'absolute',
      left: 748,
      top: 79,
    }),
    registrationStage(row, forms, 60, 122, 560, 420, 405, false),
    regionGrid(forms, 682, 278, 440, 240),
    box(
      {
        position: 'absolute',
        left: 682,
        top: 151,
        width: 440,
        height: 104,
        flexDirection: 'column',
      },
      mono(codePoint, {
        fontSize: 21,
        color: COLORS.red,
        letterSpacing: '1px',
        lineHeight: 1,
      }),
      cjk('四地字形疊印', {
        marginTop: 14,
        fontSize: 48,
        color: COLORS.ink,
        lineHeight: 1.15,
      }),
    ),
    footer(),
  )
}

async function loadRendererContext(): Promise<RendererContext> {
  const fontSourceNames = {
    cn: 'font/NotoSerifCJKsc-Regular.otf',
    hk: 'font/NotoSerifCJKhk-Regular.otf',
    tw: 'font/NotoSerifCJKtc-Regular.otf',
    jp: 'font/NotoSerifCJKjp-Regular.otf',
    rare: 'font/WenJinMinchoP2-Regular.otf',
  } as const

  const [entries, monoSource] = await Promise.all([
    Promise.all(
      Object.entries(fontSourceNames).map(
        async ([key, source]) => [key, await raw(source)] as const,
      ),
    ),
    raw('font/NotoSansMono-Regular.ttf'),
  ])
  const buffers = Object.fromEntries(entries) as Record<
    keyof typeof fontSourceNames,
    Buffer
  >
  const glyphFonts = Object.fromEntries(
    Object.entries(buffers).map(([key, data]) => [key, create(data) as Font]),
  ) as Record<keyof typeof fontSourceNames, Font>

  const woff = (font: Buffer, text: string) =>
    subsetFont(font, text, { targetFormat: 'woff', noLayoutClosure: true })
  const [cjkFont, latinFont, monoFont, logo] = await Promise.all([
    woff(buffers.tw, OG_COPY),
    // Satori cannot read a subset of the variable Noto Sans; Noto CJK's Latin is static
    woff(buffers.tw, ASCII),
    woff(monoSource, ASCII),
    readFile(join(ROOT, 'public/logo-seal.svg')),
  ])

  const pathCache = new Map<string, string>()
  const pathFor = (row: CharRow, region: Region): string => {
    const index = REGIONS.indexOf(region)
    const char = row.chars[index]!
    // OG columns precede kr, so fontRegionOf never borrows the KR font
    const source = usesSupplementalFont(row, region, 'serif')
      ? 'rare'
      : (fontRegionOf(row, index) as Exclude<Region, 'kr'>)
    const font = glyphFonts[source]
    const glyph = font.glyphForCodePoint(char.codePointAt(0)!)
    if (!glyph.id)
      throw new Error(`OG font ${source} does not contain ${char} (${row.key})`)
    const cacheKey = `${source}:${glyph.id}`
    const cached = pathCache.get(cacheKey)
    if (cached) return cached
    const scale = 1000 / font.unitsPerEm
    const path = glyph.path.scale(scale, -scale).toSVG()
    pathCache.set(cacheKey, path)
    return path
  }

  return {
    fonts: (
      [
        [CJK_FAMILY, cjkFont],
        [LATIN_FAMILY, latinFont],
        [MONO_FAMILY, monoFont],
      ] as const
    ).map(([name, data]) => ({ name, data, weight: 400, style: 'normal' })),
    logoDataUrl: `data:image/svg+xml;base64,${logo.toString('base64')}`,
    regionalForms(row) {
      const indices = OG_REGIONS.map((region) => REGIONS.indexOf(region))
      const signature = projectSignature(row.glyph, indices)
      return OG_REGIONS.map((region, position) => {
        const index = REGIONS.indexOf(region)
        return {
          char: row.chars[index]!,
          group: Number(signature[position]),
          path: pathFor(row, region),
          region,
        }
      })
    },
  }
}

export async function createOgRenderer(): Promise<OgRenderer> {
  const context = await loadRendererContext()
  const render = (tree: JSXNode): Promise<string> =>
    satori(tree as never, {
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      fonts: context.fonts,
    })

  return {
    renderHomeSvg: (hero) => render(homeTree(context, hero)),
    renderAboutSvg: () => render(aboutTree(context)),
    renderCharacterSvg: (row) => render(characterTree(context, row)),
    renderPng(svg) {
      const image = new Resvg(svg, {
        background: THEME_COLOR_LIGHT,
        fitTo: { mode: 'width', value: OG_IMAGE_WIDTH },
        font: { loadSystemFonts: false },
      })
      return sharp(image.render().asPng())
        .png({
          palette: true,
          colours: 256,
          dither: 0,
          effort: 4,
          quality: 100,
        })
        .toBuffer()
    },
  }
}
