/**
 * 错题的间隔复习
 * ----------------
 * 做错的题自动进入错题本，按 1 / 3 / 7 / 15 / 30 天的间隔安排 5 轮复习：
 * - 做错（刷题、模考、复习中任意一种）：回到第 1 轮，1 天后复习；
 * - 复习时答对：进入下一轮，隔更久再复习；第 5 轮也答对后移出错题本；
 * - 复习时答错：回到第 1 轮。
 * 平时刷题答对不会推进轮次（只有专门的"复习"才算），避免还没到期的题被顺手跳过。
 * 综合题自评得分达到满分的 60% 算答对，与刷题的判定一致。
 */

/** 每一轮到下一次复习的间隔（天），下标即轮次 stage */
export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 15, 30] as const
export const REVIEW_STAGE_COUNT = REVIEW_INTERVALS_DAYS.length

const DAY_MS = 24 * 60 * 60 * 1000

export interface ReviewOutcome {
  stage: number
  nextReviewAt: number
}

/** 第 stage 轮（从 0 起）距离下一次复习的毫秒数 */
export function reviewWaitMs(stage: number): number {
  const index = Math.min(Math.max(Math.trunc(stage), 0), REVIEW_STAGE_COUNT - 1)
  return REVIEW_INTERVALS_DAYS[index] * DAY_MS
}

/** 从 now 开始第 stage 轮 */
export function startStage(stage: number, now: number): ReviewOutcome {
  return { stage, nextReviewAt: now + reviewWaitMs(stage) }
}

/** 做错之后：回到第 1 轮 */
export function scheduleAfterWrong(now: number): ReviewOutcome {
  return startStage(0, now)
}

/** 复习答对之后：进入下一轮；最后一轮也答对时返回 null，表示完成复习、移出错题本 */
export function scheduleAfterReviewPassed(stage: number, now: number): ReviewOutcome | null {
  if (stage + 1 >= REVIEW_STAGE_COUNT) return null
  return startStage(stage + 1, now)
}

/** "第 2 / 5 轮" */
export function reviewRoundLabel(stage: number): string {
  return `第 ${Math.min(Math.max(Math.trunc(stage), 0), REVIEW_STAGE_COUNT - 1) + 1} / ${REVIEW_STAGE_COUNT} 轮`
}

function startOfDay(ms: number): number {
  const date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

/** 距离该复习的那一天还有几天：0 表示今天到期，负数表示已经过了 */
export function daysUntilReview(nextReviewAt: number, now: number): number {
  return Math.round((startOfDay(nextReviewAt) - startOfDay(now)) / DAY_MS)
}

/** 是否到了复习时间：按本地日期算，到期那天任何时候都可以复习 */
export function isReviewDue(nextReviewAt: number, now: number): boolean {
  return daysUntilReview(nextReviewAt, now) <= 0
}

/** 复习时间的文字：今天该复习 / 已过期 N 天 / N 天后 */
export function reviewDueLabel(nextReviewAt: number, now: number): string {
  const days = daysUntilReview(nextReviewAt, now)
  if (days === 0) return '今天该复习'
  if (days < 0) return `已过期${-days} 天`
  if (days === 1) return '明天复习'
  return `${days} 天后复习`
}

/**
 * 把复习计划按到期情况分组并排序：先到期的排在前面。
 * 返回 due（今天该复习，含过期）与 upcoming（还没到期）。
 */
export function splitByDue<T extends { nextReviewAt: number }>(schedules: readonly T[], now: number): { due: T[]; upcoming: T[] } {
  const byDate = (a: T, b: T) => a.nextReviewAt - b.nextReviewAt
  const due = schedules.filter((s) => isReviewDue(s.nextReviewAt, now)).sort(byDate)
  const upcoming = schedules.filter((s) => !isReviewDue(s.nextReviewAt, now)).sort(byDate)
  return { due, upcoming }
}
