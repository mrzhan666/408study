import { describe, expect, it } from 'vitest'
import { parseChapter, parseKnowledgePoint } from './validate'

const validKp = {
  id: 'DS-03.2',
  subject: 'DS',
  chapterId: 'DS-03',
  name: '队列',
  order: 2,
  importance: 'medium',
  content: 'content/knowledge/DS/DS-03-02.md',
}

describe('parseChapter', () => {
  it('合法的章文件', () => {
    expect(parseChapter({ id: 'DS-03', subject: 'DS', name: '栈、队列和数组', order: 3 })).toEqual({
      id: 'DS-03',
      subject: 'DS',
      name: '栈、队列和数组',
      order: 3,
    })
  })

  it('拒绝格式错误的内容', () => {
    expect(parseChapter(null)).toBeNull()
    expect(parseChapter([])).toBeNull()
    expect(parseChapter({ id: 'DS-3', subject: 'DS', name: 'x', order: 3 })).toBeNull()
    // id 前缀与 subject 不一致
    expect(parseChapter({ id: 'CO-03', subject: 'DS', name: 'x', order: 3 })).toBeNull()
    expect(parseChapter({ id: 'DS-03', subject: 'XX', name: 'x', order: 3 })).toBeNull()
    expect(parseChapter({ id: 'DS-03', subject: 'DS', name: '', order: 3 })).toBeNull()
    expect(parseChapter({ id: 'DS-03', subject: 'DS', name: 'x', order: 0 })).toBeNull()
  })
})

describe('parseKnowledgePoint', () => {
  it('合法的知识点文件，summary 可选', () => {
    expect(parseKnowledgePoint(validKp)).toEqual(validKp)
    expect(parseKnowledgePoint({ ...validKp, summary: '循环队列' })).toMatchObject({ summary: '循环队列' })
  })

  it('拒绝 id 与 chapterId 不对应、字段类型错误的内容', () => {
    expect(parseKnowledgePoint({ ...validKp, chapterId: 'DS-02' })).toBeNull()
    expect(parseKnowledgePoint({ ...validKp, subject: 'CO' })).toBeNull()
    expect(parseKnowledgePoint({ ...validKp, importance: 'hot' })).toBeNull()
    expect(parseKnowledgePoint({ ...validKp, order: 2.5 })).toBeNull()
    // id 里的序号（DS-03.2）与 order 不一致
    expect(parseKnowledgePoint({ ...validKp, order: 3 })).toBeNull()
    expect(parseKnowledgePoint({ ...validKp, content: 'DS-03-02.md' })).toBeNull()
    expect(parseKnowledgePoint({ ...validKp, summary: 123 })).toBeNull()
    expect(parseKnowledgePoint('not an object')).toBeNull()
  })
})
