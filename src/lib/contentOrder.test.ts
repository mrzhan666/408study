import { describe, expect, it } from 'vitest'
import {
  buildNeighbors,
  contentPathToKpId,
  getNeighbors,
  kpIdToContentPath,
  parseKpId,
  sortChapters,
  sortKnowledgePoints,
} from './contentOrder'
import type { Chapter, KnowledgePoint } from '../data/types'

describe('知识点 id 与文件路径', () => {
  it('parseKpId', () => {
    expect(parseKpId('DS-03.2')).toEqual({ subject: 'DS', chapterId: 'DS-03', order: 2 })
    expect(parseKpId('CN-05.10')).toEqual({ subject: 'CN', chapterId: 'CN-05', order: 10 })
    expect(parseKpId('XX-01.1')).toBeNull()
    expect(parseKpId('DS-1.1')).toBeNull()
    expect(parseKpId('DS-01')).toBeNull()
  })

  it('kpIdToContentPath：序号补足两位', () => {
    expect(kpIdToContentPath('DS-03.2')).toBe('content/knowledge/DS/DS-03-02.md')
    expect(kpIdToContentPath('DS-05.10')).toBe('content/knowledge/DS/DS-05-10.md')
    expect(kpIdToContentPath('bad')).toBeNull()
  })

  it('文件路径与知识点 id 可以互相转换', () => {
    for (const id of ['DS-01.1', 'DS-03.5', 'CO-02.4', 'OS-02.10', 'CN-06.5']) {
      expect(contentPathToKpId(kpIdToContentPath(id)!)).toBe(id)
    }
    expect(contentPathToKpId('content/knowledge/DS/DS-03-2.md')).toBeNull()
  })
})

describe('排序', () => {
  const chapter = (id: string, subject: Chapter['subject'], order: number): Chapter => ({ id, subject, name: id, order })
  const kp = (id: string, chapterId: string, order: number): KnowledgePoint => ({
    id,
    subject: chapterId.split('-')[0] as Chapter['subject'],
    chapterId,
    name: id,
    order,
    importance: 'low',
    content: '',
  })

  it('章节按科目顺序、再按章 order 排序', () => {
    const sorted = sortChapters([chapter('OS-02', 'OS', 2), chapter('DS-03', 'DS', 3), chapter('DS-01', 'DS', 1), chapter('CO-01', 'CO', 1)])
    expect(sorted.map((c) => c.id)).toEqual(['DS-01', 'DS-03', 'CO-01', 'OS-02'])
  })

  it('知识点按科目 → 章 → 序号排序，跨章时顺序也正确', () => {
    const kps = [kp('DS-02.1', 'DS-02', 1), kp('DS-01.2', 'DS-01', 2), kp('DS-01.1', 'DS-01', 1), kp('OS-01.1', 'OS-01', 1)]
    const sorted = sortKnowledgePoints(kps, new Map([['DS-01', 1], ['DS-02', 2], ['OS-01', 1]]))
    expect(sorted.map((k) => k.id)).toEqual(['DS-01.1', 'DS-01.2', 'DS-02.1', 'OS-01.1'])
  })
})

describe('上一篇 / 下一篇', () => {
  it('getNeighbors', () => {
    const ids = ['a', 'b', 'c']
    expect(getNeighbors(ids, 'a')).toEqual({ prev: null, next: 'b' })
    expect(getNeighbors(ids, 'b')).toEqual({ prev: 'a', next: 'c' })
    expect(getNeighbors(ids, 'c')).toEqual({ prev: 'b', next: null })
    expect(getNeighbors(ids, 'zzz')).toEqual({ prev: null, next: null })
  })

  it('buildNeighbors 与逐个计算结果一致', () => {
    const ids = ['a', 'b', 'c', 'd']
    const map = buildNeighbors(ids)
    for (const id of ids) expect(map.get(id)).toEqual(getNeighbors(ids, id))
    expect(map.get('zzz')).toBeUndefined()
  })
})
