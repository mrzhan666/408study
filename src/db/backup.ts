import type { Table } from 'dexie'
import { db, type Synced } from './schema'
import { applyTombstones, mergeRecords, type TombstoneLike } from '../lib/merge'

/**
 * 学习数据的导出与导入（备份文件为 JSON）。
 * 导入有两种方式：
 * - merge：与现有数据按主键合并，updatedAt 新的覆盖旧的，并应用删除墓碑
 *   （换设备后的迁移方式，也是多设备同步功能的基础）
 * - replace：清空现有数据后整体替换
 */

export const BACKUP_FORMAT = 'kaoyan-408-backup'
export const BACKUP_VERSION = 1

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: string
  tables: Record<string, unknown[]>
}

export interface RestoreSummary {
  table: string
  /** 写入（新增或更新）的记录数 */
  written: number
  /** 删除的记录数 */
  removed: number
}

/** 参与备份与同步的表。syncState 与设备/账号绑定，不导出；aiThreads 尚未启用。 */
const SYNCED_TABLES = [
  'settings',
  'kpStatus',
  'studySessions',
  'attempts',
  'reviewSchedules',
  'userQuestions',
  'questionOverrides',
  'favorites',
  'starred',
  'errorReports',
  'plan',
  'flashcardStates',
  'examResults',
  'userPapers',
  'tombstones',
] as const

type SyncedTableName = (typeof SYNCED_TABLES)[number]

/** 各表的中文名称（设置页的导入预览用） */
export const SYNCED_TABLE_LABELS: Record<SyncedTableName, string> = {
  settings: '设置',
  kpStatus: '知识点状态',
  studySessions: '学习时长',
  attempts: '做题记录',
  reviewSchedules: '复习计划',
  userQuestions: '我录入的题目',
  questionOverrides: '对内置题目的修改',
  favorites: '收藏',
  starred: '重点题',
  errorReports: '题目报错',
  plan: '学习计划',
  flashcardStates: '背诵卡片',
  examResults: '模考成绩',
  userPapers: '我导入的试卷',
  tombstones: '删除记录',
}

/** 备份/同步时对数据表的统一访问（所有表都以字符串字段为主键） */
interface SyncedTable {
  name: string
  keyPath: string
  toArray(): Promise<Synced[]>
  clear(): Promise<void>
  bulkPut(records: readonly Synced[]): Promise<void>
  bulkDelete(keys: readonly string[]): Promise<void>
}

// Dexie 的 Table 在主键类型上不协变，不能把各个具体类型的表直接放进同一个 Record，
// 所以在这里为每张表包一层；Synced 与具体记录类型之间的转换只发生在这一处。
function asSyncedTable<T extends Synced>(table: Table<T, string, T>): SyncedTable {
  const keyPath = table.schema.primKey.keyPath
  if (typeof keyPath !== 'string') throw new Error(`表 ${table.name} 没有主键字段`)
  return {
    name: table.name,
    keyPath,
    toArray: async () => table.toArray(),
    clear: async () => {
      await table.clear()
    },
    bulkPut: async (records) => {
      await table.bulkPut(records as T[])
    },
    bulkDelete: async (keys) => {
      await table.bulkDelete([...keys])
    },
  }
}

const syncedTables: Record<SyncedTableName, SyncedTable> = {
  settings: asSyncedTable(db.settings),
  kpStatus: asSyncedTable(db.kpStatus),
  studySessions: asSyncedTable(db.studySessions),
  attempts: asSyncedTable(db.attempts),
  reviewSchedules: asSyncedTable(db.reviewSchedules),
  userQuestions: asSyncedTable(db.userQuestions),
  questionOverrides: asSyncedTable(db.questionOverrides),
  favorites: asSyncedTable(db.favorites),
  starred: asSyncedTable(db.starred),
  errorReports: asSyncedTable(db.errorReports),
  plan: asSyncedTable(db.plan),
  flashcardStates: asSyncedTable(db.flashcardStates),
  examResults: asSyncedTable(db.examResults),
  userPapers: asSyncedTable(db.userPapers),
  tombstones: asSyncedTable(db.tombstones),
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 取某张表记录的主键 */
function keyOfRecord(table: SyncedTable): (record: Synced) => string {
  return (record) => String(Reflect.get(record, table.keyPath))
}

/** 只保留带主键字段的记录，其余（损坏的、旧格式的）跳过 */
function validRecords(table: SyncedTable, raw: readonly unknown[]): Synced[] {
  return raw.filter((r): r is Synced => isObject(r) && typeof Reflect.get(r, table.keyPath) !== 'undefined')
}

/** 从记录中挑出格式正确的墓碑 */
function validTombstones(raw: readonly unknown[]): TombstoneLike[] {
  return raw.filter(
    (t): t is TombstoneLike => isObject(t) && typeof t.key === 'string' && typeof t.deletedAt === 'number',
  )
}

/** 导出全部学习数据 */
export async function createBackup(): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {}
  for (const name of SYNCED_TABLES) {
    tables[name] = await syncedTables[name].toArray()
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tables }
}

