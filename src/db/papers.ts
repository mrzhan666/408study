import { useLiveQuery } from 'dexie-react-hooks'
import { db, type UserPaperRecord } from './schema'
import { bulkPutSynced, deleteSynced, putSynced } from './synced'
import { builtinPaperById, builtinPapers } from '../data/papers'
import { builtinQuestionById } from '../data/questions'
import type { Paper, Question } from '../data/types'

/**
 * 试卷 = 内置试卷（原创题组成的单元测验，打包在网站里）+ 用户导入的试卷（真题或自己整理的，保存在浏览器本地）。
 * 真题只能通过导入进入网站，content/ 里不放任何真题。
 */

/** builtin 随网站发布；user 用户导入 */
export type PaperOrigin = 'builtin' | 'user'

export interface PaperEntry {
  paper: Paper
  origin: PaperOrigin
}

export interface PaperCollection {
  /** 内置的在前，用户导入的按 id 排序在后 */
  entries: PaperEntry[]
  byId: ReadonlyMap<string, PaperEntry>
}

function buildPapers(userPapers: UserPaperRecord[]): PaperCollection {
  const byId = new Map<string, PaperEntry>()
  for (const paper of builtinPapers) byId.set(paper.id, { paper, origin: 'builtin' })
  const sorted = [...userPapers].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
  for (const record of sorted) {
    if (record.paper && typeof record.paper.id === 'string') byId.set(record.paper.id, { paper: record.paper, origin: 'user' })
  }
  return { entries: [...byId.values()], byId }
}

/** 一次性读取全部试卷（非响应式） */
export async function loadPapers(): Promise<PaperCollection> {
  return buildPapers(await db.userPapers.toArray())
}

/** 全部试卷（响应式）。数据库尚未读到时为 undefined */
export function usePapers(): PaperCollection | undefined {
  return useLiveQuery(async () => buildPapers(await db.userPapers.toArray()), [], undefined)
}

/** 用户导入的试卷（响应式） */
export function useUserPapers(): UserPaperRecord[] | undefined {
  return useLiveQuery(() => db.userPapers.toArray(), [], undefined)
}

/** 保存用户导入的试卷；id 不能与内置试卷重复 */
export async function saveUserPaper(paper: Paper): Promise<void> {
  if (builtinPaperById.has(paper.id)) throw new Error(`试卷 id（${paper.id}）与内置试卷重复，请换一个 id`)
  await putSynced(db.userPapers, { id: paper.id, paper })
}

/** 删除用户导入的试卷。试卷里的题目会保留在题库里，需要的话可以在"我的题目"里删除 */
export async function deleteUserPaper(id: string): Promise<void> {
  await deleteSynced(db.userPapers, id)
}

/**
 * 导入一份试卷和它带的题目，在一个事务里完成：要么全部写入，要么什么都不写。
 * 题目不能与内置题目重名；id 相同的用户题目会被覆盖。
 */
export async function importPaperWithQuestions(paper: Paper, questions: readonly Question[]): Promise<void> {
  if (builtinPaperById.has(paper.id)) throw new Error(`试卷 id（${paper.id}）与内置试卷重复，请换一个 id`)
  for (const question of questions) {
    if (builtinQuestionById.has(question.id)) throw new Error(`题目 id（${question.id}）与内置题目重复，请换一个 id`)
  }
  await db.transaction('rw', db.userPapers, db.userQuestions, async () => {
    await bulkPutSynced(db.userQuestions, questions.map((question) => ({ id: question.id, question })))
    await putSynced(db.userPapers, { id: paper.id, paper })
  })
}
