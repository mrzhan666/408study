import Dexie, { type Table } from 'dexie'
import type { Paper, Question } from '../data/types'

/**
 * 学习数据的类型与 IndexedDB 表定义（Dexie）。
 *
 * 同步约定（为多设备同步预留，从第一版就遵守）：
 * - 除 syncState 外，每张表的记录都带 updatedAt（毫秒时间戳）。
 *   备份导入与多设备同步时按主键合并，updatedAt 新的覆盖旧的。
 * - 删除记录不能直接 delete，要留下墓碑（tombstones 表），否则另一台设备会把已删除的记录同步回来。
 *   统一通过 db/synced.ts 里的 putSynced / deleteSynced 操作。
 */

/** 可同步记录的公共字段 */
export interface Synced {
  updatedAt: number
}

/** 知识点掌握状态 */
export type KpMasteryStatus = 'not_started' | 'learning' | 'mastered' | 'review'

export type ThemeMode = 'light' | 'dark' | 'system'

/** 全局设置（单行记录，id 固定为 'app'） */
export interface AppSettings extends Synced {
  id: 'app'
  /** 考试日期 YYYY-MM-DD */
  examDate: string
  /** 目标分数（满分 150） */
  targetScore: number
  theme: ThemeMode
  /** 上次阅读到的知识点 id */
  lastKpId: string | null
}

/** 每个知识点的掌握情况 */
export interface KpStatusRecord extends Synced {
  kpId: string
  status: KpMasteryStatus
  /** 掌握度 0–100，算法见 src/lib/mastery.ts */
  mastery: number
  /** 用户手动设置过状态：为 true 时不再被做题结果自动改写（掌握度数值仍继续更新） */
  manual: boolean
  lastStudiedAt: number | null
}

/** 某一天的学习时长（秒） */
export interface StudySession extends Synced {
  /** 本地日期 YYYY-MM-DD */
  date: string
  durationSec: number
}

export type AttemptMode = 'practice' | 'exam' | 'review'

/** 综合题自评：know 会 / partial 部分会 / unknown 不会；单选题为 null */
export type SelfRating = 'know' | 'partial' | 'unknown'

/** 一次作答记录 */
export interface AttemptRecord extends Synced {
  id: string
  questionId: string
  /** 单选题：选项 key；综合题：{ 小问label: 自评 } */
  userAnswer: string | Record<string, SelfRating> | null
  isCorrect: boolean
  selfRating: SelfRating | null
  /** 综合题折算得分；单选题 2 或 0 */
  score: number | null
  /** 作答时这道题的满分。掌握度按 score / maxScore 计算，这样即使题目后来被修改或删除，历史记录仍能正确折算。
   *  早期记录没有这个字段（undefined），按题目当前分值或 isCorrect 估算 */
  maxScore: number | null
  durationSec: number
  attemptedAt: number
  mode: AttemptMode
  /** 模考时的试卷 id */
  paperId: string | null
  /** 同一组刷题/同一场考试的分组 id，用于还原本组作答 */
  sessionGroupId: string | null
}

/** 间隔复习计划：stage 0–4 对应 1/3/7/15/30 天 */
export interface ReviewSchedule extends Synced {
  questionId: string
  stage: number
  nextReviewAt: number
}

/** 用户新增的题目（导入或手动录入） */
export interface UserQuestionRecord extends Synced {
  id: string
  question: Question
}

/** 对内置题目的修改：只存改动的字段，运行时覆盖到原题上 */
export interface QuestionOverride extends Synced {
  baseId: string
  patch: Record<string, unknown>
}

export interface FavoriteRecord extends Synced {
  questionId: string
}

/** 重点题 */
export interface StarredRecord extends Synced {
  questionId: string
}

/** "题目或解析有误"的报错记录 */
export interface ErrorReport extends Synced {
  id: string
  questionId: string
  reason: string
  createdAt: number
}

/** 学习计划条目：阶段 / 周任务 / 今日任务（字段在 M4 细化） */
export interface PlanItem extends Synced {
  id: string
  kind: 'phase' | 'weekly' | 'daily'
  title: string
  /** YYYY-MM-DD */
  start: string | null
  /** YYYY-MM-DD */
  end: string | null
  done: boolean
  detail: Record<string, unknown>
}

