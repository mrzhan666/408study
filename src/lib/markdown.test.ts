import { describe, expect, it } from 'vitest'
import { extractToc, headingAnchorId } from './markdown'

const sample = [
  '## 一句话概述',
  '正文',
  '## 核心概念与原理',
  '```c',
  '## 这行在代码块里，不是标题',
  '```',
  '### 三级标题不进目录',
  '## 必背公式与结论',
  '## 典型例题', // 行号从 1 开始：第 9 行
].join('\n')

describe('extractToc：从 Markdown 提取目录', () => {
  it('只提取二级标题，跳过代码块里的内容', () => {
    const toc = extractToc(sample, 2)
    expect(toc.map((t) => t.text)).toEqual(['一句话概述', '核心概念与原理', '必背公式与结论', '典型例题'])
  })

  it('锚点 id 用标题所在的行号（从 1 开始）', () => {
    const toc = extractToc(sample, 2)
    expect(toc.map((t) => t.id)).toEqual(['l1', 'l3', 'l8', 'l9'])
    expect(toc[0].line).toBe(1)
    expect(toc[3].depth).toBe(2)
  })

  it('提高 maxDepth 可以包含三级标题', () => {
    expect(extractToc(sample, 3).map((t) => t.text)).toContain('三级标题不进目录')
  })

  it('清理标题里的行内代码、加粗和链接', () => {
    const md = '## 顺序表 `SqList` 的 **插入** 与 [链表](kp://DS-02.3) ##'
    expect(extractToc(md)[0].text).toBe('顺序表 SqList 的 插入 与 链表')
  })

  it('没有标题时返回空数组', () => {
    expect(extractToc('只有正文')).toEqual([])
  })
})

describe('headingAnchorId：与 extractToc 的 id 规则一致', () => {
  it('line 为空时不生成 id', () => {
    expect(headingAnchorId(9)).toBe('l9')
    expect(headingAnchorId(undefined)).toBeUndefined()
  })
})
