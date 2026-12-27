import type { PlanItem } from '../db/schema'
import { shiftDayKey } from './stats'
import { todayKey } from './time'

/**
 * 学习计划：把到考试前的时间分成"基础 / 强化 / 冲刺"三个阶段，
 * 每阶段下设每周任务，另有按天的打卡。这里放纯计算，界面与存储分开。
 */

export type PhaseKind = '基础' | '强化' | '冲刺'
export const PHASE_ORDER: readonly PhaseKind[] = ['基础', '强化', '冲刺']

/** 阶段在 PlanItem.detail 里的附加信息 */
export interface PhaseDetail {
  kind: PhaseKind
  note?: string
}
/** 每周任务 */
export interface WeeklyDetail {
  phaseId: string
  /** 本周周一 YYYY-MM-DD */
  weekStart: string
  note?: string
}
/** 每日打卡 */
export interface DailyDetail {
  date: string
  note?: string
}

export interface Phase {
  id: string
  kind: PhaseKind
  title: string
  start: string
  end: string
  note?: string
}

const DAY_MS = 24 * 60 * 60 * 1000

function dayDiff(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number)
  const [ty, tm, td] = toKey.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS)
}

/**
 * 根据考试日期与今天，生成三个默认阶段：
 * 基础约占剩余时间的一半，强化约 35%，冲刺约 15%。
 * 三段各至少 1 天，且天数之和恰好等于"今天到考试日"的天数，互不重叠。
 */
export function defaultPhases(examDate: string, today: string = todayKey()): Phase[] {
  const total = Math.max(3, dayDiff(today, examDate) + 1)
  const baseDays = Math.max(1, Math.min(total - 2, Math.round(total * 0.5)))
  const strengthenDays = Math.max(1, Math.min(total - baseDays - 1, Math.round(total * 0.35)))
  const sprintDays = total - baseDays - strengthenDays
  const baseEnd = shiftDayKey(today, baseDays - 1)
  const strengthenEnd = shiftDayKey(baseEnd, strengthenDays)
  const titles: Record<PhaseKind, string> = {
    基础: '基础阶段：过完四门课知识点',
    强化: '强化阶段：刷题 + 真题 + 补漏',
    冲刺: '冲刺阶段：模考 + 错题 + 背诵',
  }
  return [
    { id: 'phase-base', kind: '基础', title: titles.基础, start: today, end: baseEnd },
    { id: 'phase-strengthen', kind: '强化', title: titles.强化, start: shiftDayKey(baseEnd, 1), end: strengthenEnd },
    { id: 'phase-sprint', kind: '冲刺', title: titles.冲刺, start: shiftDayKey(strengthenEnd, 1), end: shiftDayKey(strengthenEnd, sprintDays) },
  ]
}

/** 今天（dateKey）落在哪个阶段；早于所有阶段返回第一个，晚于返回最后一个 */
export function phaseOf(phases: readonly Phase[], dateKey: string): Phase | null {
  if (phases.length === 0) return null
  const hit = phases.find((p) => dateKey >= p.start && dateKey <= p.end)
  if (hit) return hit
  if (dateKey < phases[0].start) return phases[0]
  return phases[phases.length - 1]
}

export interface PhaseProgress {
  started: boolean
  ended: boolean
  daysTotal: number
  /** 阶段剩余天数（含今天）；未开始为总天数，已结束为 0 */
  daysLeft: number
  /** 0–100 的时间进度 */
  percent: number
}

/** 某阶段相对今天的时间进度 */
export function phaseProgress(phase: Phase, dateKey: string): PhaseProgress {
  const daysTotal = dayDiff(phase.start, phase.end) + 1
  if (dateKey < phase.start) return { started: false, ended: false, daysTotal, daysLeft: daysTotal, percent: 0 }
  if (dateKey > phase.end) return { started: true, ended: true, daysTotal, daysLeft: 0, percent: 100 }
  const elapsed = dayDiff(phase.start, dateKey)
  return { started: true, ended: false, daysTotal, daysLeft: daysTotal - elapsed, percent: Math.round(((elapsed + 1) / daysTotal) * 100) }
}

/** 某天的周一（本地日期键） */
export function weekStartKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const dow = new Date(y, m - 1, d).getDay() // 0=周日
  const back = dow === 0 ? 6 : dow - 1 // 回到周一
  return shiftDayKey(dateKey, -back)
}

/** 周范围文字，如 "12-28 ~ 01-03" */
export function weekRangeLabel(weekStart: string): string {
  const weekEnd = shiftDayKey(weekStart, 6)
  return `${weekStart.slice(5)} ~ ${weekEnd.slice(5)}`
}

/** 从 weekStart 起第 n 周的周一 */
export function shiftWeek(weekStart: string, n: number): string {
  return shiftDayKey(weekStart, n * 7)
}

/** 把 plan 表里的记录解析成阶段（只认 kind=phase 且字段合法的） */
export function phasesFromItems(items: readonly PlanItem[]): Phase[] {
  return items
    .filter((i) => i.kind === 'phase' && !!i.start && !!i.end && PHASE_ORDER.includes(String(i.detail?.kind) as PhaseKind))
    .map((i) => ({ id: i.id, kind: String(i.detail?.kind) as PhaseKind, title: i.title, start: i.start as string, end: i.end as string, note: typeof i.detail?.note === 'string' ? i.detail.note : undefined }))
    .sort((a, b) => a.start.localeCompare(b.start))
}

/** 某一周的任务（按创建顺序） */
export function tasksForWeek(items: readonly PlanItem[], weekStart: string): PlanItem[] {
  return items.filter((i) => i.kind === 'weekly' && i.detail?.weekStart === weekStart)
}

/** 今天是否已打卡 */
export function checkedIn(items: readonly PlanItem[], dateKey: string): PlanItem | undefined {
  return items.find((i) => i.kind === 'daily' && i.id === dateKey)
}

/** 连续打卡天数（今天没打则从昨天起算，与 studyStreak 同理但基于打卡记录） */
export function checkInStreak(items: readonly PlanItem[], today: string = todayKey()): number {
  const done = new Set(items.filter((i) => i.kind === 'daily' && i.done).map((i) => i.id))
  if (done.size === 0) return 0
  let cursor = done.has(today) ? today : shiftDayKey(today, -1)
  if (!done.has(cursor)) return 0
  let streak = 0
  while (done.has(cursor)) {
    streak += 1
    cursor = shiftDayKey(cursor, -1)
  }
  return streak
}
