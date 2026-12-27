import type {
  Chapter,
  CheatEntry,
  ComprehensiveQuestion,
  Difficulty,
  Flashcard,
  Importance,
  KnowledgePoint,
  Paper,
  PaperSection,
  Question,
  QuestionOption,
  QuestionSource,
  QuestionType,
  SingleChoiceQuestion,
  SubQuestion,
  SubjectCode,
} from './types'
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

// ── 题目 ──────────────────────────────────────────────────────────────────

export function isQuestionType(value: unknown): value is QuestionType {
  return value === 'single_choice' || value === 'comprehensive'
}

export function isQuestionSource(value: unknown): value is QuestionSource {
  return value === 'original' || value === 'exam' || value === 'user'
}

export function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isNonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/** 题目 id：字母或数字开头，之后可以是字母、数字、点、下划线、短横线，最长 64 位 */
const QUESTION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

/**
 * 题目引用的上下文：章、知识点是否存在、属于哪个科目。
 * 传入时会检查引用是否存在且与题目同科；不传时只检查格式（内置题库的引用由校验脚本和测试另外检查）。
 */
export interface QuestionRefContext {
  chapterSubject(chapterId: string): SubjectCode | undefined
  kpSubject(kpId: string): SubjectCode | undefined
}

export interface QuestionValidation {
  question: Question | null
  /** 用中文写的错误说明，可直接展示给用户 */
  errors: string[]
}

const OPTION_KEYS = 'ABCDEFGH'

/**
 * 校验一道题目，同时兼容几种常见的粘贴写法：
 * - `options` 写成对象 {"A": "…", "B": "…"} 时转成数组；
 * - 单选题的 `answer` 写成下标 0–3 时转成字母；
 * - `type` 缺省时按有无 `options` / `subQuestions` 推断；
 * - `tags` 缺省为 []，`verified` 缺省为 true，非真题的 `year` 置为 null。
 * 有任何不合法的地方时 question 为 null，errors 里逐条说明。
 */
