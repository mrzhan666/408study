import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { ExamAnswer, ExamDetail } from '../../db/schema'
import { recordAttempt } from '../../db/attempts'
import { clearExamDraft, loadExamDraft, saveExamDraft, saveExamResult } from '../../db/exams'
import { usePapers } from '../../db/papers'
import { useQuestionBank } from '../../db/questions'
import { createExamDraft, evaluateExam, examDurationSec, type ExamDraft } from '../../lib/exam'
import { newId } from '../../lib/id'
import { gradeChoice } from '../../lib/practice'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { Button, buttonVariants } from '../../components/ui/Button'
import { PageLoading } from '../../components/ui/Spinner'
import { ExamRunner, examRows, sectionTitles } from '../../components/exam/ExamRunner'

/**
 * 进行一场模考：/exam/:paperId
 * 作答实时保存在本机草稿里，刷新或误关页面后可以接着做；交卷后单选题立即判分并记录作答，
 * 综合题在成绩报告页自评后记录。
 */
export default function ExamTakePage() {
  useDocumentTitle('模考')
  useStudyTimer(true)
  const { paperId = '' } = useParams()
  const navigate = useNavigate()
  const papers = usePapers()
  const bank = useQuestionBank()
  // undefined：还在读取；null：无法进行
  const [draft, setDraft] = useState<ExamDraft | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [abandoning, setAbandoning] = useState(false)
  const draftRef = useRef<ExamDraft | null>(null)

  useEffect(() => {
    if (draft !== undefined || !papers || !bank) return
    // 优先接着做上次没完成的；否则从试卷列表新开一场
    const saved = loadExamDraft(paperId)
    if (saved) {
      draftRef.current = saved
      setDraft(saved)
      return
    }
    const entry = papers.byId.get(paperId)
    if (!entry) {
      setError('找不到这份试卷，可能已经被删除。')
      setDraft(null)
      return
    }
    const fresh = { ...createExamDraft(entry.paper), examId: newId('X') }
    saveExamDraft(fresh)
    draftRef.current = fresh
    setDraft(fresh)
  }, [draft, papers, bank, paperId])

  const rows = useMemo(() => (draft && bank ? examRows(draft.paper, bank.byId) : []), [draft, bank])
  const titles = useMemo(() => (draft && bank ? sectionTitles(draft.paper, bank.byId) : []), [draft, bank])

  const commit = (next: ExamDraft) => {
    draftRef.current = next
    setDraft(next)
    saveExamDraft(next)
  }
  const modify = (fn: (prev: ExamDraft) => ExamDraft) => {
    const prev = draftRef.current
    if (prev) commit(fn(prev))
  }

  const submit = async (auto: boolean) => {
    const current = draftRef.current
    if (!current || !bank || submitting) return
    setSubmitting(true)
    try {
      const finishedAt = Date.now()
      const evaluation = evaluateExam(current.paper, current.answers, {}, bank.byId)
      const detail: ExamDetail = {
        status: evaluation.pending > 0 ? 'grading' : 'done',
        startedAt: current.startedAt,
        paper: current.paper,
        answers: current.answers,
        ratings: {},
        autoSubmitted: auto,
      }
      // 单选题立即记录作答（没答的按错误计，进入错题本）；综合题在报告页自评后记录。
      // 这场模考的所有作答都以成绩记录 id 分组
      const resultId = newId('E')
      for (const row of examRows(current.paper, bank.byId)) {
        const question = row.question
        if (!question || question.type !== 'single_choice') continue
        const chosen = current.answers[question.id]?.chosen ?? null
        const graded = gradeChoice(question, chosen)
        await recordAttempt({
          questionId: question.id,
          userAnswer: chosen,
          isCorrect: graded.isCorrect,
          selfRating: null,
          score: graded.score,
          maxScore: question.score,
          durationSec: current.timeSpent[question.id] ?? 0,
          mode: 'exam',
          paperId: current.paperId,
          sessionGroupId: resultId,
          knowledgePointIds: question.knowledgePointIds,
        })
      }
      await saveExamResult({
        id: resultId,
        paperId: current.paperId,
        paperName: current.paper.name,
        finishedAt,
        durationSec: examDurationSec(current, finishedAt),
        totalScore: evaluation.total,
        detail,
      })
      clearExamDraft(current.paperId)
      navigate(`/exam/result/${resultId}`)
    } catch (e) {
      setError(`交卷时出错：${e instanceof Error ? e.message : '请重试'}`)
    } finally {
      setSubmitting(false)
    }
  }

  if (draft === undefined) return <PageLoading />

  if (!draft) {
    return (
      <div className="mx-auto max-w-xl space-y-4 text-center">
        <p className="text-zinc-700 dark:text-zinc-300">{error ?? '无法进行这场模考。'}</p>
        <Link to="/exam" className={buttonVariants('secondary')}>
          返回试卷列表
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <Link to="/exam" className="text-xs text-zinc-500 hover:underline dark:text-zinc-400">
            ← 试卷列表
          </Link>
          <h1 className="mt-0.5 truncate text-lg font-bold text-zinc-900 sm:text-xl dark:text-zinc-50">{draft.paper.name}</h1>
        </div>
        {abandoning ? (
          <span className="flex items-center gap-1 text-sm">
            <span className="text-zinc-500 dark:text-zinc-400">放弃本次模考？作答不会保存</span>
            <Button variant="danger" size="sm" onClick={() => { clearExamDraft(draft.paperId); navigate('/exam') }}>
              放弃
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setAbandoning(false)}>
              继续
            </Button>
          </span>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setAbandoning(true)}>
            放弃本次模考
          </Button>
        )}
      </header>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-400">
          {error}
        </p>
      )}

      <ExamRunner
        draft={draft}
        rows={rows}
        titles={titles}
        onAnswer={(questionId, answer: ExamAnswer) => modify((prev) => ({ ...prev, answers: { ...prev.answers, [questionId]: answer } }))}
        onToggleFlag={(questionId) =>
          modify((prev) => ({ ...prev, flags: prev.flags.includes(questionId) ? prev.flags.filter((id) => id !== questionId) : [...prev.flags, questionId] }))
        }
        onTick={(questionId) => modify((prev) => ({ ...prev, timeSpent: { ...prev.timeSpent, [questionId]: (prev.timeSpent[questionId] ?? 0) + 1 } }))}
        onSubmit={(auto) => void submit(auto)}
        submitting={submitting}
      />
    </div>
  )
}
