// 本地存储层的集成测试：用 fake-indexeddb 模拟浏览器的 IndexedDB，真实地走一遍读写、备份与恢复。
// 注意：这个副作用导入必须排在最前面，要先有 indexedDB 全局对象，再加载数据库定义。
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, type KpStatusRecord, type Tombstone } from './schema'
import { deleteSynced, putSynced } from './synced'
import { BACKUP_FORMAT, createBackup, restoreBackup, type BackupFile } from './backup'
import { markKpStudied, setKpStatus } from './kpStatus'
import { addStudySeconds } from './studySession'
import { updateSettings } from './settings'
import { recordAttempt, refreshKpMastery } from './attempts'
import {
  applyQuestionOverrides,
  clearQuestionOverride,
  deleteErrorReport,
  deleteUserQuestion,
  loadQuestionBank,
  reportQuestionError,
  saveQuestionOverride,
  saveUserQuestion,
  toggleFavorite,
} from './questions'
import { backfillReviewSchedules, removeFromMistakes } from './reviews'
import { deleteUserPaper, importPaperWithQuestions, loadPapers } from './papers'
import { deleteExamResult, saveExamResult, updateExamResult } from './exams'
import { builtinQuestions } from '../data/questions'
import { builtinPapers } from '../data/papers'
import type { Question } from '../data/types'

/** 每个测试都从空数据库开始 */
beforeEach(async () => {
  await db.delete()
  await db.open()
})

/** 直接写入带指定时间戳的记录（绕过自动盖章），用来构造"新旧"关系 */
function kpRow(kpId: string, status: KpStatusRecord['status'], updatedAt: number): KpStatusRecord {
  return { kpId, status, mastery: 0, manual: false, lastStudiedAt: null, updatedAt }
}

function backupWith(tables: Record<string, unknown[]>): BackupFile {
  return { format: BACKUP_FORMAT, version: 1, exportedAt: '2027-03-01T00:00:00.000Z', tables }
}

describe('本地存储：读写与状态流转', () => {
  it('修改设置时只改动指定字段，其余保留默认值，并盖上更新时间', async () => {
    await updateSettings({ targetScore: 140 })
    const saved = await db.settings.get('app')
    expect(saved).toMatchObject({ id: 'app', examDate: '2027-12-25', targetScore: 140, theme: 'system', lastKpId: null })
    expect(saved!.updatedAt).toBeGreaterThan(0)
  })

  it('首次阅读的知识点自动变为"学习中"；手动设置后，阅读不再改写状态', async () => {
    await markKpStudied('DS-01.1')
    expect(await db.kpStatus.get('DS-01.1')).toMatchObject({ status: 'learning', manual: false })

    await setKpStatus('DS-01.1', 'mastered')
    expect(await db.kpStatus.get('DS-01.1')).toMatchObject({ status: 'mastered', manual: true })

    await markKpStudied('DS-01.1')
    expect(await db.kpStatus.get('DS-01.1')).toMatchObject({ status: 'mastered', manual: true })
    // 没有记录的知识点仍然是"未开始"，不会因为阅读别的知识点而产生记录
    expect(await db.kpStatus.get('DS-02.1')).toBeUndefined()
  })

  it('学习时长按自然日累加，不同日期互不影响', async () => {
    await addStudySeconds('2027-03-01', 15)
    await addStudySeconds('2027-03-01', 20)
    await addStudySeconds('2027-03-02', 7)
    expect(await db.studySessions.get('2027-03-01')).toMatchObject({ durationSec: 35 })
    expect(await db.studySessions.get('2027-03-02')).toMatchObject({ durationSec: 7 })
    // 不足 1 秒的忽略
    await addStudySeconds('2027-03-03', 0)
    expect(await db.studySessions.get('2027-03-03')).toBeUndefined()
  })

  it('删除记录时留下墓碑，键为"表名:主键"', async () => {
    await putSynced(db.kpStatus, kpRow('DS-01.1', 'learning', 0))
    await deleteSynced(db.kpStatus, 'DS-01.1')
    expect(await db.kpStatus.get('DS-01.1')).toBeUndefined()
    const tombstone: Tombstone | undefined = await db.tombstones.get('kpStatus:DS-01.1')
    expect(tombstone?.deletedAt).toBeGreaterThan(0)
    expect(tombstone?.updatedAt).toBe(tombstone?.deletedAt)
  })
})

