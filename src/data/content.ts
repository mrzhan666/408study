import type { Chapter, KnowledgePoint, SubjectCode } from './types'
import { SUBJECTS } from './subjects'
import { parseChapter, parseKnowledgePoint } from './validate'
import {
  buildNeighbors,
  sortChapters,
  sortKnowledgePoints,
  type Neighbors,
} from '../lib/contentOrder'

// ── 构建时收集 content/ 目录 ─────────────────────────────────────────────
// import.meta.glob 在构建阶段把匹配到的文件打包进来：新增/修改/删除内容文件后重新构建即可生效。
// 章与知识点的 JSON 很小，直接打进主包，知识树首屏可用；讲解正文（Markdown）较大，按需加载。

const chapterModules = import.meta.glob<unknown>('/content/chapters/*.json', {
  eager: true,
  import: 'default',
})

const kpModules = import.meta.glob<unknown>('/content/knowledge/*/*.json', {
  eager: true,
  import: 'default',
})

const markdownLoaders = import.meta.glob<string>('/content/knowledge/*/*.md', {
  query: '?raw',
  import: 'default',
})

// ── 索引 ──────────────────────────────────────────────────────────────────

export interface ContentIndex {
  /** 全部章节，已排序 */
  chapters: Chapter[]
  /** 全部知识点，已按阅读顺序排序 */
  knowledgePoints: KnowledgePoint[]
  chapterById: ReadonlyMap<string, Chapter>
  kpById: ReadonlyMap<string, KnowledgePoint>
  kpsByChapter: ReadonlyMap<string, KnowledgePoint[]>
  chaptersBySubject: Record<SubjectCode, Chapter[]>
  /** 每个知识点的上一篇 / 下一篇 */
  neighbors: ReadonlyMap<string, Neighbors>
}

/** 由原始章节、知识点列表构建索引（纯函数，便于测试） */
export function buildContentIndex(
  rawChapters: readonly Chapter[],
  rawKps: readonly KnowledgePoint[],
): ContentIndex {
  const chapters = sortChapters(rawChapters)
  const chapterById = new Map(chapters.map((c) => [c.id, c]))
  // 只保留章确实存在的知识点，避免知识树出现孤儿节点
  const kps = sortKnowledgePoints(
    rawKps.filter((kp) => chapterById.has(kp.chapterId)),
    new Map(chapters.map((c) => [c.id, c.order] as const)),
  )
  const kpById = new Map(kps.map((kp) => [kp.id, kp]))
  const kpsByChapter = new Map<string, KnowledgePoint[]>()
  for (const kp of kps) {
    const list = kpsByChapter.get(kp.chapterId)
    if (list) list.push(kp)
    else kpsByChapter.set(kp.chapterId, [kp])
  }
  const chaptersBySubject = Object.fromEntries(
    SUBJECTS.map((s) => [s.code, chapters.filter((c) => c.subject === s.code)]),
  ) as Record<SubjectCode, Chapter[]>

  return {
    chapters,
    knowledgePoints: kps,
    chapterById,
    kpById,
    kpsByChapter,
    chaptersBySubject,
    neighbors: buildNeighbors(kps.map((kp) => kp.id)),
  }
}

/** 把 import.meta.glob 收集到的模块逐个校验并去重（题目库等其它内容目录也用它） */
export function collectModules<T extends { id: string }>(
  modules: Record<string, unknown>,
  parse: (raw: unknown) => T | null,
  label: string,
): T[] {
  const result: T[] = []
  const seen = new Set<string>()
  for (const [path, raw] of Object.entries(modules)) {
    const parsed = parse(raw)
    if (!parsed) {
      console.warn(`[content] ${label}文件格式不正确，已忽略：${path}`)
      continue
    }
    if (seen.has(parsed.id)) {
      console.warn(`[content] ${label} id 重复，已忽略后一个：${path}（${parsed.id}）`)
      continue
    }
    seen.add(parsed.id)
    result.push(parsed)
  }
  return result
}

function loadAll(): ContentIndex {
  const chapters = collectModules(chapterModules, parseChapter, '章节')
  const kps = collectModules(kpModules, parseKnowledgePoint, '知识点')
  return buildContentIndex(chapters, kps)
}

/** 全站唯一的内容索引（模块加载时构建一次） */
export const content: ContentIndex = loadAll()

// ── 查询与加载 ────────────────────────────────────────────────────────────

export function getKp(id: string | null | undefined): KnowledgePoint | null {
  if (!id) return null
  return content.kpById.get(id) ?? null
}

/** 知识点页的路由 */
export function kpPath(id: string): string {
  return `/learn/${id}`
}

function loaderKey(kp: KnowledgePoint): string {
  return `/${kp.content}`
}

/** 该知识点是否已编写讲解 */
export function hasKpContent(id: string): boolean {
  const kp = getKp(id)
  return kp ? loaderKey(kp) in markdownLoaders : false
}

/** 按需加载讲解正文；尚未编写时返回 null */
export function loadKpContent(id: string): Promise<string | null> {
  const kp = getKp(id)
  if (!kp) return Promise.resolve(null)
  const loader = markdownLoaders[loaderKey(kp)]
  return loader ? loader() : Promise.resolve(null)
}

/**
 * 某个科目"继续学习"应该打开的知识点：
 * 上次读到的就在这个科目里 → 还是它；否则 → 该科目第一篇已编写讲解的知识点；都没有 → 该科目第一个知识点。
 */
export function nextKpToStudy(subject: SubjectCode, lastKpId: string | null): KnowledgePoint | null {
  const kps = content.knowledgePoints.filter((kp) => kp.subject === subject)
  if (kps.length === 0) return null
  if (lastKpId) {
    const last = kps.find((kp) => kp.id === lastKpId)
    if (last) return last
  }
  return kps.find((kp) => loaderKey(kp) in markdownLoaders) ?? kps[0]
}