/** 背诵卡片的复习状态 */
export interface FlashcardState extends Synced {
  cardId: string
  stage: number
  nextReviewAt: number | null
}

/** 用户导入的试卷（真题只能以这种方式进入网站） */
export interface UserPaperRecord extends Synced {
  id: string
  paper: Paper
}

/** 一次模考中某道题的作答：单选题为所选选项，综合题为写下的文字 */
export interface ExamAnswer {
  /** 单选题：所选选项的 key */
  chosen: string | null
  /** 综合题：自己写下的作答 */
  text: string | null
}

/** 一次模考的详细情况（ExamResult.detail） */
export interface ExamDetail {
  /** grading：综合题还没自评完；done：成绩已确定 */
  status: 'grading' | 'done'
  startedAt: number
  /** 交卷时试卷的快照：之后试卷被修改或删除，成绩报告仍可查看 */
  paper: Paper
  /** 题目 id → 作答 */
  answers: Record<string, ExamAnswer>
  /** 综合题 id → { 小问 label: 自评 } */
  ratings: Record<string, Record<string, SelfRating>>
  /** 时间到了自动交卷 */
  autoSubmitted: boolean
}

/** 一次模考的成绩报告 */
export interface ExamResult extends Synced {
  id: string
  paperId: string
  /** 试卷名称快照，方便在列表里显示 */
  paperName: string
  finishedAt: number
  durationSec: number
  /** 已判分题目得分之和；综合题自评后更新 */
  totalScore: number
  detail: ExamDetail
}

/** 删除墓碑：key 为 "表名:主键"；deletedAt 与 updatedAt 相同，同步时按 updatedAt 合并 */
export interface Tombstone extends Synced {
  key: string
  deletedAt: number
}

/** 同步状态（与设备/账号绑定，不参与同步与备份） */
export interface SyncState {
  id: string
  provider: string
  remoteId: string | null
  lastSyncedAt: number | null
}

/** AI 对话（M7 预留，第一版不使用） */
export interface AiThread extends Synced {
  id: string
  title: string
  messages: unknown[]
}

export class K408Database extends Dexie {
  settings!: Table<AppSettings, string>
  kpStatus!: Table<KpStatusRecord, string>
  studySessions!: Table<StudySession, string>
  attempts!: Table<AttemptRecord, string>
  reviewSchedules!: Table<ReviewSchedule, string>
  userQuestions!: Table<UserQuestionRecord, string>
  questionOverrides!: Table<QuestionOverride, string>
  favorites!: Table<FavoriteRecord, string>
  starred!: Table<StarredRecord, string>
  errorReports!: Table<ErrorReport, string>
  plan!: Table<PlanItem, string>
  flashcardStates!: Table<FlashcardState, string>
  examResults!: Table<ExamResult, string>
  userPapers!: Table<UserPaperRecord, string>
  tombstones!: Table<Tombstone, string>
  syncState!: Table<SyncState, string>
  aiThreads!: Table<AiThread, string>

  constructor() {
    super('kaoyan-408')
    // 所有表都用对象内字段作主键（不使用自增主键），这样同一条记录在多台设备上主键一致，才能按主键合并
    this.version(1).stores({
      settings: 'id',
      kpStatus: 'kpId',
      studySessions: 'date',
      attempts: 'id, questionId, attemptedAt, mode, [paperId+questionId]',
      reviewSchedules: 'questionId, nextReviewAt',
      userQuestions: 'id',
      questionOverrides: 'baseId',
      favorites: 'questionId',
      starred: 'questionId',
      errorReports: 'id, questionId',
      plan: 'id, kind',
      flashcardStates: 'cardId, nextReviewAt',
      examResults: 'id, paperId, finishedAt',
      tombstones: 'key',
      syncState: 'id',
      aiThreads: 'id',
    })
    // v2（M3）：用户导入的试卷
    this.version(2).stores({
      userPapers: 'id',
    })
  }
}

export const db = new K408Database()
