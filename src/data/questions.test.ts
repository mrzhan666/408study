import { describe, expect, it } from 'vitest'
import { content } from './content'
import { builtinCountByKp, builtinQuestions } from './questions'

// 内置题库里的内容必须满足的规则。真题只能由用户导入，所以这里的检查重点是"不冒充真题"和"引用有效"。

describe('内置题库', () => {
  it('题目数量达标、id 唯一、按 id 排序', () => {
    expect(builtinQuestions.length).toBeGreaterThanOrEqual(60)
    const ids = builtinQuestions.map((q) => q.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual([...ids].sort((a, b) => a.localeCompare(b)))
  })

  it('只包含原创题，题干和解析里不出现"某年真题"之类的说法', () => {
    for (const q of builtinQuestions) {
      expect(q.source, q.id).toBe('original')
      expect(q.year, q.id).toBeNull()
      expect(`${q.stem}${q.analysis}`, q.id).not.toMatch(/\d{4}\s*年(?:的)?(?:真题|统考)/)
    }
  })

  it('每道题引用的章节、知识点都存在，并且与题目同科', () => {
    for (const q of builtinQuestions) {
      const chapter = content.chapterById.get(q.chapterId)
      expect(chapter?.subject, `${q.id} 的章节 ${q.chapterId}`).toBe(q.subject)
      expect(q.knowledgePointIds.length, q.id).toBeGreaterThan(0)
      for (const kpId of q.knowledgePointIds) {
        const kp = content.kpById.get(kpId)
        expect(kp?.subject, `${q.id} 引用的知识点 ${kpId}`).toBe(q.subject)
      }
    }
  })

  it('单选题有四个选项且答案在选项中；综合题分数与各小问之和一致', () => {
    for (const q of builtinQuestions) {
      expect(q.analysis.trim().length, q.id).toBeGreaterThan(10)
      if (q.type === 'single_choice') {
        expect(q.options, q.id).toHaveLength(4)
        expect(q.options.map((o) => o.key), q.id).toEqual(['A', 'B', 'C', 'D'])
        expect(q.options.some((o) => o.key === q.answer), q.id).toBe(true)
        expect(q.score, q.id).toBe(2)
      } else {
        expect(q.subQuestions.length, q.id).toBeGreaterThanOrEqual(2)
        expect(q.subQuestions.reduce((sum, s) => sum + s.score, 0), q.id).toBe(q.score)
      }
    }
  })

  it('数据结构第 1–3 章的每个知识点都配有题目', () => {
    const kps = content.knowledgePoints.filter((kp) => ['DS-01', 'DS-02', 'DS-03'].includes(kp.chapterId))
    expect(kps.length).toBeGreaterThan(0)
    for (const kp of kps) expect(builtinCountByKp.get(kp.id), kp.id).toBeGreaterThanOrEqual(2)
  })
})