export function validateQuestion(raw: unknown, ctx?: QuestionRefContext): QuestionValidation {
  if (!isRecord(raw)) return { question: null, errors: ['题目必须是一个 JSON 对象'] }

  const errors: string[] = []
  const fail = (field: string, message: string) => errors.push(`${field}：${message}`)

  let options: unknown = raw.options
  if (isRecord(options)) options = Object.entries(options).map(([key, text]) => ({ key, text }))
  let answer: unknown = raw.answer
  if (
    typeof answer === 'number' &&
    Number.isInteger(answer) &&
    Array.isArray(options) &&
    answer >= 0 &&
    answer < OPTION_KEYS.length
  ) {
    answer = OPTION_KEYS[answer]
  }
  const type: unknown = raw.type ?? (raw.options !== undefined ? 'single_choice' : raw.subQuestions !== undefined ? 'comprehensive' : null)

  // ── 公共字段 ──
  let id = ''
  if (typeof raw.id !== 'string' || !QUESTION_ID.test(raw.id)) fail('id', '必填，以字母或数字开头，只能包含字母、数字、点、下划线、短横线')
  else id = raw.id

  let subject: SubjectCode | null = null
  if (!isSubjectCode(raw.subject)) fail('subject', '必须是 DS、CO、OS、CN 之一')
  else subject = raw.subject

  let chapterId = ''
  if (typeof raw.chapterId !== 'string' || !CHAPTER_ID.test(raw.chapterId)) {
    fail('chapterId', '格式应为"科目代码-两位章号"，如 DS-03')
  } else if (subject && !raw.chapterId.startsWith(`${subject}-`)) {
    fail('chapterId', `${raw.chapterId} 与科目 ${subject} 不属于同一科`)
  } else if (ctx && subject && ctx.chapterSubject(raw.chapterId) !== subject) {
    fail('chapterId', `章节 ${raw.chapterId} 不存在`)
  } else chapterId = raw.chapterId

  let knowledgePointIds: string[] = []
  const rawKpIds = raw.knowledgePointIds
  if (!isStringArray(rawKpIds) || rawKpIds.length === 0) {
    fail('knowledgePointIds', '必须是非空的字符串数组')
  } else {
    for (const kpId of rawKpIds) {
      if (subject && !kpId.startsWith(`${subject}-`)) fail('knowledgePointIds', `${kpId} 与科目 ${subject} 不属于同一科`)
      else if (ctx && subject && ctx.kpSubject(kpId) !== subject) fail('knowledgePointIds', `知识点 ${kpId} 不存在`)
    }
    knowledgePointIds = [...new Set(rawKpIds)]
  }

  if (!isQuestionType(type)) fail('type', '必须是 single_choice（单选题）或 comprehensive（综合题）')
  if (!isDifficulty(raw.difficulty)) fail('difficulty', '必须是 1–5 的整数')
  if (!isQuestionSource(raw.source)) fail('source', '必须是 original（原创）、exam（真题）或 user（手动录入）')

  const isExam = raw.source === 'exam'
  const rawYear = raw.year ?? null
  let year: number | null = null
  if (isExam && rawYear !== null && !(typeof rawYear === 'number' && Number.isInteger(rawYear) && rawYear >= 1990 && rawYear <= 2100)) {
    fail('year', '真题年份应为 1990–2100 的整数，不确定时填 null')
  } else if (isExam) year = rawYear as number | null

  if (!isNonEmpty(raw.stem)) fail('stem', '题干不能为空')
  if (!isNonEmpty(raw.analysis)) fail('analysis', '解析不能为空')

  const verified = raw.verified ?? true
  if (typeof verified !== 'boolean') fail('verified', '应为 true（已核对）或 false（待校验）')

  const tags = raw.tags ?? []
  if (!isStringArray(tags)) fail('tags', '必须是字符串数组')

  // ── 按题型检查 ──
  let question: Question | null = null

  if (type === 'single_choice') {
    const score = raw.score ?? 2
    if (!(typeof score === 'number' && score > 0)) fail('score', '应为正数（408 单选题每题 2 分）')

    let parsedOptions: QuestionOption[] = []
    if (!Array.isArray(options) || options.length < 2) {
      fail('options', '单选题至少要有 2 个选项')
    } else {
      const keys = new Set<string>()
      options.forEach((option, index) => {
        if (!isRecord(option) || !isNonEmpty(option.key) || !isNonEmpty(option.text)) {
          fail('options', `第 ${index + 1} 个选项需要 key 和非空的 text`)
          return
        }
        if (keys.has(option.key)) {
          fail('options', `选项 key 重复：${option.key}`)
          return
        }
        keys.add(option.key)
        parsedOptions.push({ key: option.key, text: option.text })
      })
      if (typeof answer !== 'string' || !keys.has(answer)) {
        fail('answer', keys.size > 0 ? `必须是某个选项的 key（如 ${[...keys].slice(0, 4).join('、')}）` : 'answer 不合法')
      }
    }

    if (errors.length === 0 && subject && isDifficulty(raw.difficulty) && isQuestionSource(raw.source) && typeof score === 'number' && typeof answer === 'string') {
      const single: SingleChoiceQuestion = {
        id,
        subject,
        chapterId,
        knowledgePointIds,
        type: 'single_choice',
        difficulty: raw.difficulty,
        source: raw.source,
        year,
        stem: raw.stem as string,
        options: parsedOptions,
        answer,
        analysis: raw.analysis as string,
        score,
        verified: verified as boolean,
        tags: tags as string[],
      }
      question = single
    }
  } else if (type === 'comprehensive') {
    const subs = raw.subQuestions
    let parsedSubs: SubQuestion[] = []
    let sum = 0
    if (!Array.isArray(subs) || subs.length === 0) {
      fail('subQuestions', '综合题至少要有 1 个小问')
    } else {
      subs.forEach((sub, index) => {
        if (!isRecord(sub)) {
          fail('subQuestions', `第 ${index + 1} 小问不是对象`)
          return
        }
        const label = isNonEmpty(sub.label) ? sub.label : null
        const stem = isNonEmpty(sub.stem) ? sub.stem : null
        const score = typeof sub.score === 'number' && sub.score > 0 ? sub.score : null
        const answer = isNonEmpty(sub.answer) ? sub.answer : null
        const rawRubric = sub.rubric ?? []
        const rubric = isStringArray(rawRubric) ? rawRubric : null
        if (label === null) fail('subQuestions', `第 ${index + 1} 小问缺少 label（小问序号）`)
        if (stem === null) fail('subQuestions', `第 ${index + 1} 小问缺少 stem（小问题干）`)
        if (score === null) fail('subQuestions', `第 ${index + 1} 小问的 score 应为正数`)
        if (answer === null) fail('subQuestions', `第 ${index + 1} 小问缺少 answer（参考答案）`)
        if (rubric === null) fail('subQuestions', `第 ${index + 1} 小问的 rubric 应为字符串数组`)
        if (label !== null && stem !== null && score !== null && answer !== null && rubric !== null) {
          parsedSubs.push({ label, stem, score, answer, rubric })
          sum += score
        }
      })
    }

    const score = raw.score ?? sum
    if (!(typeof score === 'number' && score > 0)) fail('score', '应为正数')
    else if (parsedSubs.length > 0 && parsedSubs.length === (Array.isArray(subs) ? subs.length : -1) && score !== sum) {
      fail('score', `各小问分数之和为 ${sum}，与题目总分 ${score} 不一致`)
    }

    if (errors.length === 0 && subject && isDifficulty(raw.difficulty) && isQuestionSource(raw.source) && typeof score === 'number') {
      const comprehensive: ComprehensiveQuestion = {
        id,
        subject,
        chapterId,
        knowledgePointIds,
        type: 'comprehensive',
        difficulty: raw.difficulty,
        source: raw.source,
        year,
        stem: raw.stem as string,
        subQuestions: parsedSubs,
        analysis: raw.analysis as string,
        score,
        verified: verified as boolean,
        tags: tags as string[],
      }
      question = comprehensive
    }
  }

  return { question, errors }
}

