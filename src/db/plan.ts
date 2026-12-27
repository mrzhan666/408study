import { useLiveQuery } from 'dexie-react-hooks'
import { db, type PlanItem } from './schema'
import { deleteSynced, putSynced } from './synced'
import { defaultPhases, type Phase } from '../lib/plan'
import { shiftDayKey } from '../lib/stats'
import { todayKey } from '../lib/time'
import { newId } from '../lib/id'

/**
 * 学习计划：阶段（phase）、每周任务（weekly）、每日打卡（daily）。
 * 都存 plan 表，随备份导出与同步。首次进入时可一键生成默认三阶段。
 */

/** 全部计划条目（响应式） */
export function usePlanItems(): PlanItem[] | undefined {
  return useLiveQuery(() => db.plan.toArray(), [], undefined)
}

/** 保存一条计划（阶段 / 周任务 / 打卡通用） */
export async function savePlanItem(item: Omit<PlanItem, 'updatedAt'>): Promise<void> {
  await putSynced(db.plan, item)
}

export async function deletePlanItem(id: string): Promise<void> {
  await deleteSynced(db.plan, id)
}

/** 一键生成默认三阶段（只在还没有阶段时） */
export async function seedDefaultPhases(examDate: string): Promise<Phase[]> {
  const existing = await db.plan.where('kind').equals('phase').count()
  if (existing > 0) return []
  const phases = defaultPhases(examDate)
  await Promise.all(
    phases.map((p) =>
      putSynced(db.plan, { id: p.id, kind: 'phase', title: p.title, start: p.start, end: p.end, done: false, detail: { kind: p.kind, note: p.note } }),
    ),
  )
  return phases
}

/** 新增一条每周任务 */
export async function addWeeklyTask(title: string, weekStart: string, phaseId: string | null): Promise<void> {
  await putSynced(db.plan, {
    id: newId('W'),
    kind: 'weekly',
    title: title.trim(),
    start: weekStart,
    end: shiftDayKey(weekStart, 6),
    done: false,
    detail: { phaseId, weekStart },
  })
}

/** 切换今日打卡：没有记录就创建（done=true），有就翻转 */
export async function toggleCheckIn(dateKey: string = todayKey()): Promise<boolean> {
  const existing = await db.plan.get(dateKey)
  const done = existing ? !existing.done : true
  await putSynced(db.plan, {
    id: dateKey,
    kind: 'daily',
    title: '今日打卡',
    start: dateKey,
    end: dateKey,
    done,
    detail: { date: dateKey },
  })
  return done
}

/** 切换某条周任务的完成状态 */
export async function toggleWeeklyDone(id: string): Promise<void> {
  const existing = await db.plan.get(id)
  if (!existing) return
  await putSynced(db.plan, { ...existing, done: !existing.done })
}

/** 删除某个阶段及其名下的周任务 */
export async function deletePhase(phaseId: string): Promise<void> {
  const tasks = await db.plan.where('kind').equals('weekly').toArray()
  await deletePlanItem(phaseId)
  for (const task of tasks) if (task.detail?.phaseId === phaseId) await deletePlanItem(task.id)
}
