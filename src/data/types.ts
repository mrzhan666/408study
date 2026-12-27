/**
 * 内容数据的类型定义，与 content/ 目录下的 JSON 文件一一对应。
 * 改内容只需增删改 content/ 下的文件再重新构建，不需要改代码。
 */

/** 科目代码：DS 数据结构 / CO 计算机组成原理 / OS 操作系统 / CN 计算机网络 */
export type SubjectCode = 'DS' | 'CO' | 'OS' | 'CN'

/** 重要程度：high 高频 / medium 常考 / low 一般 */
export type Importance = 'high' | 'medium' | 'low'

/** 章节（content/chapters/<章id>.json） */
export interface Chapter {
  /** 形如 DS-03 */
  id: string
  subject: SubjectCode
  name: string
  order: number
}

/** 知识点（content/knowledge/<科目>/<知识点id>.json） */
export interface KnowledgePoint {
  /** 形如 DS-03.2：科目代码-章号.知识点序号 */
  id: string
  subject: SubjectCode
  chapterId: string
  /** 简短名称，显示在知识树上 */
  name: string
  /** 一句话考点范围，显示在知识点页标题下方 */
  summary?: string
  order: number
  importance: Importance
  /** 讲解正文（Markdown）的路径，相对项目根，形如 content/knowledge/DS/DS-03-02.md */
  content: string
}

export type QuestionType = 'single_choice' | 'comprehensive'

/** 题目来源：original 原创题 / exam 真题（只能由用户导入）/ user 用户手动录入 */
export type QuestionSource = 'original' | 'exam' | 'user'

/** 难度 1–5，1 最简单，5 最难 */
export type Difficulty = 1 | 2 | 3 | 4 | 5

interface QuestionBase {
  id: string
  subject: SubjectCode
  chapterId: string
  /** 关联的知识点，可多个 */
  knowledgePointIds: string[]
  difficulty: Difficulty
  source: QuestionSource
  /** 真题年份；非真题为 null */
  year: number | null
  /** 题干，支持 Markdown 与 LaTeX */
  stem: string
  /** 解析 */
  analysis: string
  score: number
  /** 为 false 时前端显示"待校验" */
  verified: boolean
  tags: string[]
}

export interface QuestionOption {
  key: string
  text: string
}

/** 单项选择题 */
export interface SingleChoiceQuestion extends QuestionBase {
  type: 'single_choice'
  options: QuestionOption[]
  /** 正确选项的 key，如 "B" */
  answer: string
}

/** 综合应用题的小问 */
export interface SubQuestion {
  label: string
  stem: string
  score: number
  /** 参考答案 */
  answer: string
  /** 评分要点，如 "评分要点 1（2 分）" */
  rubric: string[]
}

/** 综合应用题 */
export interface ComprehensiveQuestion extends QuestionBase {
  type: 'comprehensive'
  subQuestions: SubQuestion[]
}

export type Question = SingleChoiceQuestion | ComprehensiveQuestion

/** 试卷的一个部分（单选 / 综合） */
export interface PaperSection {
  type: QuestionType
  questionIds: string[]
}

/** 试卷（content/papers/<试卷id>.json） */
export interface Paper {
  id: string
  year: number | null
  /** 试卷名称，如 "2021 年真题"、"样卷一" */
  name: string
  durationMinutes: number
  totalScore: number
  sections: PaperSection[]
}

/** 速查表条目（content/cheatsheet/<科目>/<id>.json） */
export interface CheatEntry {
  id: string
  subject: SubjectCode
  /** 所属章，可空（跨章的通用结论） */
  chapterId: string | null
  /** 相关知识点，可空 */
  knowledgePointIds: string[]
  /** 小标题，如"循环队列判满" */
  title: string
  /** 正文，Markdown + LaTeX，可含表格、代码 */
  body: string
  /** 分类标签，如"公式""结论""易错点" */
  tags: string[]
  order: number
}

/** 背诵卡片（content/flashcards/<科目>/<id>.json） */
export interface Flashcard {
  id: string
  subject: SubjectCode
  chapterId: string | null
  knowledgePointIds: string[]
  /** 正面：问题 / 提示 */
  front: string
  /** 背面：答案 */
  back: string
  tags: string[]
  order: number
}
