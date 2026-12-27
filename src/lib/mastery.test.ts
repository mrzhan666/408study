import { describe, expect, it } from 'vitest'
import { autoKpStatus, computeMastery, timeWeight } from './mastery'

const NOW = 1_800_000_000_000
const DAY = 24 * 60 * 60 * 1000
const right = (daysAgo = 0) => ({ at: NOW - daysAgo * DAY, ratio: 1 })
const wrong = (daysAgo = 0) => ({ at: NOW - daysAgo * DAY, ratio: 0 })

describe('掌握度算法', () => {
  it('没有任何作答时掌握度为 0', () => {
    expect(computeMastery([], NOW)).toEqual({ mastery: 0, accuracy: 0, evidence: 0 })
  })

  it('时间衰减：30 天前的作答权重减半', () => {
    expect(timeWeight(NOW, NOW)).toBe(1)
    expect(timeWeight(NOW - 30 * DAY, NOW)).toBeCloseTo(0.5, 10)
    expect(timeWeight(NOW - 60 * DAY, NOW)).toBeCloseTo(0.25, 10)
  })

  it('只做对一题时掌握度只有 22：证据不足时不会被高估', () => {
    const result = computeMastery([right()], NOW)
    expect(result.evidence).toBeCloseTo(1, 10)
    expect(result.accuracy).toBe(1)
    expect(result.mastery).toBe(22)
  })

  it('最近连续做对 7 题达到 83 分，判定为"已掌握"；6 题时为 78 分', () => {
    expect(computeMastery(Array.from({ length: 6 }, () => right()), NOW).mastery).toBe(78)
    const seven = computeMastery(Array.from({ length: 7 }, () => right()), NOW)
    expect(seven.mastery).toBe(83)
    expect(autoKpStatus(seven, 'learning')).toBe('mastered')
  })

  it('正确率低时判定为"需复习"；久的作答影响变小', () => {
    // 2 对 4 错：正确率 1/3，证据量 6
    const mixed = computeMastery([right(), right(), wrong(), wrong(), wrong(), wrong()], NOW)
    expect(mixed.mastery).toBe(26)
    expect(autoKpStatus(mixed, 'learning')).toBe('review')

    // 30 天前的错题只算一半权重：一次旧错题 + 两次新做对 → 证据 2.5，正确率 0.8
    const faded = computeMastery([wrong(30), right(), right()], NOW)
    expect(faded.evidence).toBeCloseTo(2.5, 10)
    expect(faded.accuracy).toBeCloseTo(0.8, 10)
  })
})

describe('状态的自动判定', () => {
  const resultOf = (mastery: number, evidence: number) => ({ mastery, accuracy: mastery / 100, evidence })

  it('证据不足时保持现状，"未开始"变为"学习中"', () => {
    expect(autoKpStatus(resultOf(22, 1), 'not_started')).toBe('learning')
    expect(autoKpStatus(resultOf(100, 3), 'mastered')).toBe('mastered')
    expect(autoKpStatus(resultOf(0, 3), 'learning')).toBe('learning')
    expect(autoKpStatus(resultOf(100, 5.9), 'review')).toBe('review')
  })

  it('掌握度 ≥ 80 为"已掌握"，< 50 为"需复习"，其余为"学习中"', () => {
    expect(autoKpStatus(resultOf(80, 8), 'learning')).toBe('mastered')
    expect(autoKpStatus(resultOf(79, 8), 'learning')).toBe('learning')
    expect(autoKpStatus(resultOf(50, 8), 'learning')).toBe('learning')
    expect(autoKpStatus(resultOf(49, 8), 'learning')).toBe('review')
  })

  it('已是"已掌握"时，回落到 60 分以上仍然保持，避免频繁变动', () => {
    expect(autoKpStatus(resultOf(70, 8), 'mastered')).toBe('mastered')
    expect(autoKpStatus(resultOf(60, 8), 'mastered')).toBe('mastered')
    expect(autoKpStatus(resultOf(59, 8), 'mastered')).toBe('learning')
  })

  it('越界或非法的得分率被限制在 0–1 之间', () => {
    // 7 按 1 计，NaN 按 0 计：正确率 0.5，证据量 2
    const result = computeMastery([{ at: NOW, ratio: 7 }, { at: NOW, ratio: Number.NaN }], NOW)
    expect(result.mastery).toBe(20)
  })
})
