import { describe, expect, it } from 'vitest'
import { applyTombstones, mergeRecords } from './merge'

interface Rec {
  id: string
  value: number
  updatedAt: number
}

const keyOf = (r: Rec) => r.id
const rec = (id: string, value: number, updatedAt: number): Rec => ({ id, value, updatedAt })

describe('mergeRecords：按主键合并，新者胜', () => {
  it('不同键的记录全部保留', () => {
    const local = [rec('a', 1, 100)]
    const incoming = [rec('b', 2, 50)]
    expect(mergeRecords(local, incoming, keyOf)).toEqual([rec('a', 1, 100), rec('b', 2, 50)])
  })

  it('同一个键保留 updatedAt 较新的记录', () => {
    const local = [rec('a', 1, 100), rec('b', 1, 300)]
    const incoming = [rec('a', 2, 200), rec('b', 2, 250)]
    expect(mergeRecords(local, incoming, keyOf)).toEqual([rec('a', 2, 200), rec('b', 1, 300)])
  })

  it('时间戳相同时保留本地记录，不做无谓覆盖', () => {
    const local = [rec('a', 1, 100)]
    expect(mergeRecords(local, [rec('a', 2, 100)], keyOf)).toEqual([rec('a', 1, 100)])
  })

  it('电脑和手机各自离线作答后可以自动合并', () => {
    const laptop = [rec('q1', 1, 1_000), rec('q2', 1, 1_100)]
    const phone = [rec('q3', 1, 1_050), rec('q2', 0, 1_200)]
    const merged = mergeRecords(laptop, phone, keyOf)
    expect(merged).toHaveLength(3)
    // q2 两边都做过，以手机上较新的那次为准
    expect(merged.find((r) => r.id === 'q2')?.value).toBe(0)
  })
})

describe('applyTombstones：应用删除墓碑', () => {
  it('被墓碑标记且不比墓碑新的记录被删除', () => {
    const records = [rec('a', 1, 100), rec('b', 1, 100), rec('c', 1, 100)]
    const tombstones = [
      { key: 'attempts:a', deletedAt: 200 },
      { key: 'attempts:c', deletedAt: 90 },
    ]
    // a 被删除；c 的记录比墓碑新（删除后又重新创建），保留
    expect(applyTombstones(records, tombstones, 'attempts', keyOf).map((r) => r.id)).toEqual(['b', 'c'])
  })

  it('只应用对应表的墓碑，不影响其他表的同键记录', () => {
    const records = [rec('a', 1, 100)]
    expect(applyTombstones(records, [{ key: 'favorites:a', deletedAt: 200 }], 'attempts', keyOf)).toHaveLength(1)
  })

  it('同一个键有多条墓碑时以最晚的为准', () => {
    const records = [rec('a', 1, 150)]
    expect(applyTombstones(records, [{ key: 't:a', deletedAt: 120 }, { key: 't:a', deletedAt: 180 }], 't', keyOf)).toHaveLength(0)
    expect(applyTombstones(records, [{ key: 't:a', deletedAt: 120 }, { key: 't:a', deletedAt: 180 }], 't', keyOf)).toEqual([])
  })

  it('没有相关墓碑时原样返回', () => {
    const records = [rec('a', 1, 100)]
    expect(applyTombstones(records, [], 'attempts', keyOf)).toEqual(records)
  })
})
