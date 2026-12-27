import type { IndexableType, Table } from 'dexie'
import { db, type Synced } from './schema'

/**
 * 带时间戳的写入与带墓碑的删除。
 * 所有学习数据的增删改都应经过这里，保证备份导入和多设备同步时能正确合并。
 */

/** 调用方不需要（也不应该）自己填 updatedAt，由这里统一盖上 */
type Unstamped<T> = Omit<T, 'updatedAt'>

// 泛型保留表的真实类型（Dexie 的 Table 在主键类型上不协变，不能统一成 Table<Synced>）；
// NoInfer 让 T 只由 table 决定，record 必须严格符合该表的记录类型。

/** 写入（或覆盖）一条记录，并盖上当前时间戳 */
export async function putSynced<T extends Synced, K extends IndexableType>(
  table: Table<T, K, T>,
  record: NoInfer<Unstamped<T>>,
): Promise<void> {
  const stamped = { ...record, updatedAt: Date.now() } as T
  await table.put(stamped)
}

/** 批量写入并盖上时间戳 */
export async function bulkPutSynced<T extends Synced, K extends IndexableType>(
  table: Table<T, K, T>,
  records: readonly NoInfer<Unstamped<T>>[],
): Promise<void> {
  if (records.length === 0) return
  const now = Date.now()
  const stamped = records.map((r) => ({ ...r, updatedAt: now })) as T[]
  await table.bulkPut(stamped)
}

/** 删除一条记录，并留下墓碑，避免其他设备把这条已删除的记录再同步回来 */
export async function deleteSynced<T extends Synced, K extends IndexableType>(
  table: Table<T, K, T>,
  key: K,
): Promise<void> {
  await db.transaction('rw', table, db.tombstones, async () => {
    await table.delete(key)
    const now = Date.now()
    await db.tombstones.put({ key: `${table.name}:${String(key)}`, deletedAt: now, updatedAt: now })
  })
}
