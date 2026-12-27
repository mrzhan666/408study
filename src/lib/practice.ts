import type { AttemptRecord, SelfRating } from '../db/schema'
import type {
  ComprehensiveQuestion,
  Difficulty,
  Question,
  QuestionSource,
  QuestionType,
  SingleChoiceQuestion,
  SubjectCode,
} from '../data/types'

/**
 * 刷题相关的纯函数：作答统计、筛选、组卷、判分、标签文字。
 * 不涉及界面和数据库，便于单元测试。
 */

// ── 作答统计 ─────────────────────────────────────────────────────────────

export interface AttemptStats {
  /** 作答次数 */
  attempts: number
  correct: number
  wrong: number
  /** 最近一次是否做对；没有作答过为 null */
  lastCorrect: boolean | null
  /** 最近一次作答时间；没有作答过为 null */
  lastAt: number | null
}

function emptyStats(): AttemptStats {
  return { attempts: 0, correct: 0, wrong: 0, lastCorrect: null, lastAt: null }
}

/** 按题目汇总作答记录。"最近一次"以 attemptedAt 为准，时间相同时以数组中靠后的为准 */
export function summarizeAttempts(attempts: readonly AttemptRecord[]): Map<string, AttemptStats> {
  const map = new Map<string, AttemptStats>()
  for (const attempt of attempts) {
    const stats = map.get(attempt.questionId) ?? emptyStats()
    stats.attempts += 1
    if (attempt.isCorrect) stats.correct += 1
    else stats.wrong += 1
    if (stats.lastAt === null || attempt.attemptedAt >= stats.lastAt) {
      stats.lastAt = attempt.attemptedAt
      stats.lastCorrect = attempt.isCorrect
    }
    map.set(attempt.questionId, stats)
  }
  return map
}

/** 一次作答的得分率（0–1），用于计算知识点掌握度 */
export function attemptRatio(attempt: AttemptRecord, question: Question | undefined): number {
  const max = attempt.maxScore ?? question?.score ?? null
  if (typeof attempt.score === 'number' && max && max > 0) return Math.min(1, Math.max(0, attempt.score / max))
  if (attempt.isCorrect) return 1
  return attempt.selfRating === 'partial' ? 0.5 : 0
}

// ── 筛选与组卷 ───────────────────────────────────────────────────────────

/** all 全部 / fresh 没做过 / wrong 做错过 / done 做过 / favorite 已收藏 */
export type QuestionStatus = 'all' | 'fresh' | 'wrong' | 'done' | 'favorite'

export interface PracticeFilter {
  /** 为空的数组表示"不限" */
  subjects: SubjectCode[]
  chapterIds: string[]
  knowledgePointIds: string[]
  types: QuestionType[]
  sources: QuestionSource[]
  difficulties: Difficulty[]
  status: QuestionStatus
}

export const DEFAULT_PRACTICE_FILTER: PracticeFilter = {
  subjects: [],
  chapterIds: [],
  knowledgePointIds: [],
  types: [],
  sources: [],
  difficulties: [],
  status: 'all',
}

export function filterQuestions(
  questions: readonly Question[],
  filter: PracticeFilter,
  stats: ReadonlyMap<string, AttemptStats>,
  favorites: ReadonlySet<string>,
): Question[] {
  return questions.filter((q) => {
    if (filter.subjects.length > 0 && !filter.subjects.includes(q.subject)) return false
    if (filter.chapterIds.length > 0 && !filter.chapterIds.includes(q.chapterId)) return false
    if (filter.knowledgePointIds.length > 0 && !q.knowledgePointIds.some((id) => filter.knowledgePointIds.includes(id))) return false
    if (filter.types.length > 0 && !filter.types.includes(q.type)) return false
    if (filter.sources.length > 0 && !filter.sources.includes(q.source)) return false
    if (filter.difficulties.length > 0 && !filter.difficulties.includes(q.difficulty)) return false
    switch (filter.status) {
      case 'fresh': {
        const s = stats.get(q.id)
        return !s || s.attempts === 0
      }
      case 'wrong': {
        const s = stats.get(q.id)
        return !!s && s.wrong > 0
      }
      case 'done': {
        const s = stats.get(q.id)
        return !!s && s.attempts > 0
      }
      case 'favorite':
        return favorites.has(q.id)
      case 'all':
        return true
    }
  })
}

/** 题目的自然顺序：章 → 第一个知识点 → 题号。numeric 让 DS-02-010 排在 DS-02-009 之后 */
export function compareQuestions(a: Question, b: Question): number {
  return (
    a.chapterId.localeCompare(b.chapterId, 'en', { numeric: true }) ||
    (a.knowledgePointIds[0] ?? '').localeCompare(b.knowledgePointIds[0] ?? '', 'en', { numeric: true }) ||
    a.id.localeCompare(b.id, 'en', { numeric: true })
  )
}

export type SessionOrder = 'sequential' | 'random'

