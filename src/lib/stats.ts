import type { AttemptRecord, KpStatusRecord, StudySession } from '../db/schema'
import type { KnowledgePoint, SubjectCode } from '../data/types'
import { SUBJECT_CODES } from '../data/subjects'
import { toDateKey } from './time'

/**
 * 学习数据的统计纯函数：把作答记录、学习时长、知识点状态汇总成图表要用的数据。
 * 全部按本地自然日统计，不涉及界面，便于单元测试。
 */

const DAY_MS = 24 * 60 * 60 * 1000

function startOfDay(ms: number): number {
  const date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

/** 本地日期键的加减：dayKey ± n 天后的 YYYY-MM-DD */
export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split('-').map(Number)
  return toDateKey(new Date(y, m - 1, d + deltaDays))
}

export interface DayCount {
  date: string
  count: number
  correct: number
}

/** 最近 days 个自然日（含今天）的每日做题量与做对数，缺日补 0 */
export function dailyCounts(attempts: readonly AttemptRecord[], days: number, now: number = Date.now()): DayCount[] {
  const byDay = new Map<string, DayCount>()
  for (const attempt of attempts) {
    const key = toDateKey(new Date(attempt.attemptedAt))
    const row = byDay.get(key) ?? { date: key, count: 0, correct: 0 }
    row.count += 1
    if (attempt.isCorrect) row.correct += 1
    byDay.set(key, row)
  }
  const today = toDateKey(new Date(now))
  const result: DayCount[] = []
  for (let i = days - 1; i >= 0; i--) {
    const key = shiftDayKey(today, -i)
    result.push(byDay.get(key) ?? { date: key, count: 0, correct: 0 })
  }
  return result
}

export interface HeatCell {
  date: string
  /** 当天做题数 */
  count: number
  /** 当天学习秒数 */
  seconds: number
}

/**
 * 学习热力图：从"今天往前推 weeks 周并对齐到周日"到今天的一整片网格。
 * 每格是一天的做题数与学习时长。
 */
export function heatmap(attempts: readonly AttemptRecord[], sessions: readonly StudySession[], weeks: number, now: number = Date.now()): HeatCell[] {
  const countByDay = new Map<string, number>()
  for (const attempt of attempts) {
    const key = toDateKey(new Date(attempt.attemptedAt))
    countByDay.set(key, (countByDay.get(key) ?? 0) + 1)
  }
  const secByDay = new Map<string, number>()
  for (const session of sessions) secByDay.set(session.date, session.durationSec)

  const end = startOfDay(now)
  // 网格从"今天所在这一周的周日"再往前推 (weeks-1) 周开始
  const startOfThisWeek = end - new Date(end).getDay() * DAY_MS
  const start = startOfThisWeek - (weeks - 1) * 7 * DAY_MS
  const cells: HeatCell[] = []
  for (let t = start; t <= end; t += DAY_MS) {
    const key = toDateKey(new Date(t))
    cells.push({ date: key, count: countByDay.get(key) ?? 0, seconds: secByDay.get(key) ?? 0 })
  }
  return cells
}

export interface SubjectMastery {
  subject: SubjectCode
  /** 平均掌握度（只算有记录的知识点）；没有记录时为 null */
  avgMastery: number | null
  mastered: number
  review: number
  learning: number
  notStarted: number
  total: number
}

/** 四科的掌握度概览：平均掌握度 + 各状态知识点数 */
export function subjectMastery(statuses: readonly KpStatusRecord[], knowledgePoints: readonly KnowledgePoint[]): SubjectMastery[] {
  const statusByKp = new Map(statuses.map((s) => [s.kpId, s] as const))
  return SUBJECT_CODES.map((subject) => {
    const kps = knowledgePoints.filter((kp) => kp.subject === subject)
    let sum = 0
    let withRecord = 0
    const counts = { mastered: 0, review: 0, learning: 0, notStarted: 0 }
    for (const kp of kps) {
      const status = statusByKp.get(kp.id)
      if (!status) {
        counts.notStarted += 1
        continue
      }
      sum += status.mastery
      withRecord += 1
      if (status.status === 'mastered') counts.mastered += 1
      else if (status.status === 'review') counts.review += 1
      else if (status.status === 'learning') counts.learning += 1
      else counts.notStarted += 1
    }
    return { subject, avgMastery: withRecord === 0 ? null : Math.round(sum / withRecord), ...counts, total: kps.length }
  })
}