describe('备份与恢复', () => {
  it('导出的文件包含全部学习数据；清空后整体恢复，数据与导出时完全一致', async () => {
    await updateSettings({ targetScore: 140, lastKpId: 'DS-01.2' })
    await setKpStatus('DS-01.1', 'mastered')
    await addStudySeconds('2027-03-01', 66)
    await db.favorites.put({ questionId: 'q1', updatedAt: 1 })

    const backup = await createBackup()
    expect(backup.format).toBe('kaoyan-408-backup')
    expect(backup.tables.settings).toHaveLength(1)
    expect(backup.tables.kpStatus).toHaveLength(1)
    expect(backup.tables.studySessions).toHaveLength(1)
    expect(backup.tables.favorites).toHaveLength(1)
    // 备份文件是纯 JSON，不依赖浏览器内部对象
    expect(() => JSON.parse(JSON.stringify(backup))).not.toThrow()

    // 模拟换了一台新设备：空数据库
    await db.delete()
    await db.open()
    expect(await db.kpStatus.count()).toBe(0)

    const summary = await restoreBackup(backup, 'replace')
    expect(summary.find((s) => s.table === 'kpStatus')).toMatchObject({ written: 1, removed: 0 })
    expect(await db.settings.get('app')).toMatchObject({ targetScore: 140, lastKpId: 'DS-01.2' })
    expect(await db.kpStatus.toArray()).toEqual(backup.tables.kpStatus)
    expect(await db.studySessions.toArray()).toEqual(backup.tables.studySessions)
    expect(await db.favorites.toArray()).toEqual(backup.tables.favorites)
  })

  it('合并：同一条以较新的为准，新记录补进来，旧备份不会让已删除的记录"复活"', async () => {
    // 本机：A 已更新（200），B 已删除（墓碑 300），D 在删除之后又被重建（400，晚于备份里的墓碑 350）
    await db.kpStatus.bulkPut([
      kpRow('A', 'mastered', 200),
      kpRow('D', 'learning', 400),
    ])
    await db.tombstones.put({ key: 'kpStatus:B', deletedAt: 300, updatedAt: 300 })
    const localA = await db.kpStatus.get('A')

    // 旧备份：A 是旧状态（100），B 还在（150），C 是本机没有的（50），里面还有一条 D 的旧墓碑（350）
    const backup = backupWith({
      kpStatus: [kpRow('A', 'learning', 100), kpRow('B', 'learning', 150), kpRow('C', 'learning', 50)],
      tombstones: [{ key: 'kpStatus:D', deletedAt: 350, updatedAt: 350 }],
    })

    const summary = await restoreBackup(backup, 'merge')
    expect(summary.find((s) => s.table === 'kpStatus')).toMatchObject({ written: 1, removed: 0 })

    // A 保留本机较新的版本
    expect((await db.kpStatus.get('A'))?.status).toBe('mastered')
    expect((await db.kpStatus.get('A'))?.updatedAt).toBe(localA?.updatedAt)
    // B 不会被旧备份恢复
    expect(await db.kpStatus.get('B')).toBeUndefined()
    // C 是新记录，补进来
    expect((await db.kpStatus.get('C'))?.updatedAt).toBe(50)
    // D 比备份里的墓碑新，保留
    expect((await db.kpStatus.get('D'))?.status).toBe('learning')
    // 备份里的墓碑也同步进来，以后在别的设备上也不会把 D 的旧记录带回来
    expect(await db.tombstones.get('kpStatus:D')).toMatchObject({ deletedAt: 350 })
  })

  it('合并：备份里较新的记录覆盖本机旧的；备份中的墓碑会删除本机较旧的记录', async () => {
    await db.kpStatus.bulkPut([kpRow('A', 'learning', 100), kpRow('B', 'learning', 100)])
    const backup = backupWith({
      kpStatus: [kpRow('A', 'mastered', 900)],
      tombstones: [{ key: 'kpStatus:B', deletedAt: 800, updatedAt: 800 }],
    })
    const summary = await restoreBackup(backup, 'merge')
    expect(summary.find((s) => s.table === 'kpStatus')).toMatchObject({ written: 1, removed: 1 })
    expect(await db.kpStatus.get('A')).toMatchObject({ status: 'mastered', updatedAt: 900 })
    expect(await db.kpStatus.get('B')).toBeUndefined()
  })

  it('损坏的记录（不是对象、缺少主键）会被跳过，不影响其余记录', async () => {
    const backup = backupWith({
      kpStatus: [kpRow('A', 'learning', 100), 'oops', 42, { noKey: true }, null],
    })
    const summary = await restoreBackup(backup, 'replace')
    expect(summary.find((s) => s.table === 'kpStatus')?.written).toBe(1)
    expect(await db.kpStatus.toArray()).toHaveLength(1)
  })

  it('整体替换会清空本机原有的数据', async () => {
    await db.kpStatus.bulkPut([kpRow('A', 'learning', 100), kpRow('B', 'learning', 100)])
    await restoreBackup(backupWith({ kpStatus: [kpRow('C', 'learning', 1)] }), 'replace')
    expect((await db.kpStatus.toArray()).map((r) => r.kpId)).toEqual(['C'])
  })
})

