import { describe, expect, it } from 'vitest'
import type { AttemptRecord, KpStatusRecord, StudySession } from '../db/schema'
import type { KnowledgePoint } from '../data/types'
import {
  accuracyByDimension,
  dailyAccuracy,
  dailyCounts,
  heatmap,
  overallStats,
  reviewOverview,
  shiftDayKey,
  studyStreak,
  subjectMastery,
} from './stats'

const DAY = 24 * 60 * 60 * 1000
/** 固定"现在"：2027-03-15 12:00 本地时间 */
const now = new Date(2027, 2, 15, 12).getTime()
const today = '2027-03-15'

function attempt(dayOffset: number, correct: boolean, questionId = 'q'): AttemptRecord {
  return {
    id: `${questionId}-${dayOffset}-${correct}`,
    questionId,
    userAnswer: null,
    isCorrect: correct,
    selfRating: null,
    score: correct ? 2 : 0,
    maxScore: 2,
    durationSec: 10,
    attemptedAt: now + dayOffset * DAY,
    mode: 'practice',
    paperId: null,
    sessionGroupId: null,
    updatedAt: 0,
  }
}

describe('shiftDayKey', () => {
  it('按自然日加减，跨月跨年正确', () => {
    expect(shiftDayKey('2027-03-15', 0)).toBe('2027-03-15')
    expect(shiftDayKey('2027-03-15', -1)).toBe('2027-03-14')
    expect(shiftDayKey('2027-03-01', -1)).toBe('2027-02-28')
    expect(shiftDayKey('2028-02-28', 1)).toBe('2028-02-29') // 闰年
    expect(shiftDayKey('2027-12-31', 1)).toBe('2028-01-01')
  })
})

describe('dailyCounts', () => {
  it('生成连续 N 天，缺日补 0，只统计窗口内的作答', () => {
    const counts = dailyCounts([attempt(0, true), attempt(0, false), attempt(-2, true), attempt(-99, true)], 7, now)
    expect(counts).toHaveLength(7)
    expect(counts.map((c) => c.date)).toEqual(['2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13', '2027-03-14', '2027-03-15'])
    expect(counts[6]).toEqual({ date: today, count: 2, correct: 1 })
    expect(counts[4]).toEqual({ date: '2027-03-13', count: 1, correct: 1 })
    expect(counts[5]).toEqual({ date: '2027-03-14', count: 0, correct: 0 })
    // 99 天前的作答不在窗口内
    expect(counts.reduce((sum, c) => sum + c.count, 0)).toBe(3)
  })

  it('配合 dailyAccuracy：没做题的天为 null', () => {
    const counts = dailyCounts([attempt(0, true), attempt(-1, false)], 3, now)
    expect(dailyAccuracy(counts)).toEqual([null, 0, 100])
  })
})

describe('heatmap', () => {
  it('网格从整周的周日起，到今天为止；每格带做题数与学习时长', () => {
    const sessions: StudySession[] = [{ date: today, durationSec: 100, updatedAt: 0 }]
    const cells = heatmap([attempt(0, true), attempt(-3, false)], sessions, 3, now)
    // 首格是周日，末格是今天（最后一行可能不满 7 格，和 GitHub 热力图一样）
    expect(cells[cells.length - 1].date).toBe(today)
    // 首日确实是周日（按本地日期解析，避免 UTC 偏移）
    const [cy, cm, cd] = cells[0].date.split('-').map(Number)
    expect(new Date(cy, cm - 1, cd).getDay()).toBe(0)
    expect(cells.length).toBeGreaterThanOrEqual(3 * 7 - 6)
    expect(cells.length).toBeLessThanOrEqual(3 * 7)
    const todayCell = cells.find((c) => c.date === today)!
    expect(todayCell).toMatchObject({ count: 1, seconds: 100 })
    expect(cells.find((c) => c.date === '2027-03-12')?.count).toBe(1)
  })
})

