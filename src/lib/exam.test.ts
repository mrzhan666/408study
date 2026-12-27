import { describe, expect, it } from 'vitest'
import type { ComprehensiveQuestion, Paper, Question, SingleChoiceQuestion } from '../data/types'
import {
  buildAdHocPaper,
  buildSections,
  createExamDraft,
  evaluateExam,
  examDurationSec,
  examDraftKey,
  isAnswered,
  overallSelfRating,
  paperNumbering,
  paperQuestionIds,
  parseExamDraft,
  parsePaperImport,
  remainingMs,
  sectionTitle,
  summarizePaper,
} from './exam'

function single(id: string, subject: SingleChoiceQuestion['subject'], score = 2): SingleChoiceQuestion {
  return {
    id,
    subject,
    chapterId: subject === 'DS' ? 'DS-01' : 'CO-01',
    knowledgePointIds: [`${subject}-01.1`],
    type: 'single_choice',
    difficulty: 2,
    source: 'original',
    year: null,
    stem: `题干 ${id}`,
    options: [
      { key: 'A', text: 'a' },
      { key: 'B', text: 'b' },
    ],
    answer: 'A',
    analysis: '解析',
    score,
    verified: true,
    tags: [],
  }
}

function comprehensive(id: string, score = 10): ComprehensiveQuestion {
  const half = score / 2
  return {
    id,
    subject: 'DS',
    chapterId: 'DS-02',
    knowledgePointIds: ['DS-02.1'],
    type: 'comprehensive',
    difficulty: 3,
    source: 'original',
    year: null,
    stem: `综合题 ${id}`,
    subQuestions: [
      { label: '(1)', stem: '小问一', score: half, answer: '答案一', rubric: ['要点'] },
      { label: '(2)', stem: '小问二', score: half, answer: '答案二', rubric: ['要点'] },
    ],
    analysis: '解析',
    score,
    verified: true,
    tags: [],
  }
}

const q1 = single('q1', 'DS')
const q2 = single('q2', 'CO')
const q3 = single('q3', 'DS')
const q4 = comprehensive('q4', 10)
const bank: Question[] = [q1, q2, q3, q4]
const byId = new Map(bank.map((q) => [q.id, q] as const))

const paper: Paper = {
  id: 'test-paper',
  name: '测试卷',
  year: null,
  durationMinutes: 60,
  totalScore: 16,
  sections: [
    { type: 'single_choice', questionIds: ['q1', 'q2', 'q3'] },
    { type: 'comprehensive', questionIds: ['q4'] },
  ],
}

describe('试卷导入文本', () => {
  it('接受 paper + questions 的写法', () => {
    const parsed = parsePaperImport('{"paper": {"id": "408-2020", "name": "2020 年真题", "year": 2020}, "questions": [{"stem": "a"}, {"stem": "b"}]}')
    expect(parsed.error).toBeNull()
    expect(parsed.meta).toEqual({ id: '408-2020', name: '2020 年真题', year: 2020 })
    expect(parsed.questions).toHaveLength(2)
  })

  it('接受把试卷字段和 questions 写在一起；questions 不计入试卷信息', () => {
    const parsed = parsePaperImport('{"id": "p", "name": "卷", "durationMinutes": 90, "questions": []}')
    expect(parsed.error).toBeNull()
    expect(parsed.meta).toEqual({ id: 'p', name: '卷', durationMinutes: 90 })
    expect(parsed.questions).toEqual([])
  })

  it('只有试卷（引用题库里已有题目）时 questions 为 null', () => {
    const parsed = parsePaperImport('{"id": "p", "name": "卷", "totalScore": 10, "sections": [{"type": "single_choice", "questionIds": ["q1"]}]}')
    expect(parsed.error).toBeNull()
    expect(parsed.questions).toBeNull()
    expect(parsed.meta?.id).toBe('p')
  })

  it('空文本、非法 JSON、数组、字段类型不对时给出中文提示', () => {
    expect(parsePaperImport('   ').error).toBe('请先粘贴试卷内容')
    expect(parsePaperImport('{oops').error).toMatch(/^不是合法的 JSON/)
    expect(parsePaperImport('[1, 2]').error).toBe('内容应该是试卷对象')
    expect(parsePaperImport('{"paper": "x"}').error).toBe('paper 字段应该是试卷对象')
    expect(parsePaperImport('{"paper": {"id": "p"}, "questions": "no"}').error).toBe('questions 字段应该是题目数组')
    expect(parsePaperImport('{"id": "p", "questions": 3}').error).toBe('questions 字段应该是题目数组')
  })
})