/** 严格版：有任何不合法之处就返回 null（用于内置题库文件） */
export function parseQuestion(raw: unknown): Question | null {
  return validateQuestion(raw).question
}

// ── 试卷 ──────────────────────────────────────────────────────────────────

export interface PaperValidation {
  paper: Paper | null
  /** 用中文写的错误说明，可直接展示给用户 */
  errors: string[]
}

/**
 * 校验一份试卷，兼容几种写法：
 * - `year` 缺省为 null（非真题）；真题填年份，1990–2100 的整数；
 * - `durationMinutes` 缺省为 180；
 * - `totalScore` 缺省时取各题分数之和。
 * 传入 questionInfo（题目 id → 类型与分值）时会进一步检查：引用的题目存在、类型与所在部分一致、分数之和等于总分。
 */
export function validatePaper(raw: unknown, questionInfo?: ReadonlyMap<string, { type: QuestionType; score: number }>): PaperValidation {
  if (!isRecord(raw)) return { paper: null, errors: ['试卷必须是一个 JSON 对象'] }

  const errors: string[] = []
  const fail = (field: string, message: string) => errors.push(`${field}：${message}`)

  let id = ''
  if (typeof raw.id !== 'string' || !QUESTION_ID.test(raw.id)) fail('id', '必填，以字母或数字开头，只能包含字母、数字、点、下划线、短横线')
  else id = raw.id

  let name = ''
  if (!isNonEmpty(raw.name)) fail('name', '试卷名称不能为空')
  else name = raw.name

  let year: number | null = null
  if (raw.year !== undefined && raw.year !== null) {
    if (typeof raw.year === 'number' && Number.isInteger(raw.year) && raw.year >= 1990 && raw.year <= 2100) year = raw.year
    else fail('year', '真题年份应为 1990–2100 的整数，不是真题就填 null')
  }

  const duration = raw.durationMinutes ?? 180
  if (!(typeof duration === 'number' && Number.isInteger(duration) && duration > 0 && duration <= 600)) {
    fail('durationMinutes', '应为 1–600 的整数（分钟）')
  }

  // ── 各部分 ──
  const sections: PaperSection[] = []
  const seen = new Set<string>()
  let sum = 0
  if (!Array.isArray(raw.sections) || raw.sections.length === 0) {
    fail('sections', '试卷至少要有一个部分（单选题 / 综合题）')
  } else {
    raw.sections.forEach((section, index) => {
      if (!isRecord(section) || !isQuestionType(section.type)) {
        fail('sections', `第 ${index + 1} 个部分的 type 应为 single_choice 或 comprehensive`)
        return
      }
      if (!isStringArray(section.questionIds) || section.questionIds.length === 0) {
        fail('sections', `第 ${index + 1} 个部分的 questionIds 应为非空的题目 id 数组`)
        return
      }
      for (const questionId of section.questionIds) {
        if (seen.has(questionId)) {
          fail('sections', `题目重复出现：${questionId}`)
          continue
        }
        seen.add(questionId)
        const info = questionInfo?.get(questionId)
        if (questionInfo && !info) fail('sections', `题目不存在：${questionId}`)
        else if (info) {
          if (info.type !== section.type) fail('sections', `题目 ${questionId} 是${info.type === 'single_choice' ? '单选题' : '综合题'}，不能放在这个部分`)
          sum += info.score
        }
      }
      sections.push({ type: section.type, questionIds: [...section.questionIds] })
    })
  }

  // ── 总分 ──
  let totalScore = 0
  if (raw.totalScore === undefined) {
    if (questionInfo) totalScore = sum
    else fail('totalScore', '请填写试卷总分')
  } else if (!(typeof raw.totalScore === 'number' && raw.totalScore > 0)) {
    fail('totalScore', '应为正数')
  } else {
    totalScore = raw.totalScore
    if (questionInfo && errors.length === 0 && totalScore !== sum) fail('totalScore', `各题分数之和为 ${sum}，与总分 ${totalScore} 不一致`)
  }

  const paper: Paper | null =
    errors.length === 0 && typeof duration === 'number'
      ? { id, name, year, durationMinutes: duration, totalScore, sections }
      : null
  return { paper, errors }
}

