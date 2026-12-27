import { describe, expect, it } from 'vitest'
import type { AttemptRecord } from '../db/schema'
import type { ComprehensiveQuestion, Question, SingleChoiceQuestion } from '../data/types'
import {
  accuracyPercent,
  attemptRatio,
  buildSession,
  compareQuestions,
  comprehensiveScore,
  DEFAULT_PRACTICE_FILTER,
  filterQuestions,
  generateQuestionId,
  gradeChoice,
  gradeComprehensive,
  parseImportText,
  summarizeAttempts,
} from './practice'

function choice(id: string, overrides: Partial<SingleChoiceQuestion> = {}): SingleChoiceQuestion {
  return {
    id,
    subject: 'DS',
    chapterId: 'DS-02',
    knowledgePointIds: ['DS-02.2'],
    type: 'single_choice',
    difficulty: 2,
    source: 'original',
    year: null,
    stem: `题干 ${id}`,
    options: [
      { key: 'A', text: '甲' },
      { key: 'B', text: '乙' },
    ],
    answer: 'A',
    analysis: '解析',
    score: 2,
    verified: true,
    tags: [],
    ...overrides,
  }
}

const comprehensive: ComprehensiveQuestion = {
  id: 'C-1',
  subject: 'DS',
  chapterId: 'DS-02',
  knowledgePointIds: ['DS-02.4'],
  type: 'comprehensive',
  difficulty: 3,
  source: 'original',
  year: null,
  stem: '综合题',
  subQuestions: [
    { label: '1', stem: '第一问', score: 4, answer: '略', rubric: [] },
    { label: '2', stem: '第二问', score: 6, answer: '略', rubric: [] },
  ],
  analysis: '解析',
  score: 10,
  verified: true,
  tags: [],
}

function attempt(questionId: string, isCorrect: boolean, attemptedAt: number): AttemptRecord {
  return {
    id: `a-${questionId}-${attemptedAt}`,
    questionId,
    userAnswer: 'A',
    isCorrect,
    selfRating: null,
    score: isCorrect ? 2 : 0,
    maxScore: 2,
    durationSec: 10,
    attemptedAt,
    mode: 'practice',
    paperId: null,
    sessionGroupId: null,
    updatedAt: attemptedAt,
  }
}

describe('作答统计', () => {
  it('按题目汇总次数与对错，"最近一次"取作答时间最晚的', () => {
    const stats = summarizeAttempts([attempt('q1', true, 100), attempt('q1', false, 300), attempt('q1', true, 200), attempt('q2', false, 50)])
    expect(stats.get('q1')).toEqual({ attempts: 3, correct: 2, wrong: 1, lastCorrect: false, lastAt: 300 })
    expect(stats.get('q2')).toEqual({ attempts: 1, correct: 0, wrong: 1, lastCorrect: false, lastAt: 50 })
    expect(stats.has('q3')).toBe(false)
  })

  it('得分率优先按作答时记录的满分计算，旧记录退回到按题目分值或对错估算', () => {
    expect(attemptRatio({ ...attempt('q1', false, 1), score: 5, maxScore: 10 }, undefined)).toBe(0.5)
    expect(attemptRatio({ ...attempt('q1', false, 1), score: 1, maxScore: null }, choice('q1'))).toBe(0.5)
    expect(attemptRatio({ ...attempt('q1', false, 1), score: null, maxScore: null }, undefined)).toBe(0)
    expect(attemptRatio({ ...attempt('q1', true, 1), score: null, maxScore: null }, undefined)).toBe(1)
  })

  it('正确率：没有作答时为 null', () => {
    expect(accuracyPercent(3, 4)).toBe(75)
    expect(accuracyPercent(1, 3)).toBe(33)
    expect(accuracyPercent(0, 0)).toBeNull()
  })
})