describe('题库、作答与掌握度', () => {
  const base = builtinQuestions[0]
  const single = builtinQuestions.find((q) => q.type === 'single_choice' && q.knowledgePointIds.length === 1)
  if (!single || single.type !== 'single_choice') throw new Error('内置题库里缺少单选题')

  const imported: Question = {
    ...single,
    id: 'U-20261228-ab12',
    source: 'exam',
    year: 2020,
    stem: '导入的真题题干',
    options: single.options.map((o) => ({ ...o })),
    knowledgePointIds: [...single.knowledgePointIds],
    tags: [...single.tags],
  }

  const answer = (correct: boolean) => ({
    questionId: single.id,
    userAnswer: correct ? single.answer : 'Z',
    isCorrect: correct,
    selfRating: null,
    score: correct ? single.score : 0,
    maxScore: single.score,
    durationSec: 5,
    mode: 'practice' as const,
    knowledgePointIds: [...single.knowledgePointIds],
  })

  it('题库 = 内置题目 + 对内置题目的修改 + 用户导入的题目', async () => {
    expect((await loadQuestionBank()).questions).toHaveLength(builtinQuestions.length)

    await saveUserQuestion(imported)
    await saveQuestionOverride(base.id, { difficulty: 5 })
    const bank = await loadQuestionBank()
    expect(bank.questions).toHaveLength(builtinQuestions.length + 1)
    expect(bank.byId.get(base.id)?.difficulty).toBe(5)
    expect(bank.byId.get(imported.id)).toEqual(imported)
    expect(bank.overrides).toHaveLength(1)

    // 放弃修改后恢复原题；删除用户题目后题库回到初始状态
    await clearQuestionOverride(base.id)
    await deleteUserQuestion(imported.id)
    const restored = await loadQuestionBank()
    expect(restored.byId.get(base.id)).toEqual(base)
    expect(restored.questions).toHaveLength(builtinQuestions.length)
    expect(await db.tombstones.get(`userQuestions:${imported.id}`)).toBeDefined()
  })

  it('不允许把题目以内置题目的 id 存为用户题目；原创来源不能存为用户题目', async () => {
    await expect(saveUserQuestion({ ...imported, id: base.id })).rejects.toThrow(/重复/)
    await expect(saveUserQuestion({ ...imported, source: 'original' })).rejects.toThrow(/真题或手动录入/)
  })

  it('对内置题目的修改如果把题目改坏，则不生效', () => {
    const patched = applyQuestionOverrides(builtinQuestions, [{ baseId: base.id, patch: { answer: 'Z' }, updatedAt: 0 }])
    expect(patched[0]).toBe(base)
    const fine = applyQuestionOverrides(builtinQuestions, [{ baseId: base.id, patch: { stem: '新题干', id: 'HACK' }, updatedAt: 0 }])
    expect(fine[0]).toMatchObject({ id: base.id, stem: '新题干' })
  })

  it('记录作答后更新知识点掌握度；证据不足时不改状态，连续做对后变为"已掌握"', async () => {
    const kpId = single.knowledgePointIds[0]

    for (let i = 0; i < 3; i++) await recordAttempt(answer(true))
    expect(await db.attempts.count()).toBe(3)
    expect(await db.kpStatus.get(kpId)).toMatchObject({ status: 'learning', manual: false, mastery: 53 })

    for (let i = 0; i < 4; i++) await recordAttempt(answer(true))
    expect(await db.kpStatus.get(kpId)).toMatchObject({ status: 'mastered', mastery: 83 })

    // 没有作答记录的知识点不会产生空行
    expect(await db.kpStatus.count()).toBe(1)
  })

  it('手动设置过的状态不会被做题结果改写，但掌握度照常更新', async () => {
    const kpId = single.knowledgePointIds[0]
    for (let i = 0; i < 7; i++) await recordAttempt(answer(true))
    await setKpStatus(kpId, 'review')
    await recordAttempt(answer(false))
    const record = await db.kpStatus.get(kpId)
    expect(record).toMatchObject({ status: 'review', manual: true, mastery: 76 })
  })

  it('重新计算掌握度时，旧记录（没有满分字段）按题目分值折算', async () => {
    const kpId = single.knowledgePointIds[0]
    await db.attempts.bulkPut([
      { ...answer(true), id: 'old-1', score: single.score, maxScore: null, attemptedAt: Date.now(), paperId: null, sessionGroupId: null, updatedAt: 1 },
    ])
    await refreshKpMastery([kpId])
    expect(await db.kpStatus.get(kpId)).toMatchObject({ mastery: 22 })
  })

  it('收藏可以来回切换并留下墓碑；报错记录可以保存和删除', async () => {
    await toggleFavorite(single.id)
    expect(await db.favorites.get(single.id)).toBeDefined()
    await toggleFavorite(single.id)
    expect(await db.favorites.get(single.id)).toBeUndefined()
    expect(await db.tombstones.get(`favorites:${single.id}`)).toBeDefined()

    const report = await reportQuestionError(single.id, '  解析里的结论有误  ')
    // 首尾空白被去掉
    expect(report.reason).toBe('解析里的结论有误')
    expect(await db.errorReports.get(report.id)).toBeDefined()
    await deleteErrorReport(report.id)
    expect(await db.errorReports.count()).toBe(0)
  })
})

