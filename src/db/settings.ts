import { useLiveQuery } from 'dexie-react-hooks'
import { db, type AppSettings } from './schema'
import { putSynced } from './synced'

export const DEFAULT_EXAM_DATE = '2027-12-25'
export const DEFAULT_TARGET_SCORE = 135

/** 数据库里还没有设置记录时使用的默认值 */
export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  examDate: DEFAULT_EXAM_DATE,
  targetScore: DEFAULT_TARGET_SCORE,
  theme: 'system',
  lastKpId: null,
  updatedAt: 0,
}

/** 读取全局设置（响应式）；首次打开、尚未写入过时返回默认值 */
export function useSettings(): AppSettings {
  const settings = useLiveQuery(() => db.settings.get('app'), [], undefined)
  return settings ?? DEFAULT_SETTINGS
}

/** 修改部分设置并保存（未传的字段保持不变） */
export async function updateSettings(patch: Partial<Omit<AppSettings, 'id'>>): Promise<void> {
  const current = (await db.settings.get('app')) ?? DEFAULT_SETTINGS
  await putSynced(db.settings, { ...current, ...patch, id: 'app' })
}
