export interface Stamped {
  updatedAt: number
}

export interface TombstoneLike {
  key: string
  deletedAt: number
}

/**
 * 按主键合并两批记录：同一个键保留 updatedAt 较新的那条，不同键全部保留。
 * 备份导入与多设备同步共用这一套规则：电脑和手机各自离线作答后，联网同步时自动合并，不需要手动处理冲突。
 */
export function mergeRecords<T extends Stamped>(
  local: readonly T[],
  incoming: readonly T[],
  keyOf: (record: T) => string,
): T[] {
  const byKey = new Map<string, T>()
  for (const record of local) byKey.set(keyOf(record), record)
  for (const record of incoming) {
    const key = keyOf(record)
    const existing = byKey.get(key)
    // 没有，或者比本地新，才覆盖；时间戳相同（同一份记录）时保留本地，避免无谓改写
    if (!existing || record.updatedAt > existing.updatedAt) byKey.set(key, record)
  }
  return [...byKey.values()]
}

/**
 * 应用删除墓碑：被墓碑标记、且记录本身不比墓碑更"新"的，一律删除。
 * （记录比墓碑新，说明删除之后又在别的设备上重新创建或修改过，应保留。）
 */
export function applyTombstones<T extends Stamped>(
  records: readonly T[],
  tombstones: readonly TombstoneLike[],
  tableName: string,
  keyOf: (record: T) => string,
): T[] {
  const prefix = `${tableName}:`
  const deletedAt = new Map<string, number>()
  for (const t of tombstones) {
    if (!t.key.startsWith(prefix)) continue
    const key = t.key.slice(prefix.length)
    deletedAt.set(key, Math.max(deletedAt.get(key) ?? 0, t.deletedAt))
  }
  if (deletedAt.size === 0) return [...records]
  return records.filter((record) => {
    const at = deletedAt.get(keyOf(record))
    return at === undefined || record.updatedAt > at
  })
}
