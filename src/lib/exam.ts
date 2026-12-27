import type { ExamAnswer, SelfRating } from '../db/schema'
import type { Paper, PaperSection, Question, QuestionType, SubjectCode } from '../data/types'
import { gradeChoice, gradeComprehensive, shuffle } from './practice'

/**
 * 模考相关的纯函数：试卷导入文本的解析、试卷概况、判分与成绩统计、快速组卷。
 * 不涉及界面和数据库，便于单元测试。
 */

// ── 试卷导入文本 ─────────────────────────────────────────────────────────

export interface ParsedPaperImport {
  /** 试卷信息（去掉 questions 之后的对象），还没有校验 */
  meta: Record<string, unknown> | null
  /** 随试卷一起导入的题目；为 null 表示这份试卷引用的是题库里已有的题目 */
  questions: unknown[] | null
  error: string | null
}

/**
 * 解析"导入试卷"的文本。接受两种写法：
 * - 试卷 + 题目：{ "paper": { … }, "questions": [ … ] }，或者把试卷字段和 questions 写在同一个对象里。
 *   题目按数组顺序排列，各部分按题型自动划分；
 * - 只有试卷：{ id, name, year, durationMinutes, totalScore, sections: [ … ] }，引用题库里已有的题目。
 */
export function parsePaperImport(text: string): ParsedPaperImport {
  const trimmed = text.trim()
  const fail = (why: string): ParsedPaperImport => ({ meta: null, questions: null, error: why })
  if (trimmed === '') return fail('请先粘贴试卷内容')

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch (error) {
    return fail(`不是合法的 JSON（${(error as Error).message}）`)
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fail('内容应该是试卷对象')

  const record = parsed as Record<string, unknown>
  const inner = record.paper
  if (inner !== undefined) {
    if (!inner || typeof inner !== 'object' || Array.isArray(inner)) return fail('paper 字段应该是试卷对象')
    if (record.questions !== undefined && !Array.isArray(record.questions)) return fail('questions 字段应该是题目数组')
    return { meta: inner as Record<string, unknown>, questions: Array.isArray(record.questions) ? record.questions : [], error: null }
  }
  if (Array.isArray(record.questions)) {
    const { questions, ...meta } = record
    return { meta, questions, error: null }
  }
  if ('questions' in record) return fail('questions 字段应该是题目数组')
  return { meta: record, questions: null, error: null }
}

// ── 试卷概况 ─────────────────────────────────────────────────────────────

/** 按题目顺序和题型划分部分：连续的同类型题目为一部分 */
export function buildSections(questions: readonly Pick<Question, 'id' | 'type'>[]): PaperSection[] {
  const sections: PaperSection[] = []
  for (const question of questions) {
    const last = sections[sections.length - 1]
    if (last && last.type === question.type) last.questionIds.push(question.id)
    else sections.push({ type: question.type, questionIds: [question.id] })
  }
  return sections
}

/** 试卷里全部题目 id（按题号顺序） */
export function paperQuestionIds(paper: Paper): string[] {
  return paper.sections.flatMap((section) => section.questionIds)
}

/** 题目 id → 题号（从 1 起） */
export function paperNumbering(paper: Paper): Map<string, number> {
  const numbering = new Map<string, number>()
  paperQuestionIds(paper).forEach((id, index) => numbering.set(id, index + 1))
  return numbering
}

const SUBJECTS: readonly SubjectCode[] = ['DS', 'CO', 'OS', 'CN']
const TYPES: readonly QuestionType[] = ['single_choice', 'comprehensive']

export interface PaperSummary {
  /** 能找到的题目，按题号顺序 */
  questions: Question[]
  /** 题库里找不到的题目 id */
  missing: string[]
  byType: Record<QuestionType, { count: number; score: number }>
  bySubject: Record<SubjectCode, { count: number; score: number }>
  /** 各题分数之和 */
  totalScore: number
}

/** 一份试卷在当前题库里的概况 */
export function summarizePaper(paper: Paper, byId: ReadonlyMap<string, Question>): PaperSummary {
  const questions: Question[] = []
  const missing: string[] = []
  const byType = Object.fromEntries(TYPES.map((type) => [type, { count: 0, score: 0 }])) as PaperSummary['byType']
  const bySubject = Object.fromEntries(SUBJECTS.map((subject) => [subject, { count: 0, score: 0 }])) as PaperSummary['bySubject']
  let totalScore = 0
  for (const id of paperQuestionIds(paper)) {
    const question = byId.get(id)
    if (!question) {
      missing.push(id)
      continue
    }
    questions.push(question)
    byType[question.type].count += 1
    byType[question.type].score += question.score
    bySubject[question.subject].count += 1
    bySubject[question.subject].score += question.score
    totalScore += question.score
  }
  return { questions, missing, byType, bySubject, totalScore }
}

const SECTION_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八']

/** 部分的标题，如"一、单项选择题（第 1–40 题，每题 2 分，共 80 分）" */
export function sectionTitle(index: number, section: PaperSection, questions: readonly Question[], firstNumber: number): string {
  const numeral = SECTION_NUMERALS[index] ?? String(index + 1)
  const name = section.type === 'single_choice' ? '单项选择题' : '综合应用题'
  if (questions.length === 0) return `${numeral}、${name}`
  const last = firstNumber + questions.length - 1
  const range = questions.length === 1 ? `第 ${firstNumber} 题` : `第 ${firstNumber}–${last} 题`
  const scores = new Set(questions.map((q) => q.score))
  const score = questions.length > 1 && scores.size === 1 ? `每题 ${[...scores][0]} 分` : `共 ${questions.reduce((sum, q) => sum + q.score, 0)} 分`
  return `${numeral}、${name}（${range}，${score}）`
}

// ── 模考作答与判分 ───────────────────────────────────────────────────────

/** 是否作答了：单选题选了选项，综合题写了文字 */
export function isAnswered(answer: ExamAnswer | undefined): boolean {
  if (!answer) return false
  return answer.chosen !== null || (answer.text !== null && answer.text.trim() !== '')
}

export interface ExamQuestionResult {
  questionId: string
  type: QuestionType
  score: number
  maxScore: number
  /** 综合题自评之后才为 true；单选题总是 true */
  graded: boolean
  /** 答对：单选题选对；综合题得分率达到 60% */
  correct: boolean
  answered: boolean
}

export interface ExamScoreBand {
  score: number
  max: number
  count: number
  correct: number
}

export interface ExamEvaluation {
  questions: ExamQuestionResult[]
  /** 已判分的题目得分之和（待自评的综合题按 0 计） */
  total: number
  max: number
  /** 待自评的综合题数 */
  pending: number
  answered: number
  bySection: (ExamScoreBand & { type: QuestionType })[]
  bySubject: Record<SubjectCode, ExamScoreBand>
}

/** 根据作答与自评计算一场模考的成绩。题目以题库里的为准；已被删除的题目不计入 */
export function evaluateExam(paper: Paper, answers: Readonly<Record<string, ExamAnswer | undefined>>, ratings: Readonly<Record<string, Readonly<Record<string, SelfRating | undefined>> | undefined>>, byId: ReadonlyMap<string, Question>): ExamEvaluation {
  const questions: ExamQuestionResult[] = []
  const bySubject = Object.fromEntries(SUBJECTS.map((subject) => [subject, { score: 0, max: 0, count: 0, correct: 0 }])) as ExamEvaluation['bySubject']
  let total = 0
  let max = 0
  let pending = 0
  let answered = 0
  const bySection: ExamEvaluation['bySection'] = []

  paper.sections.forEach((section) => {
    const band = { type: section.type, score: 0, max: 0, count: 0, correct: 0 }
    for (const questionId of section.questionIds) {
      const question = byId.get(questionId)
      if (!question) continue
      const answer = answers[questionId]
      let result: ExamQuestionResult
      if (question.type === 'single_choice') {
        const graded = gradeChoice(question, answer?.chosen ?? null)
        result = { questionId, type: question.type, score: graded.score, maxScore: question.score, graded: true, correct: graded.isCorrect, answered: answer?.chosen != null }
      } else {
        const grade = gradeComprehensive(question, ratings[questionId] ?? {})
        const score = grade?.score ?? 0
        result = {
          questionId,
          type: question.type,
          score,
          maxScore: question.score,
          graded: grade !== null,
          correct: grade !== null && grade.passed,
          answered: isAnswered(answer),
        }
        if (grade === null) pending += 1
      }
      questions.push(result)
      total += result.score
      max += result.maxScore
      if (result.answered) answered += 1
      band.score += result.score
      band.max += result.maxScore
      band.count += 1
      if (result.correct) band.correct += 1
      const subject = bySubject[question.subject]
      subject.score += result.score
      subject.max += result.maxScore
      subject.count += 1
      if (result.correct) subject.correct += 1
    }
    if (band.count > 0) bySection.push(band)
  })
  return { questions, total, max, pending, answered, bySection, bySubject }
}

/** 综合题的整体自评：有任何一问"不会"就是不会，否则有"部分会"就是部分会 */
export function overallSelfRating(ratings: Readonly<Record<string, SelfRating | undefined>>): SelfRating | null {
  const values = Object.values(ratings)
  if (values.length === 0 || values.some((r) => !r)) return null
  if (values.includes('unknown')) return 'unknown'
  if (values.includes('partial')) return 'partial'
  return 'know'
}

// ── 快速组卷 ─────────────────────────────────────────────────────────────

export interface AdHocSpec {
  name: string
  subject: SubjectCode
  chapterIds: string[]
  /** 单选题题数 */
  singleCount: number
  /** 综合题题数 */
  comprehensiveCount: number
  durationMinutes: number
}

export interface AdHocResult {
  paper: Paper | null
  /** 这个范围内能抽到的题目数 */
  available: { single: number; comprehensive: number }
}

/** 某个科目（和章）范围内可抽的单选题、综合题数量 */
export function countAvailable(questions: readonly Question[], subject: SubjectCode, chapterIds: readonly string[]): AdHocResult['available'] {
  const inScope = questions.filter((q) => q.subject === subject && (chapterIds.length === 0 || chapterIds.includes(q.chapterId)))
  return {
    single: inScope.filter((q) => q.type === 'single_choice').length,
    comprehensive: inScope.filter((q) => q.type === 'comprehensive').length,
  }
}

/**
 * 快速组卷：从指定科目（和章）的题目里随机抽出若干单选题和综合题，组成一份只在本次模考中使用的试卷。
 * 题目不够时有多少抽多少；两种题型都抽不到时 paper 为 null。
 */
export function buildAdHocPaper(spec: AdHocSpec, questions: readonly Question[], random: () => number = Math.random): AdHocResult {
  const available = countAvailable(questions, spec.subject, spec.chapterIds)
  const inScope = questions.filter((q) => q.subject === spec.subject && (spec.chapterIds.length === 0 || spec.chapterIds.includes(q.chapterId)))
  const singles = shuffle(inScope.filter((q) => q.type === 'single_choice'), random).slice(0, Math.max(0, spec.singleCount))
  const comprehensives = shuffle(inScope.filter((q) => q.type === 'comprehensive'), random).slice(0, Math.max(0, spec.comprehensiveCount))
  const picked = [...singles, ...comprehensives]
  if (picked.length === 0) return { paper: null, available }
  return {
    paper: {
      id: `adhoc-${Date.now().toString(36)}-${Math.floor(random() * 1e6).toString(36)}`,
      name: spec.name,
      year: null,
      durationMinutes: spec.durationMinutes,
      totalScore: picked.reduce((sum, q) => sum + q.score, 0),
      sections: buildSections(picked),
    },
    available,
  }
}

// ── 模考草稿 ─────────────────────────────────────────────────────────────

/** 进行中的一场模考（存在本机，刷新或误关页面后可以继续） */
export interface ExamDraft {
  examId: string
  paperId: string
  startedAt: number
  answers: Record<string, ExamAnswer>
  /** 标记了"回头再看"的题目 id */
  flags: string[]
  /** 每道题停留的秒数（按题号顺序累计），交卷后写进作答记录 */
  timeSpent: Record<string, number>
  /** 试卷快照：快速组卷的试卷只存在于这里 */
  paper: Paper
}

export const EXAM_DRAFT_PREFIX = 'k408.examDraft.'

export function examDraftKey(paperId: string): string {
  return `${EXAM_DRAFT_PREFIX}${paperId}`
}

function isAnswerLike(value: unknown): value is ExamAnswer {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (record.chosen === null || typeof record.chosen === 'string') && (record.text === null || typeof record.text === 'string')
}

function positiveNumbers(value: unknown): Record<string, number> {
  const result: Record<string, number> = {}
  if (value && typeof value === 'object') {
    for (const [id, n] of Object.entries(value)) {
      if (typeof n === 'number' && n >= 0) result[id] = n
    }
  }
  return result
}

/** 解析草稿文本；结构不对就当没有 */
export function parseExamDraft(raw: string | null): ExamDraft | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Record<string, unknown>
    if (typeof value.examId !== 'string' || typeof value.paperId !== 'string' || typeof value.startedAt !== 'number') return null
    if (!Array.isArray(value.flags) || !value.flags.every((f) => typeof f === 'string')) return null
    const paper = value.paper
    if (!paper || typeof paper !== 'object' || !Array.isArray((paper as Paper).sections)) return null
    const answers: Record<string, ExamAnswer> = {}
    if (value.answers && typeof value.answers === 'object') {
      for (const [id, answer] of Object.entries(value.answers)) {
        if (isAnswerLike(answer)) answers[id] = { chosen: answer.chosen, text: answer.text }
      }
    }
    return {
      examId: value.examId,
      paperId: value.paperId,
      startedAt: value.startedAt,
      answers,
      flags: value.flags,
      timeSpent: positiveNumbers(value.timeSpent),
      paper: paper as Paper,
    }
  } catch {
    return null
  }
}

/** 新的一场模考 */
export function createExamDraft(paper: Paper, now: number = Date.now(), id: string = ''): ExamDraft {
  return { examId: id || `X-${now.toString(36)}`, paperId: paper.id, startedAt: now, answers: {}, flags: [], timeSpent: {}, paper }
}

/** 模考剩余时间（毫秒）；已经超时为负数。显示时用 formatDuration(Math.ceil(remainingMs / 1000)) */
export function remainingMs(draft: Pick<ExamDraft, 'startedAt' | 'paper'>, now: number): number {
  return draft.startedAt + draft.paper.durationMinutes * 60_000 - now
}

/** 一场模考的用时（秒），不超过限时 */
export function examDurationSec(draft: Pick<ExamDraft, 'startedAt' | 'paper'>, finishedAt: number): number {
  const limit = draft.paper.durationMinutes * 60
  return Math.max(0, Math.min(limit, Math.round((finishedAt - draft.startedAt) / 1000)))
}
