// 本地存储层的集成测试：用 fake-indexeddb 模拟浏览器的 IndexedDB，真实地走一遍读写、备份与恢复。
// 注意：这个副作用导入必须排在最前面，要先有 indexedDB 全局对象，再加载数据库定义。
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, type KpStatusRecord, type Tombstone } from './schema'
import { deleteSynced, putSynced } from './synced'
import { BACKUP_FORMAT, createBackup, restoreBackup, type BackupFile } from './backup'
import { markKpStudied, setKpStatus } from './kpStatus'
import { addStudySeconds } from './studySession'
import { updateSettings } from './settings'

/** 每个测试都从空数据库开始 */
beforeEach(async () => {
  await db.delete()
  await db.open()
})

/** 直接写入带指定时间戳的记录（绕过自动盖章），用来构造"新旧"关系 */
function kpRow(kpId: string, status: KpStatusRecord['status'], updatedAt: number): KpStatusRecord {
  return { kpId, status, mastery: 0, manual: false, lastStudiedAt: null, updatedAt }
}

function backupWith(tables: Record<string, unknown[]>): BackupFile {
  return { format: BACKUP_FORMAT, version: 1, exportedAt: '2027-03-01T00:00:00.000Z', tables }
}

describe('本地存储：读写与状态流转', () => {
  it('修改设置时只改动指定字段，其余保留默认值，并盖上更新时间', async () => {
    await updateSettings({ targetScore: 140 })
    const saved = await db.settings.get('app')
    expect(saved).toMatchObject({ id: 'app', examDate: '2027-12-25', targetScore: 140, theme: 'system', lastKpId: null })
    expect(saved!.updatedAt).toBeGreaterThan(0)
  })

  it('首次阅读的知识点自动变为"学习中"；手动设置后，阅读不再改写状态', async () => {
    await markKpStudied('DS-01.1')
    expect(await db.kpStatus.get('DS-01.1')).toMatchObject({ status: 'learning', manual: false })

    await setKpStatus('DS-01.1', 'mastered')
    expect(await db.kpStatus.get('DS-01.1')).toMatchObject({ status: 'mastered', manual: true })

    await markKpStudied('DS-01.1')
    expect(await db.kpStatus.get('DS-01.1')).toMatchObject({ status: 'mastered', manual: true })
    // 没有记录的知识点仍然是"未开始"，不会因为阅读别的知识点而产生记录
    expect(await db.kpStatus.get('DS-02.1')).toBeUndefined()
  })

  it('学习时长按自然日累加，不同日期互不影响', async () => {
    await addStudySeconds('2027-03-01', 15)
    await addStudySeconds('2027-03-01', 20)
    await addStudySeconds('2027-03-02', 7)
    expect(await db.studySessions.get('2027-03-01')).toMatchObject({ durationSec: 35 })
    expect(await db.studySessions.get('2027-03-02')).toMatchObject({ durationSec: 7 })
    // 不足 1 秒的忽略
    await addStudySeconds('2027-03-03', 0)
    expect(await db.studySessions.get('2027-03-03')).toBeUndefined()
  })

  it('删除记录时留下墓碑，键为"表名:主键"', async () => {
    await putSynced(db.kpStatus, kpRow('DS-01.1', 'learning', 0))
    await deleteSynced(db.kpStatus, 'DS-01.1')
    expect(await db.kpStatus.get('DS-01.1')).toBeUndefined()
    const tombstone: Tombstone | undefined = await db.tombstones.get('kpStatus:DS-01.1')
    expect(tombstone?.deletedAt).toBeGreaterThan(0)
    expect(tombstone?.updatedAt).toBe(tombstone?.deletedAt)
  })
})