export interface DimensionAccuracy {
  label: string
  total: number
  correct: number
  /** 0–100 的整数百分比；没有样本为 null */
  percent: number | null
}

/** 按某个维度（题型、难度、来源…）汇总正确率。keyOf 返回 undefined 的记录忽略 */
export function accuracyByDimension<T>(
  attempts: readonly AttemptRecord[],
  items: ReadonlyMap<string, T>,
  keyOf: (item: T) => string,
  labelOf: (key: string) => string,
): DimensionAccuracy[] {
  const buckets = new Map<string, { total: number; correct: number }>()
  for (const attempt of attempts) {
    const item = items.get(attempt.questionId)
    if (!item) continue
    const key = keyOf(item)
    const bucket = buckets.get(key) ?? { total: 0, correct: 0 }
    bucket.total += 1
    if (attempt.isCorrect) bucket.correct += 1
    buckets.set(key, bucket)
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))
    .map(([key, bucket]) => ({ label: labelOf(key), total: bucket.total, correct: bucket.correct, percent: Math.round((bucket.correct / bucket.total) * 100) }))
}

export interface StudyStreak {
  /** 连续学习天数（今天或昨天有活动才算在进行中） */
  current: number
  longest: number
  /** 有学习活动的总天数 */
  activeDays: number
}

/** 学习连续打卡：以"有做题或有学习时长"的自然日为准 */
export function studyStreak(attempts: readonly AttemptRecord[], sessions: readonly StudySession[], now: number = Date.now()): StudyStreak {
  const active = new Set<string>()
  for (const attempt of attempts) active.add(toDateKey(new Date(attempt.attemptedAt)))
  for (const session of sessions) if (session.durationSec > 0) active.add(session.date)
  if (active.size === 0) return { current: 0, longest: 0, activeDays: 0 }

  const sorted = [...active].sort()
  let longest = 1
  let run = 1
  for (let i = 1; i < sorted.length; i++) {
    run = shiftDayKey(sorted[i - 1], 1) === sorted[i] ? run + 1 : 1
    longest = Math.max(longest, run)
  }

  // 当前连续：从今天往前数；今天没学则从昨天开始数（否则中断）
  const today = toDateKey(new Date(now))
  let current = 0
  let cursor = active.has(today) ? today : shiftDayKey(today, -1)
  if (!active.has(cursor)) return { current: 0, longest, activeDays: active.size }
  while (active.has(cursor)) {
    current += 1
    cursor = shiftDayKey(cursor, -1)
  }
  return { current, longest, activeDays: active.size }
}

export interface OverallStats {
  attempts: number
  correct: number
  /** 0–100 整数百分比；没有作答为 null */
  accuracy: number | null
  /** 学习总时长（秒） */
  studySeconds: number
  /** 有学习记录的天数 */
  activeDays: number
}

/** 顶部概览数字 */
export function overallStats(attempts: readonly AttemptRecord[], sessions: readonly StudySession[]): OverallStats {
  const correct = attempts.filter((a) => a.isCorrect).length
  return {
    attempts: attempts.length,
    correct,
    accuracy: attempts.length === 0 ? null : Math.round((correct / attempts.length) * 100),
    studySeconds: sessions.reduce((sum, s) => sum + s.durationSec, 0),
    activeDays: new Set(attempts.map((a) => toDateKey(new Date(a.attemptedAt)))).size,
  }
}

/** 复习队列概况：今天到期、未来 7 天内到期、错题本总数 */
export function reviewOverview(schedules: readonly { questionId: string; nextReviewAt: number }[], now: number = Date.now()): { due: number; week: number; total: number } {
  const today = startOfDay(now)
  let due = 0
  let week = 0
  for (const schedule of schedules) {
    const day = startOfDay(schedule.nextReviewAt)
    if (day <= today) due += 1
    else if (day <= today + 7 * DAY_MS) week += 1
  }
  return { due, week, total: schedules.length }
}

/** 给图表用的近 N 天正确率折线（缺日补 null，折线断开更诚实） */
export function dailyAccuracy(counts: readonly DayCount[]): (number | null)[] {
  return counts.map((c) => (c.count === 0 ? null : Math.round((c.correct / c.count) * 100)))
}