/** 从符合条件的题目中组出一份练习：先按自然顺序排列，随机时再打乱，最后截取题量 */
export function buildSession(
  questions: readonly Question[],
  order: SessionOrder,
  count: number | 'all',
  random: () => number = Math.random,
): Question[] {
  const sorted = [...questions].sort(compareQuestions)
  if (order === 'random') shuffle(sorted, random)
  return count === 'all' ? sorted : sorted.slice(0, count)
}

/** 原地打乱（Fisher–Yates） */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

// ── 判分 ─────────────────────────────────────────────────────────────────

/** 综合题的自评折算比例：会 = 满分，部分会 = 一半，不会 = 0 */
export const SELF_RATING_RATIO: Record<SelfRating, number> = { know: 1, partial: 0.5, unknown: 0 }
export const SELF_RATING_LABELS: Record<SelfRating, string> = { know: '会', partial: '部分会', unknown: '不会' }
export const SELF_RATING_ORDER: readonly SelfRating[] = ['know', 'partial', 'unknown']

/** 综合题得分率达到这个比例视为"通过"（记为做对） */
export const COMPREHENSIVE_PASS_RATIO = 0.6

export function gradeChoice(question: SingleChoiceQuestion, chosen: string | null): { isCorrect: boolean; score: number } {
  if (chosen === null) return { isCorrect: false, score: 0 }
  const isCorrect = chosen === question.answer
  return { isCorrect, score: isCorrect ? question.score : 0 }
}

/** 综合题按各小问的自评计算得分；还有小问没评时返回 null */
export function comprehensiveScore(
  question: ComprehensiveQuestion,
  ratings: Readonly<Record<string, SelfRating | undefined>>,
): number | null {
  let total = 0
  for (const sub of question.subQuestions) {
    const rating = ratings[sub.label]
    if (!rating) return null
    total += sub.score * SELF_RATING_RATIO[rating]
  }
  return Math.round(total * 100) / 100
}

export interface ComprehensiveGrade {
  score: number
  ratio: number
  passed: boolean
}

export function gradeComprehensive(
  question: ComprehensiveQuestion,
  ratings: Readonly<Record<string, SelfRating | undefined>>,
): ComprehensiveGrade | null {
  const score = comprehensiveScore(question, ratings)
  if (score === null) return null
  const ratio = question.score > 0 ? score / question.score : 0
  return { score, ratio, passed: ratio >= COMPREHENSIVE_PASS_RATIO }
}

// ── 标签文字 ─────────────────────────────────────────────────────────────

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  1: '简单',
  2: '较易',
  3: '中等',
  4: '较难',
  5: '困难',
}

export const TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: '单选题',
  comprehensive: '综合题',
}

export function sourceLabel(source: QuestionSource, year: number | null): string {
  if (source === 'exam') return year ? `${year} 年真题` : '真题'
  return source === 'original' ? '原创' : '我录入的'
}

/** 正确率（整数百分比）；没有作答时为 null */
export function accuracyPercent(correct: number, total: number): number | null {
  return total === 0 ? null : Math.round((correct / total) * 100)
}

// ── 题目 id 与导入文本 ───────────────────────────────────────────────────

/** 为用户导入或录入的题目生成 id，如 U-20261228-k3f9 */
export function generateQuestionId(now: Date = new Date(), random: () => number = Math.random): string {
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  let suffix = ''
  for (let i = 0; i < 4; i++) suffix += Math.floor(random() * 36).toString(36)
  return `U-${date}-${suffix}`
}

export interface ParsedImport {
  questions: unknown[]
  overrides: unknown[]
  /** 文本无法解析时的说明 */
  error: string | null
}

/**
 * 解析"粘贴导入"的文本。接受三种形式：
 * - 导出文件（带 questions、overrides 字段的对象）；
 * - 一个题目对象，或题目组成的数组；
 * - 每行一个题目对象的 JSON Lines。
 */
export function parseImportText(text: string): ParsedImport {
  const trimmed = text.trim()
  if (trimmed === '') return { questions: [], overrides: [], error: '请先粘贴题目内容' }

  const fail = (why: string): ParsedImport => ({ questions: [], overrides: [], error: why })

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch (error) {
    // 整体不是合法 JSON：按"每行一个对象"再试一次
    const lines = trimmed.split(/\r?\n/).filter((line) => line.trim() !== '')
    const items: unknown[] = []
    for (const [index, line] of lines.entries()) {
      try {
        items.push(JSON.parse(line))
      } catch {
        return fail(`不是合法的 JSON：第 ${index + 1} 行有语法错误（${(error as Error).message}）`)
      }
    }
    return { questions: items, overrides: [], error: null }
  }

  if (Array.isArray(parsed)) return { questions: parsed, overrides: [], error: null }
  if (parsed && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>
    if (Array.isArray(record.questions)) {
      return {
        questions: record.questions,
        overrides: Array.isArray(record.overrides) ? record.overrides : [],
        error: null,
      }
    }
    if ('questions' in record && !Array.isArray(record.questions)) {
      return fail('questions 字段应该是数组')
    }
    return { questions: [parsed], overrides: [], error: null }
  }
  return fail('内容应该是题目对象或题目数组')
}