describe('备份与恢复', () => {
  it('导出的文件包含全部学习数据；清空后整体恢复，数据与导出时完全一致', async () => {
    await updateSettings({ targetScore: 140, lastKpId: 'DS-01.2' })
    await setKpStatus('DS-01.1', 'mastered')
    await addStudySeconds('2027-03-01', 66)
    await db.favorites.put({ questionId: 'q1', updatedAt: 1 })

    const backup = await createBackup()
    expect(backup.format).toBe('kaoyan-408-backup')
    expect(backup.tables.settings).toHaveLength(1)
    expect(backup.tables.kpStatus).toHaveLength(1)
    expect(backup.tables.studySessions).toHaveLength(1)
    expect(backup.tables.favorites).toHaveLength(1)
    // 备份文件是纯 JSON，不依赖浏览器内部对象
    expect(() => JSON.parse(JSON.stringify(backup))).not.toThrow()

    // 模拟换了一台新设备：空数据库
    await db.delete()
    await db.open()
    expect(await db.kpStatus.count()).toBe(0)

    const summary = await restoreBackup(backup, 'replace')
    expect(summary.find((s) => s.table === 'kpStatus')).toMatchObject({ written: 1, removed: 0 })
    expect(await db.settings.get('app')).toMatchObject({ targetScore: 140, lastKpId: 'DS-01.2' })
    expect(await db.kpStatus.toArray()).toEqual(backup.tables.kpStatus)
    expect(await db.studySessions.toArray()).toEqual(backup.tables.studySessions)
    expect(await db.favorites.toArray()).toEqual(backup.tables.favorites)
  })

  it('合并：同一条以较新的为准，新记录补进来，旧备份不会让已删除的记录"复活"', async () => {
    // 本机：A 已更新（200），B 已删除（墓碑 300），D 在删除之后又被重建（400，晚于备份里的墓碑 350）
    await db.kpStatus.bulkPut([
      kpRow('A', 'mastered', 200),
      kpRow('D', 'learning', 400),
    ])
    await db.tombstones.put({ key: 'kpStatus:B', deletedAt: 300, updatedAt: 300 })
    const localA = await db.kpStatus.get('A')

    // 旧备份：A 是旧状态（100），B 还在（150），C 是本机没有的（50），里面还有一条 D 的旧墓碑（350）
    const backup = backupWith({
      kpStatus: [kpRow('A', 'learning', 100), kpRow('B', 'learning', 150), kpRow('C', 'learning', 50)],
      tombstones: [{ key: 'kpStatus:D', deletedAt: 350, updatedAt: 350 }],
    })

    const summary = await restoreBackup(backup, 'merge')
    expect(summary.find((s) => s.table === 'kpStatus')).toMatchObject({ written: 1, removed: 0 })

    // A 保留本机较新的版本
    expect((await db.kpStatus.get('A'))?.status).toBe('mastered')
    expect((await db.kpStatus.get('A'))?.updatedAt).toBe(localA?.updatedAt)
    // B 不会被旧备份恢复
    expect(await db.kpStatus.get('B')).toBeUndefined()
    // C 是新记录，补进来
    expect((await db.kpStatus.get('C'))?.updatedAt).toBe(50)
    // D 比备份里的墓碑新，保留
    expect((await db.kpStatus.get('D'))?.status).toBe('learning')
    // 备份里的墓碑也同步进来，以后在别的设备上也不会把 D 的旧记录带回来
    expect(await db.tombstones.get('kpStatus:D')).toMatchObject({ deletedAt: 350 })
  })

  it('合并：备份里较新的记录覆盖本机旧的；备份中的墓碑会删除本机较旧的记录', async () => {
    await db.kpStatus.bulkPut([kpRow('A', 'learning', 100), kpRow('B', 'learning', 100)])
    const backup = backupWith({
      kpStatus: [kpRow('A', 'mastered', 900)],
      tombstones: [{ key: 'kpStatus:B', deletedAt: 800, updatedAt: 800 }],
    })
    const summary = await restoreBackup(backup, 'merge')
    expect(summary.find((s) => s.table === 'kpStatus')).toMatchObject({ written: 1, removed: 1 })
    expect(await db.kpStatus.get('A')).toMatchObject({ status: 'mastered', updatedAt: 900 })
    expect(await db.kpStatus.get('B')).toBeUndefined()
  })

  it('损坏的记录（不是对象、缺少主键）会被跳过，不影响其余记录', async () => {
    const backup = backupWith({
      kpStatus: [kpRow('A', 'learning', 100), 'oops', 42, { noKey: true }, null],
    })
    const summary = await restoreBackup(backup, 'replace')
    expect(summary.find((s) => s.table === 'kpStatus')?.written).toBe(1)
    expect(await db.kpStatus.toArray()).toHaveLength(1)
  })

  it('整体替换会清空本机原有的数据', async () => {
    await db.kpStatus.bulkPut([kpRow('A', 'learning', 100), kpRow('B', 'learning', 100)])
    await restoreBackup(backupWith({ kpStatus: [kpRow('C', 'learning', 1)] }), 'replace')
    expect((await db.kpStatus.toArray()).map((r) => r.kpId)).toEqual(['C'])
  })
})