/** 下载为本地文件 */
export function downloadBackup(backup: BackupFile): void {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `kaoyan-408-backup-${backup.exportedAt.slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** 解析并校验备份文件内容；不是本应用的备份时抛出带中文提示的错误 */
export function parseBackup(text: string): BackupFile {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('文件不是有效的 JSON')
  }
  if (!isObject(raw) || raw.format !== BACKUP_FORMAT) {
    throw new Error('这不是 408 学习平台的备份文件')
  }
  // 版本检查放在结构检查之前：更新版本导出的备份，内部结构可能已经不同，应先提示更新网站
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) {
    throw new Error('备份文件的版本无法识别（可能来自更新版本的应用），请先更新网站')
  }
  if (!isObject(raw.tables)) throw new Error('备份文件缺少学习数据，文件可能已损坏')
  if (typeof raw.exportedAt !== 'string') throw new Error('备份文件缺少导出时间')
  const tables: Record<string, unknown[]> = {}
  for (const [name, value] of Object.entries(raw.tables)) {
    if (Array.isArray(value)) tables[name] = value
  }
  return { format: BACKUP_FORMAT, version: raw.version, exportedAt: raw.exportedAt, tables }
}

/** 备份中各表的记录数（用于导入前预览） */
export function countBackupRecords(backup: BackupFile): Record<string, number> {
  const result: Record<string, number> = {}
  for (const name of SYNCED_TABLES) {
    const n = backup.tables[name]?.length ?? 0
    if (n > 0) result[name] = n
  }
  return result
}

/**
 * 导入备份。
 * merge：与现有数据合并（新者胜，应用墓碑）；replace：清空后整体替换。
 * 整个过程在一个事务里完成，中途失败会整体回滚，不会留下半截数据。
 */
export async function restoreBackup(backup: BackupFile, mode: 'merge' | 'replace'): Promise<RestoreSummary[]> {
  const summary: RestoreSummary[] = []

  await db.transaction('rw', [...SYNCED_TABLES], async () => {
    // 两边的删除墓碑都要用上：本机的墓碑防止旧备份把已删除的记录带回来，
    // 备份里的墓碑负责删除本机上较旧的记录
    const tombstones = [
      ...validTombstones(await syncedTables.tombstones.toArray()),
      ...validTombstones(backup.tables.tombstones ?? []),
    ]

    for (const name of SYNCED_TABLES) {
      const table = syncedTables[name]
      const keyOf = keyOfRecord(table)
      const incoming = validRecords(table, backup.tables[name] ?? [])

      if (mode === 'replace') {
        await table.clear()
        await table.bulkPut(incoming)
        summary.push({ table: name, written: incoming.length, removed: 0 })
        continue
      }

      const local = await table.toArray()
      const localByKey = new Map(local.map((record) => [keyOf(record), record] as const))
      let merged = mergeRecords(local, incoming, keyOf)
      // 墓碑表本身不应用墓碑
      if (name !== 'tombstones') merged = applyTombstones(merged, tombstones, name, keyOf)

      // 只写回真正有变化的记录：新来的，或比本机新的
      const changed = merged.filter((record) => {
        const before = localByKey.get(keyOf(record))
        return !before || record.updatedAt > before.updatedAt
      })
      const mergedKeys = new Set(merged.map(keyOf))
      const removed = [...localByKey.keys()].filter((key) => !mergedKeys.has(key))

      if (removed.length > 0) await table.bulkDelete(removed)
      if (changed.length > 0) await table.bulkPut(changed)
      summary.push({ table: name, written: changed.length, removed: removed.length })
    }
  })
  return summary
}
