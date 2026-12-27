import { useLiveQuery } from 'dexie-react-hooks'
import { db, type FlashcardState } from './schema'
import { putSynced } from './synced'
import { flashcards } from '../data/memorize'
import { REVIEW_STAGE_COUNT, scheduleAfterReviewPassed, scheduleAfterWrong, splitByDue } from '../lib/review'

/**
 * 背诵卡片的复习状态：和错题本用同一套间隔（1/3/7/15/30 天），存在 flashcardStates 表。
 * 自评"记住了"进入下一轮，"没记住"回到第一轮；第五轮记住后不再出现。
 */

/** 全部卡片复习状态（响应式），并按卡片 id 建索引 */
export function useFlashcardStates(): Map<string, FlashcardState> | undefined {
  return useLiveQuery(async () => new Map((await db.flashcardStates.toArray()).map((s) => [s.cardId, s] as const)), [], undefined)
}

/** 记录一次自评 */
export async function rateFlashcard(cardId: string, remembered: boolean, now: number = Date.now()): Promise<void> {
  if (!remembered) {
    await putSynced(db.flashcardStates, { cardId, ...scheduleAfterWrong(now) })
    return
  }
  const existing = await db.flashcardStates.get(cardId)
  const next = scheduleAfterReviewPassed(existing?.stage ?? 0, now)
  // 最后一轮也记住了：nextReviewAt 设为极大值，表示已毕业
  await putSynced(db.flashcardStates, next ? { cardId, ...next } : { cardId, stage: REVIEW_STAGE_COUNT, nextReviewAt: Number.MAX_SAFE_INTEGER })
}

export interface FlashcardQueue {
  /** 今天该复习（含新卡与到期卡） */
  due: string[]
  /** 还没到期的 */
  upcoming: string[]
  /** 已毕业（五轮都记住） */
  done: string[]
  /** 从未复习过的新卡 */
  fresh: string[]
}

/** 按复习状态把卡片分成：今天该复习 / 未到期 / 已毕业 / 新卡 */
export function buildFlashcardQueue(states: ReadonlyMap<string, FlashcardState>, now: number = Date.now()): FlashcardQueue {
  const all = flashcards.map((c) => c.id)
  const fresh: string[] = []
  const done: string[] = []
  const scheduled: { cardId: string; nextReviewAt: number }[] = []
  for (const id of all) {
    const state = states.get(id)
    if (!state) fresh.push(id)
    else if (state.stage >= REVIEW_STAGE_COUNT) done.push(id)
    else scheduled.push({ cardId: id, nextReviewAt: state.nextReviewAt ?? now })
  }
  const { due, upcoming } = splitByDue(scheduled, now)
  return { due: due.map((s) => s.cardId), upcoming: upcoming.map((s) => s.cardId), done, fresh }
}

/** 复习队列：新卡在前，其次是到期的；未到期和已毕业不进队列 */
export function flashcardStudyOrder(queue: FlashcardQueue, limit = 20): string[] {
  return [...queue.fresh, ...queue.due].slice(0, limit)
}