describe('试卷概况', () => {
  it('按题型划分部分：连续的同类型题目为一部分', () => {
    const sections = buildSections([q1, q2, q4, q3])
    expect(sections).toEqual([
      { type: 'single_choice', questionIds: ['q1', 'q2'] },
      { type: 'comprehensive', questionIds: ['q4'] },
      { type: 'single_choice', questionIds: ['q3'] },
    ])
    expect(buildSections([])).toEqual([])
  })

  it('题目顺序与题号', () => {
    expect(paperQuestionIds(paper)).toEqual(['q1', 'q2', 'q3', 'q4'])
    expect(paperNumbering(paper).get('q4')).toBe(4)
  })

  it('统计各题型、各科的题数与分数；找不到的题目单独列出', () => {
    const partial = new Map<Question['id'], Question>([
      ['q1', q1],
      ['q2', q2],
      ['q4', q4],
    ])
    const summary = summarizePaper(paper, partial)
    expect(summary.missing).toEqual(['q3'])
    expect(summary.byType).toEqual({ single_choice: { count: 2, score: 4 }, comprehensive: { count: 1, score: 10 } })
    expect(summary.bySubject.DS).toEqual({ count: 2, score: 12 })
    expect(summary.bySubject.CO).toEqual({ count: 1, score: 2 })
    expect(summary.bySubject.OS).toEqual({ count: 0, score: 0 })
    expect(summary.totalScore).toBe(14)
    expect(summary.questions.map((q) => q.id)).toEqual(['q1', 'q2', 'q4'])
  })

  it('部分的标题', () => {
    expect(sectionTitle(0, paper.sections[0], [q1, q2, q3], 1)).toBe('一、单项选择题（第 1–3 题，每题 2 分）')
    expect(sectionTitle(1, paper.sections[1], [q4], 4)).toBe('二、综合应用题（第 4 题，共 10 分）')
    expect(sectionTitle(0, paper.sections[1], [], 1)).toBe('一、综合应用题')
  })
})

describe('模考判分', () => {
  it('单选题自动判分：没答、答错 0 分，答对得满分', () => {
    const result = evaluateExam(
      paper,
      { q1: { chosen: 'A', text: null }, q2: { chosen: 'B', text: null } },
      {},
      byId,
    )
    expect(result.questions.map((q) => [q.questionId, q.score, q.correct, q.graded, q.answered])).toEqual([
      ['q1', 2, true, true, true],
      ['q2', 0, false, true, true],
      ['q3', 0, false, true, false],
      ['q4', 0, false, false, false],
    ])
    expect(result).toMatchObject({ total: 2, max: 16, pending: 1, answered: 2 })
    expect(result.bySection).toEqual([
      { type: 'single_choice', score: 2, max: 6, count: 3, correct: 1 },
      { type: 'comprehensive', score: 0, max: 10, count: 1, correct: 0 },
    ])
    expect(result.bySubject).toEqual({
      DS: { score: 2, max: 14, count: 3, correct: 1 },
      CO: { score: 0, max: 2, count: 1, correct: 0 },
      OS: { score: 0, max: 0, count: 0, correct: 0 },
      CN: { score: 0, max: 0, count: 0, correct: 0 },
    })
  })

  it('综合题自评后计入总分：部分会得一半，不到 60% 不算答对', () => {
    const partial = evaluateExam(paper, {}, { q4: { '(1)': 'know', '(2)': 'unknown' } }, byId)
    expect(partial.pending).toBe(0)
    expect(partial.total).toBe(5)
    expect(partial.questions[3]).toMatchObject({ score: 5, graded: true, correct: false })

    const passed = evaluateExam(paper, {}, { q4: { '(1)': 'know', '(2)': 'partial' } }, byId)
    expect(passed.questions[3]).toMatchObject({ score: 7.5, graded: true, correct: true })
  })

  it('题目被删除后不计入成绩', () => {
    const result = evaluateExam(paper, { q1: { chosen: 'A', text: null } }, { q4: { '(1)': 'know', '(2)': 'know' } }, new Map([['q1', q1]]))
    expect(result).toMatchObject({ total: 2, max: 2, pending: 0 })
    expect(result.bySection).toEqual([{ type: 'single_choice', score: 2, max: 2, count: 1, correct: 1 }])
  })

  it('整体自评与是否作答', () => {
    expect(overallSelfRating({ a: 'know', b: 'know' })).toBe('know')
    expect(overallSelfRating({ a: 'know', b: 'partial' })).toBe('partial')
    expect(overallSelfRating({ a: 'partial', b: 'unknown' })).toBe('unknown')
    expect(overallSelfRating({ a: 'know', b: undefined })).toBeNull()
    expect(overallSelfRating({})).toBeNull()

    expect(isAnswered(undefined)).toBe(false)
    expect(isAnswered({ chosen: null, text: '   ' })).toBe(false)
    expect(isAnswered({ chosen: null, text: '我的作答' })).toBe(true)
    expect(isAnswered({ chosen: 'A', text: null })).toBe(true)
  })
})