/** 严格版：有任何不合法之处就返回 null（用于内置试卷文件） */
export function parsePaper(raw: unknown, questionInfo?: ReadonlyMap<string, { type: QuestionType; score: number }>): Paper | null {
  return validatePaper(raw, questionInfo).paper
}

// ── 速查条目与背诵卡片 ────────────────────────────────────────────────────

function isChapterIdOrNull(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && CHAPTER_ID.test(value))
}

/** 速查表条目 */
export function parseCheatEntry(raw: unknown): CheatEntry | null {
  if (!isRecord(raw)) return null
  const { id, subject, chapterId, knowledgePointIds, title, body, tags, order } = raw
  if (typeof id !== 'string' || !QUESTION_ID.test(id)) return null
  if (!isSubjectCode(subject)) return null
  if (!isChapterIdOrNull(chapterId)) return null
  if (chapterId && !chapterId.startsWith(`${subject}-`)) return null
  if (!isStringArray(knowledgePointIds)) return null
  if (knowledgePointIds.some((kp) => !kp.startsWith(`${subject}-`))) return null
  if (!isNonEmpty(title)) return null
  if (!isNonEmpty(body)) return null
  if (!isStringArray(tags)) return null
  if (!isPositiveInt(order)) return null
  return { id, subject, chapterId, knowledgePointIds, title, body, tags, order }
}

/** 背诵卡片 */
export function parseFlashcard(raw: unknown): Flashcard | null {
  if (!isRecord(raw)) return null
  const { id, subject, chapterId, knowledgePointIds, front, back, tags, order } = raw
  if (typeof id !== 'string' || !QUESTION_ID.test(id)) return null
  if (!isSubjectCode(subject)) return null
  if (!isChapterIdOrNull(chapterId)) return null
  if (chapterId && !chapterId.startsWith(`${subject}-`)) return null
  if (!isStringArray(knowledgePointIds)) return null
  if (knowledgePointIds.some((kp) => !kp.startsWith(`${subject}-`))) return null
  if (!isNonEmpty(front)) return null
  if (!isNonEmpty(back)) return null
  if (!isStringArray(tags)) return null
  if (!isPositiveInt(order)) return null
  return { id, subject, chapterId, knowledgePointIds, front, back, tags, order }
}
