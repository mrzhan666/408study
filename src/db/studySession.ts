import { useLiveQuery } from 'dexie-react-hooks'
import { db, type StudySession } from './schema'

/** 全部学习时长记录（响应式），学习数据页画热力图用 */
export function useStudySessions(): StudySession[] | undefined {
  return useLiveQuery(() => db.studySessions.toArray(), [], undefined)
}

/** 把学习时长（秒）累加到某一天；同一天多次调用会累加 */
export async function addStudySeconds(dateKey: string, seconds: number): Promise<void> {
  const whole = Math.floor(seconds)
  if (whole <= 0) return
  await db.transaction('rw', db.studySessions, async () => {
    const existing = await db.studySessions.get(dateKey)
    await db.studySessions.put({
      date: dateKey,
      durationSec: (existing?.durationSec ?? 0) + whole,
      updatedAt: Date.now(),
    })
  })
}
