import { useLiveQuery } from 'dexie-react-hooks'
import { db, type AttemptMode, type AttemptRecord, type SelfRating } from './schema'
import { putSynced } from './synced'
import { loadQuestionBank } from './questions'
import { applyReviewOutcome } from './reviews'
import { newId } from '../lib/id'
import { attemptRatio } from '../lib/practice'
import { autoKpStatus, computeMastery, type MasterySample } from '../lib/mastery'

/** 新增一条作答记录时需要提供的信息 */
export interface NewAttempt {
  questionId: string
  /** 单选题：选项 key；综合题：{ 小问 label: 自评 }；没有作答为 null */
  userAnswer: AttemptRecord['userAnswer']
  isCorrect: boolean
  /** 综合题的整体自评；单选题为 null */
  selfRating: SelfRating | null
  score: number | null
  /** 作答时这道题的满分 */
  maxScore: number | null
  durationSec: number
  mode: AttemptMode
  /** 模考时的试卷 id */
  paperId?: string | null
  /** 同一组练习的分组 id */
  sessionGroupId?: string | null
  /** 这道题涉及的知识点：记录之后会更新它们的掌握度 */
  knowledgePointIds: readonly string[]
}

/** 全部作答记录（响应式） */
export function useAttempts(): AttemptRecord[] | undefined {
  return useLiveQuery(() => db.attempts.toArray(), [], undefined)
}

/** 保存一次作答，然后更新相关知识点的掌握度和错题本的复习计划 */
export async function recordAttempt(input: NewAttempt): Promise<AttemptRecord> {
  const attempt: AttemptRecord = {
    id: newId('A'),
    questionId: input.questionId,
    userAnswer: input.userAnswer,
    isCorrect: input.isCorrect,
    selfRating: input.selfRating,
    score: input.score,
    maxScore: input.maxScore,
    durationSec: Math.max(0, Math.round(input.durationSec)),
    attemptedAt: Date.now(),
    mode: input.mode,
    paperId: input.paperId ?? null,
    sessionGroupId: input.sessionGroupId ?? null,
    updatedAt: 0,
  }
  await putSynced(db.attempts, attempt)
  await Promise.all([refreshKpMastery(input.knowledgePointIds), applyReviewOutcome(input.questionId, input.isCorrect, input.mode)])
  return attempt
}

/**
 * 重新计算若干知识点的掌握度并写入状态表（算法见 lib/mastery.ts）。
 * 用户手动设置过状态的知识点只更新掌握度数值，不改状态。
 */
export async function refreshKpMastery(kpIds: Iterable<string>): Promise<void> {
  const ids = [...new Set(kpIds)].filter((id) => typeof id === 'string' && id !== '')
  if (ids.length === 0) return

  const [attempts, bank, statuses] = await Promise.all([
    db.attempts.toArray(),
    loadQuestionBank(),
    db.kpStatus.bulkGet(ids),
  ])

  const wanted = new Set(ids)
  const samplesByKp = new Map<string, MasterySample[]>()
  for (const attempt of attempts) {
    const question = bank.byId.get(attempt.questionId)
    if (!question) continue
    const ratio = attemptRatio(attempt, question)
    for (const kpId of question.knowledgePointIds) {
      if (!wanted.has(kpId)) continue
      const list = samplesByKp.get(kpId)
      if (list) list.push({ at: attempt.attemptedAt, ratio })
      else samplesByKp.set(kpId, [{ at: attempt.attemptedAt, ratio }])
    }
  }

  const now = Date.now()
  await db.transaction('rw', db.kpStatus, async () => {
    for (const [index, kpId] of ids.entries()) {
      const result = computeMastery(samplesByKp.get(kpId) ?? [], now)
      const existing = statuses[index]
      // 从没碰过、也没有作答的知识点不写记录，避免产生一堆空行
      if (!existing && result.evidence === 0) continue
      const status = existing?.manual ? existing.status : autoKpStatus(result, existing?.status ?? 'not_started')
      await putSynced(db.kpStatus, {
        kpId,
        status,
        mastery: result.mastery,
        manual: existing?.manual ?? false,
        lastStudiedAt: existing?.lastStudiedAt ?? null,
      })
    }
  })
}
