import type { Paper } from './types'
import { collectModules } from './content'
import { parsePaper } from './validate'

// 内置试卷在构建时打包进来，全部由原创题组成；真题试卷由用户在"内容管理"里导入，保存在浏览器本地。
const paperModules = import.meta.glob<unknown>('/content/papers/*.json', {
  eager: true,
  import: 'default',
})

/** 内置试卷（原创题组成），按试卷 id 排序 */
export const builtinPapers: readonly Paper[] = collectModules(paperModules, parsePaper, '试卷').sort((a, b) =>
  a.id.localeCompare(b.id, 'en', { numeric: true }),
)

export const builtinPaperById: ReadonlyMap<string, Paper> = new Map(builtinPapers.map((p) => [p.id, p] as const))
