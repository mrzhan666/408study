import type { Chapter, Importance, KnowledgePoint } from './types'
import { isSubjectCode } from './subjects'

/**
 * 对 content/ 下 JSON 的运行时校验（类型守卫）。
 * JSON 是手工维护的，类型系统管不到，这里把不合法的文件挡在门外并给出可读的提示。
 * 开发时另可用 `npm run validate:content` 做更完整的检查。
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

function isImportance(value: unknown): value is Importance {
  return value === 'high' || value === 'medium' || value === 'low'
}

const CHAPTER_ID = /^[A-Z]{2}-\d{2}$/

export function parseChapter(raw: unknown): Chapter | null {
  if (!isRecord(raw)) return null
  const { id, subject, name, order } = raw
  if (typeof id !== 'string' || !CHAPTER_ID.test(id)) return null
  if (!isSubjectCode(subject) || !id.startsWith(`${subject}-`)) return null
  if (typeof name !== 'string' || name.trim() === '') return null
  if (!isPositiveInt(order)) return null
  return { id, subject, name, order }
}

export function parseKnowledgePoint(raw: unknown): KnowledgePoint | null {
  if (!isRecord(raw)) return null
  const { id, subject, chapterId, name, summary, order, importance, content } = raw
  if (typeof id !== 'string') return null
  if (!isSubjectCode(subject)) return null
  // 知识点 id 必须是 chapterId + "." + 序号，并且章与知识点要属于同一个科目
  if (typeof chapterId !== 'string' || !id.startsWith(`${chapterId}.`)) return null
  if (!chapterId.startsWith(`${subject}-`)) return null
  // id 里的序号必须与 order 字段一致
  if (Number(id.slice(chapterId.length + 1)) !== order) return null
  if (typeof name !== 'string' || name.trim() === '') return null
  if (summary !== undefined && typeof summary !== 'string') return null
  if (!isPositiveInt(order)) return null
  if (!isImportance(importance)) return null
  if (typeof content !== 'string' || !content.startsWith('content/knowledge/')) return null
  return {
    id,
    subject,
    chapterId,
    name,
    summary: typeof summary === 'string' ? summary : undefined,
    order,
    importance,
    content,
  }
}