describe('错题本与间隔复习', () => {
  const single = builtinQuestions.find((q) => q.type === 'single_choice' && q.knowledgePointIds.length === 1)
  if (!single || single.type !== 'single_choice') throw new Error('内置题库里缺少单选题')

  const attempt = (questionId: string, correct: boolean, mode: 'practice' | 'exam' | 'review') => ({
    questionId,
    userAnswer: correct ? 'A' : 'Z',
    isCorrect: correct,
    selfRating: null,
    score: correct ? single.score : 0,
    maxScore: single.score,
    durationSec: 3,
    mode,
    knowledgePointIds: [...single.knowledgePointIds],
  })

  const stageOf = async (questionId: string) => (await db.reviewSchedules.get(questionId))?.stage

  it('做错的题自动进入错题本；平时刷题答对不会改变计划；复习答对则逐轮推进，第五轮后移出', async () => {
    await recordAttempt(attempt(single.id, true, 'practice'))
    expect(await db.reviewSchedules.get(single.id)).toBeUndefined()

    await recordAttempt(attempt(single.id, false, 'practice'))
    let schedule = await db.reviewSchedules.get(single.id)
    expect(schedule).toMatchObject({ stage: 0 })
    expect(schedule!.nextReviewAt - Date.now()).toBeGreaterThan(23 * 3600 * 1000)

    await recordAttempt(attempt(single.id, true, 'practice'))
    await recordAttempt(attempt(single.id, true, 'exam'))
    expect(await stageOf(single.id)).toBe(0)

    for (const expected of [1, 2, 3, 4]) {
      await recordAttempt(attempt(single.id, true, 'review'))
      expect(await stageOf(single.id)).toBe(expected)
    }
    await recordAttempt(attempt(single.id, true, 'review'))
    expect(await db.reviewSchedules.get(single.id)).toBeUndefined()
    expect(await db.tombstones.get(`reviewSchedules:${single.id}`)).toBeDefined()
  })

  it('复习时答错回到第一轮', async () => {
    await recordAttempt(attempt(single.id, false, 'practice'))
    await recordAttempt(attempt(single.id, true, 'review'))
    expect(await stageOf(single.id)).toBe(1)
    await recordAttempt(attempt(single.id, false, 'review'))
    expect(await stageOf(single.id)).toBe(0)
  })

  it('移出错题本后，补建计划不会把它加回来；再次做错才会重新进入', async () => {
    await recordAttempt(attempt(single.id, false, 'practice'))
    await removeFromMistakes(single.id)
    expect(await db.reviewSchedules.get(single.id)).toBeUndefined()

    const attempts = await db.attempts.toArray()
    expect(await backfillReviewSchedules(attempts)).toBe(0)
    expect(await db.reviewSchedules.get(single.id)).toBeUndefined()

    await recordAttempt(attempt(single.id, false, 'exam'))
    expect(await stageOf(single.id)).toBe(0)
  })

  it('补建计划：错题本上线之前做错的题按最近一次做错的时间排复习', async () => {
    const other = builtinQuestions.find((q) => q.type === 'single_choice' && q.id !== single.id)!
    const twoDaysAgo = Date.now() - 2 * 24 * 3600 * 1000
    await db.attempts.bulkPut([
      { ...attempt(single.id, false, 'practice'), id: 'old-wrong', attemptedAt: twoDaysAgo, paperId: null, sessionGroupId: null, updatedAt: 1 },
      { ...attempt(other.id, true, 'practice'), id: 'old-right', attemptedAt: twoDaysAgo, paperId: null, sessionGroupId: null, updatedAt: 1 },
    ])

    expect(await backfillReviewSchedules(await db.attempts.toArray())).toBe(1)
    const schedule = await db.reviewSchedules.get(single.id)
    expect(schedule).toMatchObject({ stage: 0 })
    expect(Math.abs(schedule!.nextReviewAt - (twoDaysAgo + 24 * 3600 * 1000))).toBeLessThan(1000)
    expect(await db.reviewSchedules.get(other.id)).toBeUndefined()
    // 再补一次不会重复
    expect(await backfillReviewSchedules(await db.attempts.toArray())).toBe(0)
  })
})

