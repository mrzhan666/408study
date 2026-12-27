import { describe, expect, it } from 'vitest'
import { content, getKp, hasKpContent, kpPath, loadKpContent, nextKpToStudy } from './content'
import { SUBJECTS } from './subjects'
import { extractToc } from '../lib/markdown'
import { kpIdToContentPath } from '../lib/contentOrder'

/** 知识点讲解必须包含的七个板块，顺序固定 */
export const REQUIRED_SECTIONS = [
  '一句话概述',
  '核心概念与原理',
  '考点与常见考法',
  '必背公式与结论',
  '易错点',
  '典型例题',
  '关联知识点',
]

describe('知识体系骨架完整性', () => {
  it('四门课共 23 章、124 个知识点', () => {
    expect(content.chapters).toHaveLength(23)
    expect(content.knowledgePoints).toHaveLength(124)
    const bySubject = { DS: [8, 45], CO: [5, 26], OS: [4, 28], CN: [6, 25] } as const
    for (const subject of SUBJECTS) {
      const [chapters, kps] = bySubject[subject.code]
      expect(content.chaptersBySubject[subject.code], subject.code).toHaveLength(chapters)
      expect(content.knowledgePoints.filter((kp) => kp.subject === subject.code), subject.code).toHaveLength(kps)
    }
  })

  it('id 全部唯一，每个知识点都挂在存在的章上，序号与 id 一致', () => {
    const ids = content.knowledgePoints.map((kp) => kp.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const kp of content.knowledgePoints) {
      const chapter = content.chapterById.get(kp.chapterId)
      expect(chapter, `${kp.id} 的章 ${kp.chapterId} 应存在`).toBeDefined()
      expect(chapter?.subject).toBe(kp.subject)
      expect(kp.id).toBe(`${kp.chapterId}.${kp.order}`)
      expect(kp.content).toBe(kpIdToContentPath(kp.id))
    }
  })

  it('知识点按阅读顺序排列：科目 → 章 → 序号，首尾分别是 DS-01.1 与 CN-06.5', () => {
    const ids = content.knowledgePoints.map((kp) => kp.id)
    expect(ids[0]).toBe('DS-01.1')
    expect(ids.at(-1)).toBe('CN-06.5')
    const expected = [...ids].sort((a, b) => {
      const rank = (id: string) => {
        const [subject, rest] = id.split('-')
        const [chapter, kp] = rest.split('.').map(Number)
        return ['DS', 'CO', 'OS', 'CN'].indexOf(subject) * 1e6 + chapter * 1e3 + kp
      }
      return rank(a) - rank(b)
    })
    expect(ids).toEqual(expected)
  })

  it('每章的知识点序号从 1 开始连续', () => {
    for (const [chapterId, kps] of content.kpsByChapter) {
      expect(kps.map((kp) => kp.order), chapterId).toEqual(kps.map((_, i) => i + 1))
    }
    // 每一章都至少有一个知识点
    expect(content.kpsByChapter.size).toBe(content.chapters.length)
  })

  it('重要程度取值合法', () => {
    for (const kp of content.knowledgePoints) {
      expect(['high', 'medium', 'low']).toContain(kp.importance)
    }
  })
})

describe('上一篇 / 下一篇与查询', () => {
  it('首尾知识点分别没有上一篇、下一篇', () => {
    expect(content.neighbors.get('DS-01.1')).toEqual({ prev: null, next: 'DS-01.2' })
    expect(content.neighbors.get('CN-06.5')).toEqual({ prev: 'CN-06.4', next: null })
    // 跨章：DS-01.2 的下一篇是 DS-02.1
    expect(content.neighbors.get('DS-01.2')?.next).toBe('DS-02.1')
  })

  it('getKp 与 kpPath', () => {
    expect(getKp('DS-03.2')?.name).toBe('队列')
    expect(getKp('DS-99.1')).toBeNull()
    expect(getKp(undefined)).toBeNull()
    expect(kpPath('DS-03.2')).toBe('/learn/DS-03.2')
  })

  it('nextKpToStudy：上次读到的在本科目就返回它，否则返回本科目第一篇有讲解的知识点', () => {
    expect(nextKpToStudy('DS', 'DS-02.3')?.id).toBe('DS-02.3')
    expect(nextKpToStudy('DS', 'CO-01.1')?.id).toBe('DS-01.1')
    // 没有上次位置时，返回该科目第一篇有讲解的知识点；全都没有讲解则退回第一篇
    const firstWrittenOS = content.knowledgePoints.find((kp) => kp.subject === 'OS' && hasKpContent(kp.id))
    expect(nextKpToStudy('OS', null)?.id).toBe(firstWrittenOS?.id ?? 'OS-01.1')
  })
})

describe('讲解内容', () => {
  // 所有已编写讲解的知识点（数据驱动，新增讲解自动纳入校验）
  const writtenIds = content.knowledgePoints.filter((kp) => hasKpContent(kp.id)).map((kp) => kp.id)

  it('已编写讲解的知识点确实有内容，未编写的明确显示为无', () => {
    expect(writtenIds.length).toBeGreaterThanOrEqual(11)
    for (const id of writtenIds) expect(hasKpContent(id), id).toBe(true)
    for (const id of ['DS-04.1', 'CO-01.1', 'OS-01.1', 'CN-06.5']) expect(hasKpContent(id), id).toBe(false)
  })

  it('每篇讲解都包含七个固定板块，顺序一致，且至少有 2 道带详细解析的典型例题', async () => {
    for (const id of writtenIds) {
      const markdown = await loadKpContent(id)
      expect(markdown, id).not.toBeNull()
      const toc = extractToc(markdown!, 2)
      expect(toc.map((t) => t.text), id).toEqual(REQUIRED_SECTIONS)

      const text = markdown!
      const exampleCount = text.match(/^### 例题 \d/gm)?.length ?? 0
      expect(exampleCount, `${id} 的典型例题数量`).toBeGreaterThanOrEqual(2)
      // 每道例题都要有详解：选择题用"答案 + 解析"，算法设计题用"设计思想 + 代码 + 复杂度"
      const hasChoice = text.includes('**答案**') && text.includes('**解析**')
      const hasAlgorithm = text.includes('**设计思想**') && text.includes('**代码**') && text.includes('**复杂度**')
      expect(hasChoice || hasAlgorithm, `${id} 的例题缺少解析`).toBe(true)
    }
  })

  it('讲解里的知识点链接都指向存在的知识点', async () => {
    for (const id of writtenIds) {
      const markdown = (await loadKpContent(id))!
      const links = [...markdown.matchAll(/\]\(kp:\/\/([^)]+)\)/g)].map((m) => m[1])
      expect(links.length, id).toBeGreaterThan(0)
      for (const target of links) expect(getKp(target), `${id} 中的链接 ${target}`).not.toBeNull()
    }
  })
})