describe('筛选与组卷', () => {
  const bank: Question[] = [
    choice('DS-02-010'),
    choice('DS-02-011', { subject: 'CO', chapterId: 'CO-02', knowledgePointIds: ['CO-02.1'] }),
    choice('U-20261228-aaaa', { source: 'exam', year: 2020, difficulty: 5 }),
    comprehensive,
  ]
  const stats = summarizeAttempts([attempt('DS-02-010', true, 1), attempt('DS-02-011', false, 1), attempt('DS-02-011', false, 2)])
  const favorites = new Set(['C-1'])

  it('默认筛选返回全部题目', () => {
    expect(filterQuestions(bank, DEFAULT_PRACTICE_FILTER, stats, favorites)).toHaveLength(4)
  })

  it('按科目、题型、来源、难度、知识点筛选', () => {
    const by = (patch: Partial<typeof DEFAULT_PRACTICE_FILTER>) =>
      filterQuestions(bank, { ...DEFAULT_PRACTICE_FILTER, ...patch }, stats, favorites).map((q) => q.id)
    expect(by({ subjects: ['CO'] })).toEqual(['DS-02-011'])
    expect(by({ chapterIds: ['DS-02'] })).toHaveLength(3)
    expect(by({ knowledgePointIds: ['DS-02.4'] })).toEqual(['C-1'])
    expect(by({ types: ['comprehensive'] })).toEqual(['C-1'])
    expect(by({ sources: ['exam'] })).toEqual(['U-20261228-aaaa'])
    expect(by({ difficulties: [5] })).toEqual(['U-20261228-aaaa'])
  })

  it('按做题状态筛选：没做过 / 做错过 / 做过 / 已收藏', () => {
    const by = (status: typeof DEFAULT_PRACTICE_FILTER.status) =>
      filterQuestions(bank, { ...DEFAULT_PRACTICE_FILTER, status }, stats, favorites).map((q) => q.id)
    expect(by('fresh').sort()).toEqual(['C-1', 'U-20261228-aaaa'])
    expect(by('wrong')).toEqual(['DS-02-011'])
    expect(by('done').sort()).toEqual(['DS-02-010', 'DS-02-011'])
    expect(by('favorite')).toEqual(['C-1'])
  })

  it('自然顺序：章 → 第一个知识点 → 题号，题号按数值比较', () => {
    const sorted = [choice('DS-02-010'), choice('DS-02-009'), choice('DS-01-011'), choice('CO-01-001', { subject: 'CO', chapterId: 'CO-01', knowledgePointIds: ['CO-01.1'] })]
    sorted.sort(compareQuestions)
    expect(sorted.map((q) => q.id)).toEqual(['CO-01-001', 'DS-01-011', 'DS-02-009', 'DS-02-010'])
  })

  it('顺序练习取前 N 道；随机练习打乱后仍取 N 道，且同一随机源结果可复现', () => {
    const many = Array.from({ length: 12 }, (_, i) => choice(`Q-${String(i).padStart(2, '0')}`))
    expect(buildSession(many, 'sequential', 5).map((q) => q.id)).toEqual(['Q-00', 'Q-01', 'Q-02', 'Q-03', 'Q-04'])
    expect(buildSession(many, 'sequential', 'all')).toHaveLength(12)

    const seedable = () => {
      let state = 42
      return () => {
        state = (state * 1103515245 + 12345) % 2147483648
        return state / 2147483648
      }
    }
    const a = buildSession(many, 'random', 5, seedable()).map((q) => q.id)
    const b = buildSession(many, 'random', 5, seedable()).map((q) => q.id)
    expect(a).toEqual(b)
    expect(a).toHaveLength(5)
    expect(new Set(a).size).toBe(5)
    expect(a).not.toEqual(['Q-00', 'Q-01', 'Q-02', 'Q-03', 'Q-04'])
    // 组卷不改变传入的数组
    expect(many[0].id).toBe('Q-00')
  })
})

describe('判分', () => {
  it('单选题：选对得满分，选错或未作答得 0', () => {
    const q = choice('q1')
    expect(gradeChoice(q, 'A')).toEqual({ isCorrect: true, score: 2 })
    expect(gradeChoice(q, 'B')).toEqual({ isCorrect: false, score: 0 })
    expect(gradeChoice(q, null)).toEqual({ isCorrect: false, score: 0 })
  })

  it('综合题：会 = 满分、部分会 = 一半、不会 = 0；有小问未评时不出分', () => {
    expect(comprehensiveScore(comprehensive, { '1': 'know', '2': 'know' })).toBe(10)
    expect(comprehensiveScore(comprehensive, { '1': 'partial', '2': 'unknown' })).toBe(2)
    expect(comprehensiveScore(comprehensive, { '1': 'partial', '2': 'partial' })).toBe(5)
    expect(comprehensiveScore(comprehensive, { '1': 'know' })).toBeNull()
    expect(comprehensiveScore(comprehensive, { '1': 'know', '2': 'partial' })).toBe(7)
  })

  it('综合题得分率达到 60% 记为通过', () => {
    expect(gradeComprehensive(comprehensive, { '1': 'know', '2': 'partial' })).toEqual({ score: 7, ratio: 0.7, passed: true })
    expect(gradeComprehensive(comprehensive, { '1': 'partial', '2': 'partial' })).toEqual({ score: 5, ratio: 0.5, passed: false })
    expect(gradeComprehensive(comprehensive, { '1': 'unknown', '2': 'unknown' })?.passed).toBe(false)
    expect(gradeComprehensive(comprehensive, { '1': 'know' })).toBeNull()
  })
})

describe('题目 id 与导入文本', () => {
  it('生成的 id 形如 U-20261228-k3f9，同一天内每次不同', () => {
    const id = generateQuestionId(new Date(2026, 11, 28), () => 0.5)
    expect(id).toBe('U-20261228-iiii')
    const ids = new Set(Array.from({ length: 50 }, () => generateQuestionId()))
    expect(ids.size).toBe(50)
  })

  it('接受单个对象、数组、导出文件和每行一个对象的文本', () => {
    expect(parseImportText('{"id":"a"}')).toEqual({ questions: [{ id: 'a' }], overrides: [], error: null })
    expect(parseImportText('[{"id":"a"},{"id":"b"}]').questions).toHaveLength(2)
    expect(parseImportText('{"format":"kaoyan-408-questions","questions":[{"id":"a"}],"overrides":[{"baseId":"x"}]}')).toEqual({
      questions: [{ id: 'a' }],
      overrides: [{ baseId: 'x' }],
      error: null,
    })
    expect(parseImportText('{"id":"a"}\n\n{"id":"b"}\n').questions).toEqual([{ id: 'a' }, { id: 'b' }])
  })

  it('无法解析时给出可读的说明', () => {
    expect(parseImportText('   ').error).toBe('请先粘贴题目内容')
    expect(parseImportText('这不是 JSON').error).toMatch(/第 1 行有语法错误/)
    expect(parseImportText('{"id":"a"}\n{"id": }').error).toMatch(/第 2 行有语法错误/)
    expect(parseImportText('{"questions": "x"}').error).toBe('questions 字段应该是数组')
    expect(parseImportText('42').error).toBe('内容应该是题目对象或题目数组')
  })
})
