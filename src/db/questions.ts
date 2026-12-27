import { useLiveQuery } from 'dexie-react-hooks'
import { db, type ErrorReport, type QuestionOverride, type UserQuestionRecord } from './schema'
import { deleteSynced, putSynced } from './synced'
import { builtinQuestionById, builtinQuestions } from '../data/questions'
import { parseQuestion } from '../data/validate'
import type { Question } from '../data/types'
import { newId } from '../lib/id'

/**
 * 题库 = 内置题库（原创题，打包在网站里）+ 对内置题目的修改（questionOverrides）+ 用户导入/录入的题目（userQuestions）。
 * 后两类保存在浏览器本地，会随备份导出。
 */

export interface QuestionBank {
  /** 全部题目 */
  questions: Question[]
  byId: ReadonlyMap<string, Question>
  overrides: QuestionOverride[]
  userQuestions: UserQuestionRecord[]
}

/** 修改内置题目时允许改动的字段（id、来源不允许改） */
const OVERRIDABLE_FIELDS = [
  'subject',
  'chapterId',
  'knowledgePointIds',
  'type',
  'difficulty',
  'year',
  'stem',
  'options',
  'answer',
  'subQuestions',
  'analysis',
  'score',
  'verified',
  'tags',
] as const

/** 把对内置题目的修改覆盖到原题上；改动后不合法的修改不生效，仍用原题 */
export function applyQuestionOverrides(
  base: readonly Question[],
  overrides: readonly QuestionOverride[],
): Question[] {
  const patches = new Map<string, Record<string, unknown>>()
  for (const override of overrides) {
    if (override.patch && typeof override.patch === 'object') patches.set(override.baseId, override.patch)
  }
  return base.map((question) => {
    const patch = patches.get(question.id)
    if (!patch) return question
    const picked: Record<string, unknown> = {}
    for (const field of OVERRIDABLE_FIELDS) {
      if (field in patch) picked[field] = patch[field]
    }
    return parseQuestion({ ...question, ...picked }) ?? question
  })
}

function buildBank(overrides: QuestionOverride[], userQuestions: UserQuestionRecord[]): QuestionBank {
  const byId = new Map<string, Question>()
  for (const question of applyQuestionOverrides(builtinQuestions, overrides)) byId.set(question.id, question)
  for (const record of userQuestions) {
    if (record.question && typeof record.question.id === 'string') byId.set(record.question.id, record.question)
  }
  return { questions: [...byId.values()], byId, overrides, userQuestions }
}

/** 一次性读取题库（非响应式），供写操作和后台逻辑使用 */
export async function loadQuestionBank(): Promise<QuestionBank> {
  const [overrides, userQuestions] = await Promise.all([
    db.questionOverrides.toArray(),
    db.userQuestions.toArray(),
  ])
  return buildBank(overrides, userQuestions)
}

/** 题库（响应式）。数据库尚未读到时为 undefined */
export function useQuestionBank(): QuestionBank | undefined {
  return useLiveQuery(async () => buildBank(await db.questionOverrides.toArray(), await db.userQuestions.toArray()), [], undefined)
}

// ── 收藏 ─────────────────────────────────────────────────────────────────

/** 已收藏的题目 id（响应式） */
export function useFavoriteIds(): Set<string> | undefined {
  return useLiveQuery(async () => new Set((await db.favorites.toArray()).map((f) => f.questionId)), [], undefined)
}

export async function toggleFavorite(questionId: string): Promise<void> {
  if (await db.favorites.get(questionId)) await deleteSynced(db.favorites, questionId)
  else await putSynced(db.favorites, { questionId })
}

// ── 用户题目与修改 ───────────────────────────────────────────────────────

/** 保存用户导入或录入的题目（id 相同则覆盖）。真题和手动录入的题只能以这种方式进入题库 */
export async function saveUserQuestion(question: Question): Promise<void> {
  if (question.source !== 'exam' && question.source !== 'user') {
    throw new Error('只有导入的真题或手动录入的题目才能保存为用户题目')
  }
  if (builtinQuestionById.has(question.id)) {
    throw new Error(`题目 id（${question.id}）与内置题目重复，请换一个 id`)
  }
  await putSynced(db.userQuestions, { id: question.id, question })
}

export async function deleteUserQuestion(id: string): Promise<void> {
  await deleteSynced(db.userQuestions, id)
}

/** 保存对内置题目的修改：只记录改动的字段 */
export async function saveQuestionOverride(baseId: string, patch: Record<string, unknown>): Promise<void> {
  if (!builtinQuestionById.has(baseId)) throw new Error(`内置题库里没有这道题：${baseId}`)
  await putSynced(db.questionOverrides, { baseId, patch })
}

/** 放弃对某道内置题目的修改，恢复原题 */
export async function clearQuestionOverride(baseId: string): Promise<void> {
  await deleteSynced(db.questionOverrides, baseId)
}

// ── 报错 ─────────────────────────────────────────────────────────────────

export function useErrorReports(): ErrorReport[] | undefined {
  return useLiveQuery(() => db.errorReports.orderBy('createdAt').reverse().toArray(), [], undefined)
}

/** "题目或解析有误"：只记录在本机，供自己在题库里标记和查找 */
export async function reportQuestionError(questionId: string, reason: string): Promise<ErrorReport> {
  const record: ErrorReport = {
    id: newId('R'),
    questionId,
    reason: reason.trim(),
    createdAt: Date.now(),
    updatedAt: 0,
  }
  await putSynced(db.errorReports, record)
  return record
}

export async function deleteErrorReport(id: string): Promise<void> {
  await deleteSynced(db.errorReports, id)
}
