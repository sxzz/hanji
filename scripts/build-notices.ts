import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { format, resolveConfig } from 'prettier'
import { SOURCES, type Localized } from '#shared/sources.ts'
import { NOTICES_DIR, ROOT } from './sources.ts'

type Locale = keyof Localized

const READMES: [file: string, locale: Locale, header: string[]][] = [
  ['README.md', 'zh-CN', ['用途', '来源', '许可']],
  ['README.en-US.md', 'en-US', ['Use', 'Source', 'License']],
  ['README.ja-JP.md', 'ja-JP', ['用途', '出典', 'ライセンス']],
]

function dataSourcesNotice(): string {
  return [
    '# Data source notice / 数据来源声明',
    '',
    'Hanji 的程序代码、界面实现与项目原创文档采用 MIT 许可；除另有注明外，Hanji 原创的数据库结构、数据选择与编排及原创元数据采用 CC BY 4.0 许可。来源数据及其派生字段仍须遵守下列各自条款，Hanji 的许可不覆盖本项目无权再授权的内容。转换方式与语料口径记录在每项备注中。',
    '',
    ...SOURCES.flatMap((source) => [
      `## ${source.name}`,
      '',
      `- 用途：${source.use['zh-CN']}`,
      `- 来源：${source.homepage}`,
      `- 许可：${source.license} (${source.licenseUrl})`,
      ...(source.note ? [`- 备注：${source.note['zh-CN']}`] : []),
      '',
    ]),
  ].join('\n')
}

function sourcesTable(locale: Locale, header: string[]): string {
  return [
    `| ${header.join(' | ')} |`,
    '| --- | --- | --- |',
    ...SOURCES.map((source) => {
      const name = source.localizedName?.[locale] ?? source.name
      const license = source.localizedLicense?.[locale] ?? source.license
      return `| ${source.use[locale]} | [${name}](${source.homepage}) | [${license}](${source.licenseUrl}) |`
    }),
  ].join('\n')
}

async function updateReadme(
  file: string,
  locale: Locale,
  header: string[],
): Promise<void> {
  const path = join(ROOT, file)
  const readme = (await readFile(path, 'utf8')).replace(
    /<!-- sources:start -->[\s\S]*?<!-- sources:end -->/,
    `<!-- sources:start -->\n${sourcesTable(locale, header)}\n<!-- sources:end -->`,
  )
  await writeFile(
    path,
    await format(readme, { ...(await resolveConfig(path)), filepath: path }),
  )
}

export async function buildNotices(): Promise<void> {
  await mkdir(NOTICES_DIR, { recursive: true })
  await Promise.all([
    writeFile(join(NOTICES_DIR, 'data-sources.md'), dataSourcesNotice()),
    ...READMES.map((readme) => updateReadme(...readme)),
  ])
}