describe('试卷与模考成绩', () => {
  const sample = builtinQuestions.find((q) => q.type === 'single_choice')!
  const examQuestion: Question = { ...sample, id: 'U-20261228-ex01', source: 'exam', year: 2020, stem: '真题题干', options: sample.options.map((o) => ({ ...o })), knowledgePointIds: [...sample.knowledgePointIds], tags: [...sample.tags] }
  const paper = { id: '408-2020', name: '2020 年真题', year: 2020, durationMinutes: 180, totalScore: sample.score, sections: [{ type: 'single_choice' as const, questionIds: [examQuestion.id] }] }

  it('导入试卷和题目后，试卷出现在试卷列表里，题目进入题库；删除试卷后题目保留', async () => {
    expect((await loadPapers()).byId.has(paper.id)).toBe(false)
    await importPaperWithQuestions(paper, [examQuestion])

    const papers = await loadPapers()
    expect(papers.byId.get(paper.id)).toEqual({ paper, origin: 'user' })
    // 内置试卷排在前面的结果不受影响
    expect(papers.entries.filter((e) => e.origin === 'builtin')).toHaveLength(builtinPapers.length)
    expect((await loadQuestionBank()).byId.get(examQuestion.id)).toEqual(examQuestion)

    await deleteUserPaper(paper.id)
    expect((await loadPapers()).byId.has(paper.id)).toBe(false)
    expect((await loadQuestionBank()).byId.get(examQuestion.id)).toEqual(examQuestion)
    expect(await db.tombstones.get(`userPapers:${paper.id}`)).toBeDefined()
  })

  it('试卷或题目与内置内容重名时拒绝导入，且什么都不写入', async () => {
    const builtinPaper = builtinPapers[0]
    await expect(importPaperWithQuestions({ ...paper, id: builtinPaper.id }, [examQuestion])).rejects.toThrow(/内置试卷重复/)
    await expect(importPaperWithQuestions(paper, [{ ...examQuestion, id: sample.id }])).rejects.toThrow(/内置题目重复/)
    expect(await db.userPapers.count()).toBe(0)
    expect(await db.userQuestions.count()).toBe(0)
  })

  it('模考成绩可以保存、更新自评和删除；备份里包含试卷和成绩', async () => {
    const finishedAt = Date.now()
    const detail = { status: 'grading' as const, startedAt: finishedAt - 60_000, paper, answers: { [examQuestion.id]: { chosen: sample.options[0].key, text: null } }, ratings: {}, autoSubmitted: false }
    await saveExamResult({ id: 'E-1', paperId: paper.id, paperName: paper.name, finishedAt, durationSec: 60, totalScore: 0, detail })
    expect((await db.examResults.get('E-1'))?.detail.status).toBe('grading')

    await updateExamResult('E-1', { ...detail, status: 'done' }, 2)
    expect(await db.examResults.get('E-1')).toMatchObject({ totalScore: 2, detail: { status: 'done' } })

    await importPaperWithQuestions(paper, [examQuestion])
    const backup = await createBackup()
    expect(backup.tables.examResults).toHaveLength(1)
    expect(backup.tables.userPapers).toHaveLength(1)

    await deleteExamResult('E-1')
    expect(await db.examResults.count()).toBe(0)
  })
})
