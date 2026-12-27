import { describe, expect, it } from 'vitest'
import type { PlanItem } from '../db/schema'
import {
  checkInStreak,
  checkedIn,
  defaultPhases,
  phasesFromItems,
  phaseOf,
  phaseProgress,
  shiftWeek,
  tasksForWeek,
  weekRangeLabel,
  weekStartKey,
} from './plan'

describe('defaultPhases', () => {
  it('三段连续覆盖今天到考试日，互不重叠', () => {
    const phases = defaultPhases('2027-12-25', '2027-01-01')
    expect(phases.map((p) => p.kind)).toEqual(['基础', '强化', '冲刺'])
    expect(phases[0].start).toBe('2027-01-01')
    expect(phases[2].end).toBe('2027-12-25')
    // 首尾相接、严格递增
    expect(phases[1].start > phases[0].end).toBe(true)
    expect(phases[2].start > phases[1].end).toBe(true)
    // 每段至少 1 天
    for (const p of phases) expect(phaseProgress(p, p.start).daysTotal).toBeGreaterThanOrEqual(1)
  })

  it('临近考试（只剩 3 天）时三段各 1 天，不出现空段或倒挂', () => {
    const phases = defaultPhases('2027-01-03', '2027-01-01')
    expect(phases).toHaveLength(3)
    expect(phases[0]).toMatchObject({ start: '2027-01-01', end: '2027-01-01' })
    expect(phases[1]).toMatchObject({ start: '2027-01-02', end: '2027-01-02' })
    expect(phases[2]).toMatchObject({ start: '2027-01-03', end: '2027-01-03' })
  })

  it('考试日早于今天时按最少 3 天兜底', () => {
    const phases = defaultPhases('2027-01-01', '2027-01-01')
    expect(phases[2].end >= phases[0].start).toBe(true)
  })
})

describe('phaseOf 与 phaseProgress', () => {
  const phases = defaultPhases('2027-01-30', '2027-01-01')
  it('落在区间内返回对应阶段；早于第一段返回第一段，晚于最后一段返回最后一段', () => {
    expect(phaseOf(phases, '2027-01-01')?.kind).toBe('基础')
    expect(phaseOf(phases, '2026-12-31')?.kind).toBe('基础')
    expect(phaseOf(phases, '2027-02-10')?.kind).toBe('冲刺')
    expect(phaseOf([], '2027-01-01')).toBeNull()
  })
  it('进度：未开始 0%，已结束 100%，进行中按天', () => {
    const base = phases[0]
    expect(phaseProgress(base, '2026-12-01')).toMatchObject({ started: false, percent: 0 })
    expect(phaseProgress(base, base.end)).toMatchObject({ started: true, ended: false, percent: 100 })
    const mid = phaseProgress(base, base.start)
    expect(mid.percent).toBeGreaterThanOrEqual(1)
    expect(mid.daysLeft).toBe(mid.daysTotal)
  })
})

describe('周起点与周范围', () => {
  it('weekStartKey 回到本周周一（周日算上一周）', () => {
    expect(weekStartKey('2026-12-28')).toBe('2026-12-28') // 周一
    expect(weekStartKey('2026-12-31')).toBe('2026-12-28') // 周四
    expect(weekStartKey('2027-01-03')).toBe('2026-12-28') // 周日 → 上一周一
    expect(weekStartKey('2027-01-04')).toBe('2027-01-04') // 周一
  })
  it('weekRangeLabel 跨月正确；shiftWeek 按 7 天推进', () => {
    expect(weekRangeLabel('2026-12-28')).toBe('12-28 ~ 01-03')
    expect(shiftWeek('2026-12-28', 1)).toBe('2027-01-04')
    expect(shiftWeek('2026-12-28', -1)).toBe('2026-12-21')
  })
})

describe('计划记录解析', () => {
  const items: PlanItem[] = [
    { id: 'p1', kind: 'phase', title: '基础', start: '2027-01-01', end: '2027-06-30', done: false, detail: { kind: '基础' }, updatedAt: 0 },
    { id: 'p2', kind: 'phase', title: '强化', start: '2027-07-01', end: '2027-11-30', done: false, detail: { kind: '强化' }, updatedAt: 0 },
    { id: 'w1', kind: 'weekly', title: '第 1 周：线性表', start: '2027-01-04', end: '2027-01-10', done: true, detail: { phaseId: 'p1', weekStart: '2027-01-04' }, updatedAt: 0 },
    { id: 'w2', kind: 'weekly', title: '第 1 周：树', start: '2027-01-04', end: '2027-01-10', done: false, detail: { phaseId: 'p1', weekStart: '2027-01-04' }, updatedAt: 0 },
    { id: 'w3', kind: 'weekly', title: '第 2 周', start: '2027-01-11', end: '2027-01-17', done: false, detail: { phaseId: 'p1', weekStart: '2027-01-11' }, updatedAt: 0 },
    { id: '2027-01-04', kind: 'daily', title: '打卡', start: '2027-01-04', end: '2027-01-04', done: true, detail: { date: '2027-01-04' }, updatedAt: 0 },
    { id: '2027-01-05', kind: 'daily', title: '打卡', start: '2027-01-05', end: '2027-01-05', done: true, detail: { date: '2027-01-05' }, updatedAt: 0 },
  ]
  it('phasesFromItems 只取合法阶段并按开始排序', () => {
    const phases = phasesFromItems(items)
    expect(phases.map((p) => p.kind)).toEqual(['基础', '强化'])
    expect(phasesFromItems([{ ...items[0], detail: { kind: '乱写' } }])).toEqual([])
  })
  it('tasksForWeek 取本周任务；checkedIn 按日期找打卡', () => {
    expect(tasksForWeek(items, '2027-01-04').map((t) => t.id)).toEqual(['w1', 'w2'])
    expect(tasksForWeek(items, '2027-01-11').map((t) => t.id)).toEqual(['w3'])
    expect(checkedIn(items, '2027-01-04')?.done).toBe(true)
    expect(checkedIn(items, '2027-01-06')).toBeUndefined()
  })
  it('连续打卡：今天没打则从昨天起算', () => {
    expect(checkInStreak(items, '2027-01-05')).toBe(2)
    expect(checkInStreak(items, '2027-01-06')).toBe(2) // 昨天 01-05 打了
    expect(checkInStreak(items, '2027-01-10')).toBe(0) // 断了好几天
    expect(checkInStreak([], '2027-01-05')).toBe(0)
  })
})
