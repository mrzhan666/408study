import { useLiveQuery } from 'dexie-react-hooks'
import { db, type KpMasteryStatus, type KpStatusRecord } from './schema'
import { putSynced } from './synced'

export type { KpMasteryStatus, KpStatusRecord }

/** 全部知识点的状态记录（响应式）。数据库尚未读到时为 undefined，调用方按"空"处理即可。 */
export function useKpStatusList(): KpStatusRecord[] | undefined {
  return useLiveQuery(() => db.kpStatus.toArray(), [], undefined)
}

/** 手动设置某个知识点的状态（手动设置后不再被做题结果自动改写） */
export async function setKpStatus(kpId: string, status: KpMasteryStatus): Promise<void> {
  const existing = await db.kpStatus.get(kpId)
  await putSynced(db.kpStatus, {
    kpId,
    status,
    mastery: existing?.mastery ?? 0,
    manual: true,
    lastStudiedAt: existing?.lastStudiedAt ?? null,
  })
}

/**
 * 打开某个知识点时调用：记录最近学习时间；如果还没有记录或仍是"未开始"，自动置为"学习中"。
 * 手动设置过的状态保持不变。
 */
export async function markKpStudied(kpId: string): Promise<void> {
  const existing = await db.kpStatus.get(kpId)
  const base: KpStatusRecord = existing ?? {
    kpId,
    status: 'not_started',
    mastery: 0,
    manual: false,
    lastStudiedAt: null,
    updatedAt: 0,
  }
  const status = !base.manual && base.status === 'not_started' ? 'learning' : base.status
  await putSynced(db.kpStatus, { ...base, status, lastStudiedAt: Date.now() })
}

export const KP_STATUS_LABELS: Record<KpMasteryStatus, string> = {
  not_started: '未开始',
  learning: '学习中',
  mastered: '已掌握',
  review: '需复习',
}

export const KP_STATUS_VALUES: readonly KpMasteryStatus[] = ['not_started', 'learning', 'mastered', 'review']
