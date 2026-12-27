import { describe, expect, it } from 'vitest'
import { makeSnippet, searchItems, splitQuery } from './search'

const docs = [
  { id: 'kp-1', kind: 'kp', title: '队列', text: '循环队列（判空判满）、链队列、双端队列', keywords: 'DS-03.2 栈、队列和数组' },
  { id: 'kp-2', kind: 'kp', title: '队列的应用', text: '层次遍历、缓冲区、广度优先搜索', keywords: 'DS-03.4' },
  { id: 'q-1', kind: 'question', title: '题目 DS-03-010', text: '循环队列的队满条件是 (rear + 1) % m == front', keywords: '原创 循环队列' },
  { id: 'q-2', kind: 'question', title: '题目 DS-02-021', text: '单链表中指针 p 所指结点之后插入 s 所指结点', keywords: '原创 单链表 插入' },
]

describe('全局搜索', () => {
  it('关键词按空白拆分并统一为小写；空输入没有关键词', () => {
    expect(splitQuery('  循环 队列 ')).toEqual(['循环', '队列'])
    expect(splitQuery('DS-03')).toEqual(['ds-03'])
    expect(splitQuery('   ')).toEqual([])
  })

  it('按命中位置打分：标题完全相同 > 标题开头 > 标题包含 > 正文或附加字段', () => {
    const ids = searchItems(docs, '队列').map((hit) => hit.item.id)
    expect(ids).toEqual(['kp-1', 'kp-2', 'q-1'])
    const scores = Object.fromEntries(searchItems(docs, '队列').map((hit) => [hit.item.id, hit.score]))
    expect(scores['kp-1']).toBe(100)
    expect(scores['kp-2']).toBe(80)
    expect(scores['q-1']).toBe(50) // 正文 30 + 附加字段 20
  })

  it('多个关键词必须同时命中；不区分大小写', () => {
    expect(searchItems(docs, '队列 应用').map((hit) => hit.item.id)).toEqual(['kp-2'])
    expect(searchItems(docs, '链队列 循环').map((hit) => hit.item.id)).toEqual(['kp-1'])
    expect(searchItems(docs, '队列 二叉树')).toEqual([])
    expect(searchItems(docs, 'ds-03.2').map((hit) => hit.item.id)).toEqual(['kp-1'])
  })

  it('空搜索返回空数组；limit 限制结果数量', () => {
    expect(searchItems(docs, '')).toEqual([])
    expect(searchItems(docs, '原创', 1)).toHaveLength(1)
  })

  it('摘要取第一处命中位置附近，并去掉 Markdown 符号', () => {
    expect(makeSnippet('循环队列的队满条件是 (rear + 1) % m == front', '队满')).toBe('循环队列的队满条件是 (rear + 1) % m == front')
    const longText = `${'A'.repeat(40)}顺序存储${'B'.repeat(40)}`
    expect(makeSnippet(longText, '顺序存储')).toBe(`…${'A'.repeat(30)}顺序存储${'B'.repeat(30)}…`)
    expect(makeSnippet('```c\nint x;\n```\n**头结点**的作用', '头结点')).toBe('（代码略） 头结点 的作用')
    expect(makeSnippet('没有命中的短文本', 'xyz')).toBe('没有命中的短文本')
  })
})
