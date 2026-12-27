import { describe, expect, it } from 'vitest'
import { parseChapter, parseKnowledgePoint, parsePaper, parseQuestion, validatePaper, validateQuestion, type QuestionRefContext } from './validate'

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

const validSingle = {
  id: 'DS-03-007',
  subject: 'DS',
  chapterId: 'DS-03',
  knowledgePointIds: ['DS-03.2'],
  type: 'single_choice',
  difficulty: 2,
  source: 'original',
  year: null,
  stem: '循环队列的队满条件是（ ）。',
  options: [
    { key: 'A', text: 'front == rear' },
    { key: 'B', text: '(rear + 1) % m == front' },
  ],
  answer: 'B',
  analysis: '牺牲一个存储单元时，rear 的下一个位置是 front 即为队满。',
  score: 2,
  verified: true,
  tags: ['循环队列'],
}

const validComprehensive = {
  id: 'DS-02-101',
  subject: 'DS',
  chapterId: 'DS-02',
  knowledgePointIds: ['DS-02.2'],
  type: 'comprehensive',
  difficulty: 3,
  source: 'original',
  year: null,
  stem: '删除顺序表中的最小值元素。',
  subQuestions: [
    { label: '（1）', stem: '设计思想', score: 4, answer: '扫描一遍', rubric: ['扫描（4 分）'] },
    { label: '（2）', stem: '代码', score: 8, answer: '略', rubric: [] },
  ],
  analysis: '考查顺序表的删除。',
  score: 12,
  verified: false,
  tags: [],
}

describe('validateQuestion', () => {
  it('合法的单选题与综合题通过校验，内容原样保留', () => {
    expect(validateQuestion(validSingle)).toEqual({ question: validSingle, errors: [] })
    const result = validateQuestion(validComprehensive)
    expect(result.errors).toEqual([])
    expect(result.question).toEqual(validComprehensive)
  })

  it('逐条指出错误，说明用中文写成、标明字段', () => {
    const { question, errors } = validateQuestion({ ...validSingle, id: 'bad id!', answer: 'E', difficulty: 9, stem: '' })
    expect(question).toBeNull()
    expect(errors).toHaveLength(4)
    // 公共字段先检查，选项与答案在最后
    expect(errors[0]).toMatch(/^id：/)
    expect(errors[1]).toMatch(/^difficulty：/)
    expect(errors[2]).toMatch(/^stem：/)
    expect(errors[3]).toMatch(/^answer：/)
    for (const message of errors) expect(message).toMatch(/^[a-zA-Z]+：/)
  })

  it('拒绝：不是对象、缺少 id、章节或知识点与题目不同科、选项重复', () => {
    expect(validateQuestion('文本').errors).toEqual(['题目必须是一个 JSON 对象'])
    expect(validateQuestion({ ...validSingle, id: undefined }).errors).toEqual([
      'id：必填，以字母或数字开头，只能包含字母、数字、点、下划线、短横线',
    ])
    expect(validateQuestion({ ...validSingle, chapterId: 'CO-03' }).errors).toEqual(['chapterId：CO-03 与科目 DS 不属于同一科'])
    expect(validateQuestion({ ...validSingle, knowledgePointIds: ['CO-03.2'] }).errors).toEqual([
      'knowledgePointIds：CO-03.2 与科目 DS 不属于同一科',
    ])
    expect(
      validateQuestion({ ...validSingle, options: [{ key: 'A', text: '甲' }, { key: 'A', text: '乙' }] }).errors,
    ).toEqual(['options：选项 key 重复：A', 'answer：必须是某个选项的 key（如 A）'])
  })

  it('兼容常见写法：选项写成对象、答案写成下标、缺省字段自动补齐', () => {
    const { question, errors } = validateQuestion({
      id: 'U-20261228-ab12',
      subject: 'DS',
      chapterId: 'DS-03',
      knowledgePointIds: ['DS-03.2'],
      difficulty: 1,
      source: 'user',
      stem: '题干',
      analysis: '解析',
      options: { A: '甲', B: '乙' },
      answer: 1,
    })
    expect(errors).toEqual([])
    expect(question).toMatchObject({
      type: 'single_choice',
      options: [
        { key: 'A', text: '甲' },
        { key: 'B', text: '乙' },
      ],
      answer: 'B',
      score: 2,
      tags: [],
      verified: true,
      year: null,
    })
  })

  it('非真题的年份被忽略；真题的年份必须是合理的整数', () => {
    expect(validateQuestion({ ...validSingle, year: 2020 }).question?.year).toBeNull()
    expect(validateQuestion({ ...validSingle, source: 'exam', year: 2020 }).question?.year).toBe(2020)
    expect(validateQuestion({ ...validSingle, source: 'exam', year: 20 }).errors).toEqual([
      'year：真题年份应为 1990–2100 的整数，不确定时填 null',
    ])
  })

  it('综合题：各小问分数之和必须等于总分；缺省总分时取各小问之和', () => {
    expect(validateQuestion({ ...validComprehensive, score: 10 }).errors).toEqual(['score：各小问分数之和为 12，与题目总分 10 不一致'])
    const noTotal = (({ score: _score, ...rest }) => rest)(validComprehensive)
    expect(validateQuestion(noTotal).question?.score).toBe(12)
    expect(validateQuestion({ ...validComprehensive, subQuestions: [] }).errors).toEqual(['subQuestions：综合题至少要有 1 个小问'])
  })

  it('传入上下文时检查章节和知识点是否存在', () => {
    const ctx: QuestionRefContext = {
      chapterSubject: (id) => (id === 'DS-03' ? 'DS' : undefined),
      kpSubject: (id) => (id === 'DS-03.2' ? 'DS' : undefined),
    }
    expect(validateQuestion(validSingle, ctx).errors).toEqual([])
    expect(validateQuestion({ ...validSingle, knowledgePointIds: ['DS-03.9'] }, ctx).errors).toEqual([
      'knowledgePointIds：知识点 DS-03.9 不存在',
    ])
    expect(validateQuestion({ ...validSingle, chapterId: 'DS-09' }, ctx).errors).toEqual(['chapterId：章节 DS-09 不存在'])
  })

  it('parseQuestion：合法时返回题目，否则返回 null', () => {
    expect(parseQuestion(validSingle)).toEqual(validSingle)
    expect(parseQuestion({ ...validSingle, answer: 'Z' })).toBeNull()
  })
})