describe('subjectMastery', () => {
  const kps: KnowledgePoint[] = [
    { id: 'DS-01.1', subject: 'DS', chapterId: 'DS-01', name: 'a', order: 1, importance: 'high', content: 'x' },
    { id: 'DS-01.2', subject: 'DS', chapterId: 'DS-01', name: 'b', order: 2, importance: 'high', content: 'x' },
    { id: 'OS-01.1', subject: 'OS', chapterId: 'OS-01', name: 'c', order: 1, importance: 'high', content: 'x' },
  ]
  const statuses: KpStatusRecord[] = [
    { kpId: 'DS-01.1', status: 'mastered', mastery: 90, manual: false, lastStudiedAt: null, updatedAt: 0 },
    { kpId: 'DS-01.2', status: 'review', mastery: 40, manual: false, lastStudiedAt: null, updatedAt: 0 },
  ]
  it('平均掌握度只算有记录的知识点，并统计各状态数量', () => {
    const ds = subjectMastery(statuses, kps).find((s) => s.subject === 'DS')!
    expect(ds).toMatchObject({ avgMastery: 65, mastered: 1, review: 1, learning: 0, notStarted: 0, total: 2 })
  })
  it('整科没有记录时平均为 null，全部计入未开始', () => {
    const os = subjectMastery(statuses, kps).find((s) => s.subject === 'OS')!
    expect(os).toMatchObject({ avgMastery: null, notStarted: 1, total: 1 })
  })
  it('四科都会出现', () => {
    expect(subjectMastery([], [])).toHaveLength(4)
  })
})

describe('accuracyByDimension', () => {
  const questions = new Map<string, { difficulty: number }>([
    ['a', { difficulty: 1 }],
    ['b', { difficulty: 2 }],
  ])
  it('按维度汇总正确率，题库里没有的题目忽略', () =>
    expect(
      accuracyByDimension(
        [attempt(0, true, 'a'), attempt(0, false, 'a'), attempt(0, true, 'b'), attempt(0, true, 'ghost')],
        questions,
        (q) => String(q.difficulty),
        (key) => `难度${key}`,
      ),
    ).toEqual([
      { label: '难度1', total: 2, correct: 1, percent: 50 },
      { label: '难度2', total: 1, correct: 1, percent: 100 },
    ]))
})

describe('studyStreak', () => {
  it('没有任何活动时全为 0', () => {
    expect(studyStreak([], [], now)).toEqual({ current: 0, longest: 0, activeDays: 0 })
  })
  it('连续天数：今天没学但从昨天起连续，仍算进行中', () => {
    const attempts = [attempt(-1, true), attempt(-2, true), attempt(-3, true)]
    const streak = studyStreak(attempts, [], now)
    expect(streak).toEqual({ current: 3, longest: 3, activeDays: 3 })
  })
  it('中断会重置当前连续，但保留历史最长', () => {
    // 今天 + 昨天 + 大前天（中间隔了一天）
    const attempts = [attempt(0, true), attempt(-1, true), attempt(-3, true), attempt(-4, true), attempt(-5, true)]
    const streak = studyStreak(attempts, [], now)
    expect(streak).toEqual({ current: 2, longest: 3, activeDays: 5 })
  })
  it('学习时长也算活动日', () => {
    const sessions: StudySession[] = [{ date: today, durationSec: 30, updatedAt: 0 }, { date: '2027-03-14', durationSec: 20, updatedAt: 0 }]
    expect(studyStreak([], sessions, now).current).toBe(2)
    // 时长为 0 的天不算
    expect(studyStreak([], [{ date: today, durationSec: 0, updatedAt: 0 }], now).current).toBe(0)
  })
})

describe('overallStats 与 reviewOverview', () => {
  it('总体数字', () => {
    const stats = overallStats([attempt(0, true), attempt(0, false), attempt(-1, true)], [{ date: today, durationSec: 50, updatedAt: 0 }, { date: '2027-03-14', durationSec: 30, updatedAt: 0 }])
    expect(stats).toMatchObject({ attempts: 3, correct: 2, accuracy: 67, studySeconds: 80, activeDays: 2 })
    expect(overallStats([], []).accuracy).toBeNull()
  })
  it('复习队列：今天到期含过期，week 是未来 7 天内', () => {
    const schedules = [
      { questionId: 'a', nextReviewAt: now - 2 * DAY }, // 过期
      { questionId: 'b', nextReviewAt: now }, // 今天
      { questionId: 'c', nextReviewAt: now + 3 * DAY }, // 本周
      { questionId: 'd', nextReviewAt: now + 20 * DAY }, // 更远
    ]
    expect(reviewOverview(schedules, now)).toEqual({ due: 2, week: 1, total: 4 })
  })
})
