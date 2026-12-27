import type { KpMasteryStatus } from '../db/schema'

export interface ProgressSummary {
  total: number
  /** 已开始学习的数量（学习中 + 已掌握 + 需复习） */
  started: number
  /** 已掌握的数量 */
  mastered: number
}

/**
 * 统计一组知识点的学习进度。
 * statusOf 返回某个知识点的状态；没有记录（未开始）时返回 undefined 即可。
 */
export function summarizeProgress(
  kpIds: readonly string[],
  statusOf: (kpId: string) => KpMasteryStatus | undefined,
): ProgressSummary {
  let started = 0
  let mastered = 0
  for (const id of kpIds) {
    const status = statusOf(id)
    if (status === 'mastered') {
      mastered += 1
      started += 1
    } else if (status === 'learning' || status === 'review') {
      started += 1
    }
  }
  return { total: kpIds.length, started, mastered }
}

/** 进度百分比（0–100 的整数） */
export function progressPercent(progress: ProgressSummary): number {
  if (progress.total === 0) return 0
  return Math.round((progress.started / progress.total) * 100)
}