describe('validatePaper', () => {
  const validPaper = {
    id: 'DS-unit-01',
    name: '数据结构 第 1–3 章 单元测验',
    year: null,
    durationMinutes: 60,
    totalScore: 16,
    sections: [
      { type: 'single_choice', questionIds: ['q1', 'q2', 'q3'] },
      { type: 'comprehensive', questionIds: ['q4'] },
    ],
  }
  const questionInfo = new Map<string, { type: 'single_choice' | 'comprehensive'; score: number }>([
    ['q1', { type: 'single_choice', score: 2 }],
    ['q2', { type: 'single_choice', score: 2 }],
    ['q3', { type: 'single_choice', score: 2 }],
    ['q4', { type: 'comprehensive', score: 10 }],
  ])

  it('合法的试卷原样通过；年份、时长缺省时有默认值', () => {
    expect(parsePaper(validPaper)).toEqual(validPaper)
    const { year: _year, durationMinutes: _duration, ...minimal } = validPaper
    expect(validatePaper(minimal).paper).toEqual({ ...minimal, year: null, durationMinutes: 180 })
    expect(parsePaper({ ...validPaper, year: 2020 })?.year).toBe(2020)
  })

  it('不合法的字段逐条用中文说明', () => {
    expect(validatePaper({ ...validPaper, id: 'bad id!', name: '', year: '2020', durationMinutes: 0, totalScore: -1 }).errors).toEqual([
      'id：必填，以字母或数字开头，只能包含字母、数字、点、下划线、短横线',
      'name：试卷名称不能为空',
      'year：真题年份应为 1990–2100 的整数，不是真题就填 null',
      'durationMinutes：应为 1–600 的整数（分钟）',
      'totalScore：应为正数',
    ])
    expect(validatePaper('nope').errors).toEqual(['试卷必须是一个 JSON 对象'])
    expect(validatePaper({ ...validPaper, sections: [] }).errors).toEqual(['sections：试卷至少要有一个部分（单选题 / 综合题）'])
    expect(validatePaper({ ...validPaper, sections: [{ type: 'essay', questionIds: ['q1'] }] }).errors).toEqual([
      'sections：第 1 个部分的 type 应为 single_choice 或 comprehensive',
    ])
    expect(validatePaper({ ...validPaper, sections: [{ type: 'single_choice', questionIds: [] }] }).errors).toEqual([
      'sections：第 1 个部分的 questionIds 应为非空的题目 id 数组',
    ])
    // 没有 totalScore 也没有题目信息时无法推断
    const { totalScore: _total, ...noTotal } = validPaper
    expect(validatePaper(noTotal).errors).toEqual(['totalScore：请填写试卷总分'])
  })

  it('传入题目信息时：检查题目是否存在、类型是否匹配、分数之和是否等于总分；总分缺省时取分数之和', () => {
    expect(validatePaper(validPaper, questionInfo).errors).toEqual([])
    expect(validatePaper({ ...validPaper, totalScore: 20 }, questionInfo).errors).toEqual(['totalScore：各题分数之和为 16，与总分 20 不一致'])
    const { totalScore: _total, ...noTotal } = validPaper
    expect(parsePaper(noTotal, questionInfo)?.totalScore).toBe(16)

    expect(validatePaper({ ...validPaper, sections: [{ type: 'single_choice', questionIds: ['q1', 'nope'] }, validPaper.sections[1]] }, questionInfo).errors).toEqual([
      'sections：题目不存在：nope',
    ])
    expect(validatePaper({ ...validPaper, sections: [{ type: 'single_choice', questionIds: ['q1', 'q4'] }] }, questionInfo).errors).toEqual([
      'sections：题目 q4 是综合题，不能放在这个部分',
    ])
    expect(validatePaper({ ...validPaper, sections: [{ type: 'single_choice', questionIds: ['q1', 'q1'] }, validPaper.sections[1]] }, questionInfo).errors).toEqual([
      'sections：题目重复出现：q1',
    ])
  })
})
