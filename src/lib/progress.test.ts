import { describe, expect, it } from 'vitest'
import { progressPercent, summarizeProgress } from './progress'
import type { KpMasteryStatus } from '../db/schema'

const statuses: Record<string, KpMasteryStatus> = {
  a: 'learning',
  b: 'mastered',
  c: 'review',
  d: 'not_started',
}
const statusOf = (id: string) => statuses[id]

describe('summarizeProgress：知识点学习进度', () => {
  it('已学 = 学习中 + 已掌握 + 需复习；未开始的不计入', () => {
    const p = summarizeProgress(['a', 'b', 'c', 'd', 'e'], statusOf)
    expect(p).toEqual({ total: 5, started: 3, mastered: 1 })
  })

  it('没有任何状态记录时全部为未开始', () => {
    expect(summarizeProgress(['x', 'y'], () => undefined)).toEqual({ total: 2, started: 0, mastered: 0 })
  })

  it('空列表', () => {
    expect(summarizeProgress([], statusOf)).toEqual({ total: 0, started: 0, mastered: 0 })
  })
})

describe('progressPercent', () => {
  it('四舍五入到整数，范围限制在 0–100', () => {
    expect(progressPercent({ total: 3, started: 1, mastered: 0 })).toBe(33)
    expect(progressPercent({ total: 3, started: 2, mastered: 0 })).toBe(67)
    expect(progressPercent({ total: 0, started: 0, mastered: 0 })).toBe(0)
    expect(progressPercent({ total: 4, started: 4, mastered: 4 })).toBe(100)
  })
})
