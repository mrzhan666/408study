import { useLiveQuery } from 'dexie-react-hooks'
import { db, type ExamDetail, type ExamResult, type SelfRating } from './schema'
import { deleteSynced, putSynced } from './synced'
import { EXAM_DRAFT_PREFIX, examDraftKey, parseExamDraft, type ExamDraft } from '../lib/exam'

/**
 * 模考成绩（保存在浏览器本地，随备份导出）与进行中的模考草稿（只存在本机的 localStorage）。
 */

// ── 成绩 ─────────────────────────────────────────────────────────────────

/** 全部模考成绩，新的在前（响应式） */
export function useExamResults(): ExamResult[] | undefined {
  return useLiveQuery(() => db.examResults.orderBy('finishedAt').reverse().toArray(), [], undefined)
}

export async function saveExamResult(result: Omit<ExamResult, 'updatedAt'>): Promise<void> {
  await putSynced(db.examResults, result)
}

/** 综合题自评有变化时更新成绩 */
export async function updateExamResult(id: string, detail: ExamDetail, totalScore: number): Promise<void> {
  const existing = await db.examResults.get(id)
  if (!existing) return
  await putSynced(db.examResults, { ...existing, detail, totalScore })
}

/**
 * 合并写入一个小问的自评。
 * 必须在事务里读最新记录再改：连续快速点击多个小问时，如果都基于同一份旧数据整体覆盖，
 * 后写的会把先写的评掉。totalScore 由页面在"完成评分"时统一写入。
 */
export async function mergeExamRating(id: string, questionId: string, label: string, rating: SelfRating): Promise<void> {
  await db.transaction('rw', db.examResults, async () => {
    const existing = await db.examResults.get(id)
    if (!existing) return
    const ratings = {
      ...existing.detail.ratings,
      [questionId]: { ...(existing.detail.ratings[questionId] ?? {}), [label]: rating },
    }
    await putSynced(db.examResults, { ...existing, detail: { ...existing.detail, ratings } })
  })
}

/** 读取一条成绩记录（非响应式）：完成评分前用它拿最新的自评，避免响应式数据还没刷新 */
export async function getExamResult(id: string): Promise<ExamResult | undefined> {
  return db.examResults.get(id)
}

export async function deleteExamResult(id: string): Promise<void> {
  await deleteSynced(db.examResults, id)
}

// ── 草稿 ─────────────────────────────────────────────────────────────────

/** 读取某份试卷进行中的模考；没有或已损坏时为 null */
export function loadExamDraft(paperId: string): ExamDraft | null {
  try {
    return parseExamDraft(localStorage.getItem(examDraftKey(paperId)))
  } catch {
    return null
  }
}

export function saveExamDraft(draft: ExamDraft): void {
  try {
    localStorage.setItem(examDraftKey(draft.paperId), JSON.stringify(draft))
  } catch {
    // 存储满了或被禁用：模考仍可继续，只是刷新后不能恢复
  }
}

export function clearExamDraft(paperId: string): void {
  try {
    localStorage.removeItem(examDraftKey(paperId))
  } catch {
    // 忽略
  }
}

/** 所有进行中的模考对应的试卷 id */
export function examDraftPaperIds(): string[] {
  const ids: string[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith(EXAM_DRAFT_PREFIX)) ids.push(key.slice(EXAM_DRAFT_PREFIX.length))
    }
  } catch {
    return []
  }
  return ids
}
