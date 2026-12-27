import { useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type AttemptMode, type AttemptRecord, type ReviewSchedule } from './schema'
import { bulkPutSynced, deleteSynced, putSynced } from './synced'
import { reviewWaitMs, scheduleAfterReviewPassed, scheduleAfterWrong } from '../lib/review'

/**
 * 错题本的复习计划（规则见 src/lib/review.ts）。
 * 做错的题由 recordAttempt 自动加入；"移出错题本"会留下删除标记，
 * 以后补建计划时不会因为以前的错题把它再加回来（之后再做错才会重新进入错题本）。
 */

const TOMBSTONE_PREFIX = 'reviewSchedules:'

/** 全部复习计划（响应式） */
export function useReviewSchedules(): ReviewSchedule[] | undefined {
  return useLiveQuery(() => db.reviewSchedules.toArray(), [], undefined)
}

export async function getReviewSchedule(questionId: string): Promise<ReviewSchedule | undefined> {
  return db.reviewSchedules.get(questionId)
}

/**
 * 一次作答之后更新复习计划（由 recordAttempt 调用）：
 * - 做错：回到第 1 轮；
 * - 复习时答对：进入下一轮，最后一轮答对则移出错题本；
 * - 其它情况不变。
 */
export async function applyReviewOutcome(questionId: string, passed: boolean, mode: AttemptMode, now: number = Date.now()): Promise<void> {
  if (!passed) {
    await putSynced(db.reviewSchedules, { questionId, ...scheduleAfterWrong(now) })
    return
  }
  if (mode !== 'review') return
  const existing = await db.reviewSchedules.get(questionId)
  if (!existing) return
  const next = scheduleAfterReviewPassed(existing.stage, now)
  if (next) await putSynced(db.reviewSchedules, { questionId, ...next })
  else await deleteSynced(db.reviewSchedules, questionId)
}

/** 移出错题本 */
export async function removeFromMistakes(questionId: string): Promise<void> {
  await deleteSynced(db.reviewSchedules, questionId)
}

/**
 * 把"做错过、但还没有复习计划"的题补进错题本（例如错题本上线之前做的题）。
 * 之前被手动移出、之后没再做错的题不再加入。返回新建的计划数。
 */
export async function backfillReviewSchedules(attempts: readonly AttemptRecord[]): Promise<number> {
  const [schedules, tombstones] = await Promise.all([
    db.reviewSchedules.toArray(),
    db.tombstones.where('key').startsWith(TOMBSTONE_PREFIX).toArray(),
  ])
  const planned = new Set(schedules.map((s) => s.questionId))
  const removedAt = new Map(tombstones.map((t) => [t.key.slice(TOMBSTONE_PREFIX.length), t.deletedAt] as const))

  // 每道题最近一次做错的时间
  const latestWrong = new Map<string, number>()
  for (const attempt of attempts) {
    if (attempt.isCorrect) continue
    const at = latestWrong.get(attempt.questionId) ?? 0
    if (attempt.attemptedAt > at) latestWrong.set(attempt.questionId, attempt.attemptedAt)
  }

  const created: Omit<ReviewSchedule, 'updatedAt'>[] = []
  for (const [questionId, wrongAt] of latestWrong) {
    if (planned.has(questionId)) continue
    if ((removedAt.get(questionId) ?? -1) >= wrongAt) continue
    created.push({ questionId, stage: 0, nextReviewAt: wrongAt + reviewWaitMs(0) })
  }
  await bulkPutSynced(db.reviewSchedules, created)
  return created.length
}

/** 应用启动时补建一次复习计划，把错题本上线之前做错的题也收进错题本 */
export function useEnsureReviewSchedules(): void {
  useEffect(() => {
    void (async () => {
      try {
        await backfillReviewSchedules(await db.attempts.toArray())
      } catch {
        // 数据库不可用时忽略，下次启动再补
      }
    })()
  }, [])
}