describe('快速组卷', () => {
  const spec = { name: '数据结构测验', subject: 'DS' as const, chapterIds: [], singleCount: 2, comprehensiveCount: 1, durationMinutes: 45 }

  it('随机抽取指定数量的单选题和综合题，单选题在前', () => {
    const { paper: built, available } = buildAdHocPaper(spec, bank, () => 0.5)
    expect(built).not.toBeNull()
    expect(built!.sections).toEqual([
      { type: 'single_choice', questionIds: expect.arrayContaining(['q1', 'q3']) },
      { type: 'comprehensive', questionIds: ['q4'] },
    ])
    expect(built!.totalScore).toBe(14)
    expect(built).toMatchObject({ name: '数据结构测验', year: null, durationMinutes: 45 })
    expect(built!.id).toMatch(/^adhoc-/)
    expect(available).toEqual({ single: 2, comprehensive: 1 })
  })

  it('题目不够时有多少抽多少；只限定某一科；一道都抽不到时为 null', () => {
    const onlyCo = buildAdHocPaper({ ...spec, subject: 'CO', singleCount: 5, comprehensiveCount: 3 }, bank)
    expect(onlyCo.available).toEqual({ single: 1, comprehensive: 0 })
    expect(onlyCo.paper!.sections).toEqual([{ type: 'single_choice', questionIds: ['q2'] }])

    const chapterScoped = buildAdHocPaper({ ...spec, chapterIds: ['DS-02'], singleCount: 5, comprehensiveCount: 0 }, bank)
    expect(chapterScoped.paper).toBeNull()

    const none = buildAdHocPaper({ ...spec, singleCount: 0, comprehensiveCount: 0 }, bank)
    expect(none.paper).toBeNull()
  })

  it('两次组卷的 id 不同', () => {
    const a = buildAdHocPaper(spec, bank).paper!.id
    const b = buildAdHocPaper(spec, bank).paper!.id
    expect(a).not.toBe(b)
  })
})

describe('模考草稿与计时', () => {
  const draft = {
    examId: 'E-1',
    paperId: paper.id,
    startedAt: 1_000_000,
    answers: { q1: { chosen: 'A', text: null }, bad: 'nope' },
    flags: ['q2'],
    timeSpent: { q1: 12, q2: -1 },
    paper,
  }

  it('新建的草稿是空的；草稿键按试卷 id 区分；序列化后能原样解析，不对的作答和用时被丢弃', () => {
    const created = createExamDraft(paper, 5_000)
    expect(created).toMatchObject({ paperId: paper.id, startedAt: 5_000, answers: {}, flags: [], timeSpent: {}, paper })
    expect(created.examId).toMatch(/^X-/)
    expect(createExamDraft(paper, 5_000, 'X-given').examId).toBe('X-given')
    expect(examDraftKey('p1')).toBe('k408.examDraft.p1')
    const parsed = parseExamDraft(JSON.stringify(draft))
    expect(parsed).toEqual({ ...draft, answers: { q1: { chosen: 'A', text: null } }, timeSpent: { q1: 12 } })
    // 旧版草稿没有用时字段
    const { timeSpent: _time, ...withoutTime } = draft
    expect(parseExamDraft(JSON.stringify(withoutTime))?.timeSpent).toEqual({})
  })

  it('没有草稿或草稿损坏时为 null', () => {
    expect(parseExamDraft(null)).toBeNull()
    expect(parseExamDraft('not json')).toBeNull()
    expect(parseExamDraft('{"examId": "E-1"}')).toBeNull()
    expect(parseExamDraft(JSON.stringify({ ...draft, paper: { id: 'x' } }))).toBeNull()
  })

  it('剩余时间与用时：用时不超过限时', () => {
    expect(remainingMs(draft, 1_000_000 + 10_000)).toBe(60 * 60_000 - 10_000)
    expect(remainingMs(draft, 1_000_000 + 10 * 60 * 60_000)).toBeLessThan(0)
    expect(examDurationSec(draft, 1_000_000 + 90_000)).toBe(90)
    // 超时交卷按限时计
    expect(examDurationSec(draft, 1_000_000 + 5 * 60 * 60_000)).toBe(3600)
  })
})
