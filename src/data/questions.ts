import type { Question } from './types'
import { collectModules } from './content'
import { parseQuestion } from './validate'

// 内置题库在构建时打包进来。这里只放原创题；真题由用户在"内容管理"里导入，保存在浏览器本地。
const questionModules = import.meta.glob<unknown>('/content/questions/*/*.json', {
  eager: true,
  import: 'default',
})

/** 内置题库（原创题），按题目 id 排序 */
export const builtinQuestions: readonly Question[] = collectModules(questionModules, parseQuestion, '题目').sort(
  (a, b) => a.id.localeCompare(b.id),
)

export const builtinQuestionById: ReadonlyMap<string, Question> = new Map(
  builtinQuestions.map((q) => [q.id, q] as const),
)

/** 每个知识点下的内置题目数 */
export const builtinCountByKp: ReadonlyMap<string, number> = builtinQuestions.reduce((map, q) => {
  for (const kpId of q.knowledgePointIds) map.set(kpId, (map.get(kpId) ?? 0) + 1)
  return map
}, new Map<string, number>())
