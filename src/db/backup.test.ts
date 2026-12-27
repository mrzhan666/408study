import { describe, expect, it } from 'vitest'
import { BACKUP_FORMAT, countBackupRecords, parseBackup } from './backup'

const base = {
  format: BACKUP_FORMAT,
  version: 1,
  exportedAt: '2027-03-01T08:00:00.000Z',
}

describe('parseBackup：解析并校验备份文件', () => {
  it('合法的备份文件', () => {
    const text = JSON.stringify({ ...base, tables: { kpStatus: [{ kpId: 'DS-01.1' }], attempts: [] } })
    expect(parseBackup(text)).toEqual({ ...base, tables: { kpStatus: [{ kpId: 'DS-01.1' }], attempts: [] } })
  })

  it('不是 JSON 时给出中文提示', () => {
    expect(() => parseBackup('{ 不是 json')).toThrow('文件不是有效的 JSON')
  })

  it('不是本应用的备份文件', () => {
    expect(() => parseBackup('{"hello":1}')).toThrow('这不是 408 学习平台的备份文件')
    // format 对但缺少学习数据：文件损坏
    expect(() => parseBackup(JSON.stringify({ ...base, tables: 'x' }))).toThrow('备份文件缺少学习数据')
    expect(() => parseBackup(JSON.stringify({ ...base }))).toThrow('备份文件缺少学习数据')
  })

  it('来自更新版本的备份拒绝导入，并且优先于结构检查', () => {
    expect(() => parseBackup(JSON.stringify({ ...base, version: 99 }))).toThrow('请先更新网站')
    expect(() => parseBackup(JSON.stringify({ ...base, version: 99, tables: {} }))).toThrow('请先更新网站')
    expect(() => parseBackup(JSON.stringify({ ...base, version: '1' }))).toThrow('请先更新网站')
  })

  it('缺少导出时间', () => {
    expect(() => parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1, tables: {} }))).toThrow(
      '备份文件缺少导出时间',
    )
  })

  it('只保留值为数组的表', () => {
    const text = JSON.stringify({ ...base, tables: { attempts: [1, 2], broken: 'oops' } })
    expect(parseBackup(text).tables).toEqual({ attempts: [1, 2] })
  })
})

describe('countBackupRecords：导入前的预览', () => {
  it('只列出有记录的表', () => {
    const backup = parseBackup(JSON.stringify({ ...base, tables: { attempts: [1, 2, 3], kpStatus: [], favorites: [1] } }))
    expect(countBackupRecords(backup)).toEqual({ attempts: 3, favorites: 1 })
  })
})
