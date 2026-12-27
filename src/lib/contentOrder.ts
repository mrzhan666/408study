import type { Chapter, KnowledgePoint, SubjectCode } from '../data/types'
import { SUBJECTS } from '../data/subjects'

/** 科目的先后顺序（也是考试中的出题顺序） */
const SUBJECT_RANK: Record<SubjectCode, number> = Object.fromEntries(
  SUBJECTS.map((s, i) => [s.code, i]),
) as Record<SubjectCode, number>

const KP_ID = /^(DS|CO|OS|CN)-(\d{2})\.(\d{1,2})$/

/** 解析知识点 id（如 DS-03.2） */
export function parseKpId(id: string): { subject: SubjectCode; chapterId: string; order: number } | null {
  const m = KP_ID.exec(id)
  if (!m) return null
  return {
    subject: m[1] as SubjectCode,
    chapterId: `${m[1]}-${m[2]}`,
    order: Number(m[3]),
  }
}

/**
 * 知识点 id → 讲解文件路径。
 * DS-03.2 → content/knowledge/DS/DS-03-02.md（序号补足两位，与 content/ 下的文件命名一致）
 */
export function kpIdToContentPath(id: string): string | null {
  const parsed = parseKpId(id)
  if (!parsed) return null
  const no = String(parsed.order).padStart(2, '0')
  return `content/knowledge/${parsed.subject}/${parsed.chapterId}-${no}.md`
}

/** 讲解文件路径 → 知识点 id（kpIdToContentPath 的逆运算），格式不符返回 null */
export function contentPathToKpId(path: string): string | null {
  const m = /(?:^|\/)(DS|CO|OS|CN)-(\d{2})-(\d{2})\.md$/.exec(path)
  if (!m) return null
  return `${m[1]}-${m[2]}.${Number(m[3])}`
}

/** 章节按"科目顺序 → 章 order"排序（返回新数组） */
export function sortChapters(chapters: readonly Chapter[]): Chapter[] {
  return [...chapters].sort(
    (a, b) => SUBJECT_RANK[a.subject] - SUBJECT_RANK[b.subject] || a.order - b.order,
  )
}

/**
 * 知识点按阅读顺序排序：科目 → 章 → 知识点序号（返回新数组）。
 * 章的先后取 chapterOrder（章 order），没有记录时退回用章 id 中的章号。
 */
export function sortKnowledgePoints(
  kps: readonly KnowledgePoint[],
  chapterOrder: ReadonlyMap<string, number>,
): KnowledgePoint[] {
  const rank = (kp: KnowledgePoint): number => {
    const parsed = parseKpId(kp.id)
    if (!parsed) return Number.MAX_SAFE_INTEGER
    const chapterNo = Number(parsed.chapterId.split('-')[1])
    const chapter = chapterOrder.get(parsed.chapterId) ?? chapterNo
    return SUBJECT_RANK[parsed.subject] * 1_000_000 + chapter * 1_000 + parsed.order
  }
  return [...kps].sort((a, b) => rank(a) - rank(b))
}

export interface Neighbors {
  prev: string | null
  next: string | null
}

/** 在有序 id 列表中找出某个 id 的上一个和下一个 */
export function getNeighbors(orderedIds: readonly string[], id: string): Neighbors {
  const i = orderedIds.indexOf(id)
  if (i < 0) return { prev: null, next: null }
  return {
    prev: i > 0 ? orderedIds[i - 1] : null,
    next: i < orderedIds.length - 1 ? orderedIds[i + 1] : null,
  }
}

/** 一次性算出全部 id 的上一个/下一个，避免每页重复查找 */
export function buildNeighbors(orderedIds: readonly string[]): ReadonlyMap<string, Neighbors> {
  const map = new Map<string, Neighbors>()
  orderedIds.forEach((id, i) => {
    map.set(id, {
      prev: i > 0 ? orderedIds[i - 1] : null,
      next: i < orderedIds.length - 1 ? orderedIds[i + 1] : null,
    })
  })
  return map
}
