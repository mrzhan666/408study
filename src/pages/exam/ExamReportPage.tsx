import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Check, Minus, RotateCcw, X } from 'lucide-react'
import type { ExamDetail, SelfRating } from '../../db/schema'
import type { Question, SubjectCode } from '../../data/types'
import { subjectName } from '../../data/subjects'
import { recordAttempt } from '../../db/attempts'
import { deleteExamResult, getExamResult, mergeExamRating, updateExamResult, useExamResults } from '../../db/exams'
import { usePapers } from '../../db/papers'
import { useQuestionBank } from '../../db/questions'
import { evaluateExam, overallSelfRating, type ExamEvaluation, type ExamQuestionResult, type ExamScoreBand } from '../../lib/exam'
import { accuracyPercent, gradeComprehensive, TYPE_LABELS } from '../../lib/practice'
import { formatDateTime, formatDuration } from '../../lib/time'
import { cn } from '../../lib/cn'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { Button, buttonVariants } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Card, CardBody, CardHeader, CardTitle } from '../../components/ui/Card'
import { PageLoading } from '../../components/ui/Spinner'
import { AnswerReveal, OptionsBlock, QuestionStem, SubQuestionsBlock, stemExcerpt } from '../../components/question/QuestionView'
import { examRows, sectionTitles } from '../../components/exam/ExamRunner'

/**
 * 一场模考的成绩报告：/exam/result/:examId
 * 单选题交卷后已经判分；综合题先在这里对照参考答案自评，评完后才显示最终成绩。
 */

function Band({ label, score, max, extra }: { label: string; score: number; max: number; extra?: string }) {
  const percent = accuracyPercent(score, max) ?? 0
  return (
    <li className="px-5 py-3">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium text-zinc-900 dark:text-zinc-100">
          {label}
          {extra && <span className="ml-2 text-xs font-normal text-zinc-500 dark:text-zinc-400">{extra}</span>}
        </span>
        <span className="shrink-0 tabular-nums text-zinc-900 dark:text-zinc-50">
          {score} <span className="text-zinc-400">/ {max}</span>
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800" aria-hidden="true">
        <div className="h-full rounded-full bg-subject" style={{ width: `${percent}%` }} />
      </div>
    </li>
  )
}

/** 综合题的作答区：我写的内容 */
function MyAnswer({ text }: { text: string | null | undefined }) {
  return (
    <div className="rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-800/60">
      <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">我的作答</p>
      {text?.trim() ? (
        <p className="mt-1 whitespace-pre-wrap leading-relaxed text-zinc-800 dark:text-zinc-200">{text}</p>
      ) : (
        <p className="mt-1 text-zinc-500 dark:text-zinc-400">（未作答）</p>
      )}
    </div>
  )
}

/** 综合题的自评卡：题干、我的作答、参考答案与评分要点 */
function GradingCard({
  number,
  question,
  detail,
  onRate,
}: {
  number: number
  question: Question
  detail: ExamDetail
  onRate: (questionId: string, label: string, rating: SelfRating) => void
}) {
  if (question.type !== 'comprehensive') return null
  return (
    <Card data-subject={question.subject} className="p-4 sm:p-5">
      <p className="text-xs font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
        第 {number} 题 · 综合题 · {question.score} 分
      </p>
      <QuestionStem question={question} className="mt-2" />
      <MyAnswer text={detail.answers[question.id]?.text} />
      <SubQuestionsBlock
        className="mt-4"
        question={question}
        revealed
        ratings={detail.ratings[question.id] ?? {}}
        onRate={(label, rating) => onRate(question.id, label, rating)}
      />
    </Card>
  )
}

/** 结果图标：答对 / 答错 / 未作答 */
function Mark({ result }: { result: ExamQuestionResult }) {
  if (!result.answered) return <Minus className="mt-0.5 size-4 shrink-0 text-zinc-400" aria-label="未作答" />
  return result.correct ? (
    <Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="答对" />
  ) : (
    <X className="mt-0.5 size-4 shrink-0 text-red-500 dark:text-red-400" aria-label="答错" />
  )
}

function ResultLine({ number, question, result }: { number: number; question: Question; result: ExamQuestionResult }) {
  return (
    <>
      <Mark result={result} />
      <span className="min-w-0 flex-1">
        <span className={cn('line-clamp-1 text-sm text-zinc-900 dark:text-zinc-100', !result.correct && 'font-medium')}>
          <span className="tabular-nums text-zinc-500 dark:text-zinc-400">{number}.</span> {stemExcerpt(question.stem, 60)}
        </span>
        <span className="mt-0.5 block text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
          {TYPE_LABELS[question.type]} · {result.score} / {result.maxScore} 分{!result.answered && ' · 未作答'}
        </span>
      </span>
    </>
  )
}

/** 做错或未作答的题：点击展开题干、我的选择、答案与解析 */
function ReviewItem({ number, question, result, detail }: { number: number; question: Question; result: ExamQuestionResult; detail: ExamDetail }) {
  const [open, setOpen] = useState(false)
  const answer = detail.answers[question.id]
  return (
    <li data-subject={question.subject} className="border-b border-zinc-100 last:border-b-0 dark:border-zinc-800">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-start gap-3 px-5 py-3 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-subject dark:hover:bg-zinc-800/60"
      >
        <ResultLine number={number} question={question} result={result} />
        <span className="mt-0.5 shrink-0 text-xs text-zinc-400">{open ? '收起' : '看解析'}</span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-dashed border-zinc-200 px-5 py-4 dark:border-zinc-700">
          <QuestionStem question={question} />
          {question.type === 'single_choice' ? (
            <OptionsBlock question={question} chosen={answer?.chosen ?? null} revealed />
          ) : (
            <MyAnswer text={answer?.text} />
          )}
          <AnswerReveal question={question} tone={question.type === 'single_choice' ? (result.correct ? 'correct' : 'wrong') : 'neutral'} />
          {question.type === 'comprehensive' && <SubQuestionsBlock question={question} revealed />}
          <Link to={`/questions/${encodeURIComponent(question.id)}`} className={buttonVariants('ghost', 'sm')}>
            在题库里查看这道题 →
          </Link>
        </div>
      )}
    </li>
  )
}

export default function ExamReportPage() {
  useDocumentTitle('模考成绩')
  const { examId = '' } = useParams()
  const bank = useQuestionBank()
  const papers = usePapers()
  const results = useExamResults()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const result = results?.find((r) => r.id === examId)
  const detail = result?.detail
  const rows = result && bank && detail ? examRows(detail.paper, bank.byId) : []
  const titles = result && bank && detail ? sectionTitles(detail.paper, bank.byId) : []
  const evaluation: ExamEvaluation | null = result && bank && detail ? evaluateExam(detail.paper, detail.answers, detail.ratings, bank.byId) : null

  if (!results || !bank || !papers) return <PageLoading />
  if (!result || !detail || !evaluation) {
    return (
      <div className="mx-auto max-w-xl space-y-4 text-center">
        <p className="text-zinc-700 dark:text-zinc-300">找不到这场模考的成绩记录。</p>
        <Link to="/exam" className={buttonVariants('secondary')}>
          返回试卷列表
        </Link>
      </div>
    )
  }

  const grading = detail.status === 'grading'
  const comprehensive = rows.flatMap((row) => (row.question?.type === 'comprehensive' ? [{ number: row.number, question: row.question }] : []))
  const resultOf = (questionId: string) => evaluation.questions.find((q) => q.questionId === questionId)
  const wrongOnes = rows.flatMap((row) => {
    const r = row.question ? resultOf(row.question.id) : undefined
    return row.question && r && (!r.correct || !r.answered) ? [{ number: row.number, question: row.question, result: r }] : []
  })
  const wrongCount = wrongOnes.length
  // 快速组卷的试卷只在本次模考中存在，考完就不能"再考一次"
  const canRetake = papers.byId.has(result.paperId)

  // 快速连点多个小问时，写入走事务合并，避免互相覆盖
  const rate = async (questionId: string, label: string, rating: SelfRating) => {
    await mergeExamRating(result.id, questionId, label, rating)
  }

  const finish = async (remainingAsUnknown: boolean) => {
    setBusy(true)
    setError(null)
    try {
      // 从数据库取最新的自评（响应式数据可能还没刷新到刚点完的那一下）
      const latest = (await getExamResult(result.id)) ?? result
      const ratings: ExamDetail['ratings'] = { ...latest.detail.ratings }
      if (remainingAsUnknown) {
        for (const { question } of comprehensive) {
          if (question.type !== 'comprehensive') continue
          const current = { ...(ratings[question.id] ?? {}) }
          for (const sub of question.subQuestions) if (!current[sub.label]) current[sub.label] = 'unknown'
          ratings[question.id] = current
        }
      }
      const final = evaluateExam(latest.detail.paper, latest.detail.answers, ratings, bank.byId)
      if (final.pending > 0) {
        setError('还有综合题的小问没有自评，请全部评完后再完成评分。')
        return
      }
      // 综合题的自评现在才记入作答记录（和这场模考的其它作答放在同一组）
      for (const { question } of comprehensive) {
        if (question.type !== 'comprehensive') continue
        const mine = ratings[question.id] ?? {}
        const grade = gradeComprehensive(question, mine)
        if (!grade) continue
        await recordAttempt({
          questionId: question.id,
          userAnswer: { ...mine },
          isCorrect: grade.passed,
          selfRating: overallSelfRating(mine),
          score: grade.score,
          maxScore: question.score,
          durationSec: 0,
          mode: 'exam',
          paperId: result.paperId,
          sessionGroupId: result.id,
          knowledgePointIds: question.knowledgePointIds,
        })
      }
      await updateExamResult(result.id, { ...latest.detail, ratings, status: 'done' }, final.total)
    } catch (e) {
      setError(`保存时出错：${e instanceof Error ? e.message : '请重试'}`)
    } finally {
      setBusy(false)
    }
  }

  if (grading) {
    const choiceBand = evaluation.bySection.find((b) => b.type === 'single_choice')
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="space-y-1">
          <Link to="/exam" className="text-xs text-zinc-500 hover:underline dark:text-zinc-400">
            ← 试卷列表
          </Link>
          <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">{detail.paper.name}</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {detail.autoSubmitted && (
              <Badge tone="orange" className="mr-2">
                时间到，已自动交卷
              </Badge>
            )}
            单选题已判分：{choiceBand?.score ?? 0} / {choiceBand?.max ?? 0} 分。下面 {comprehensive.length} 道综合题请对照参考答案，给每一问选择你的掌握情况，评完后显示总分。
          </p>
        </header>

        {comprehensive.map(({ number, question }) => (
          <GradingCard key={question.id} number={number} question={question} detail={detail} onRate={(qid, label, rating) => void rate(qid, label, rating)} />
        ))}

        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-zinc-600 tabular-nums dark:text-zinc-400">
              当前总分 <span className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">{evaluation.total}</span> / {evaluation.max} 分
              {evaluation.pending > 0 && <span className="ml-2">· 还有 {evaluation.pending} 道综合题没评完</span>}
            </p>
            <div className="flex flex-wrap gap-2">
              {evaluation.pending > 0 && (
                <Button variant="ghost" disabled={busy} onClick={() => void finish(true)}>
                  没评的按"不会"计
                </Button>
              )}
              <Button disabled={busy || evaluation.pending > 0} onClick={() => void finish(false)}>
                完成评分
              </Button>
            </div>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </Card>
      </div>
    )
  }

  const subjects = (Object.entries(evaluation.bySubject) as [SubjectCode, ExamScoreBand][]).filter(([, band]) => band.count > 0)

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="space-y-1">
        <Link to="/exam" className="text-xs text-zinc-500 hover:underline dark:text-zinc-400">
          ← 试卷列表
        </Link>
        <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">{detail.paper.name}</h1>
        <p className="text-sm tabular-nums text-zinc-500 dark:text-zinc-400">
          {formatDateTime(result.finishedAt)} · 用时 {formatDuration(result.durationSec)} · 得分率 {accuracyPercent(evaluation.total, evaluation.max)}% · 已答{' '}
          {evaluation.answered} / {evaluation.questions.length} 题
          {detail.autoSubmitted && (
            <Badge tone="orange" className="ml-2">
              时间到，自动交卷
            </Badge>
          )}
        </p>
      </header>

      <Card>
        <CardBody className="px-6 py-8 text-center">
          <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">总分</p>
          <p className="mt-2 text-6xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
            {evaluation.total}
            <span className="ml-2 text-2xl font-medium text-zinc-500 dark:text-zinc-400">/ {evaluation.max} 分</span>
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            {wrongCount > 0 && (
              <Link to={`/review?exam=${encodeURIComponent(result.id)}`} className={buttonVariants('accent')}>
                <RotateCcw className="size-4" aria-hidden="true" />
                复习本卷错题（{wrongCount}）
              </Link>
            )}
            {canRetake && (
              <Link to={`/exam/${encodeURIComponent(result.paperId)}`} className={buttonVariants(wrongCount > 0 ? 'secondary' : 'accent')}>
                再考一次
              </Link>
            )}
            <Link to="/exam" className={buttonVariants('ghost')}>
              返回试卷列表
            </Link>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>各部分得分</CardTitle>
          </CardHeader>
          <ul className="border-t border-zinc-100 dark:border-zinc-800">
            {evaluation.bySection.map((band, index) => (
              <Band key={band.type} label={titles[index] ?? TYPE_LABELS[band.type]} score={band.score} max={band.max} extra={`答对 ${band.correct} / ${band.count}`} />
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>各科得分</CardTitle>
          </CardHeader>
          <ul className="border-t border-zinc-100 dark:border-zinc-800">
            {subjects.map(([code, band]) => (
              <li key={code} data-subject={code}>
                <Band label={subjectName(code)} score={band.score} max={band.max} extra={`答对 ${band.correct} / ${band.count}`} />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>
            题目情况
            <span className="ml-2 text-xs font-normal tabular-nums text-zinc-500 dark:text-zinc-400">
              做错或未作答 {wrongCount} 题，点击可看解析
            </span>
          </CardTitle>
        </CardHeader>
        <ul className="border-t border-zinc-100 dark:border-zinc-800">
          {rows.map((row) => {
            const question = row.question
            const r = question ? resultOf(question.id) : undefined
            if (!question || !r) {
              return (
                <li key={`missing-${row.number}`} className="px-5 py-3 text-sm text-zinc-500 dark:text-zinc-400">
                  第 {row.number} 题的题目已被删除
                </li>
              )
            }
            return r.correct ? (
              <li key={question.id} data-subject={question.subject}>
                <Link
                  to={`/questions/${encodeURIComponent(question.id)}`}
                  className="flex items-start gap-3 px-5 py-3 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-subject dark:hover:bg-zinc-800/60"
                >
                  <ResultLine number={row.number} question={question} result={r} />
                </Link>
              </li>
            ) : (
              <ReviewItem key={question.id} number={row.number} question={question} result={r} detail={detail} />
            )
          })}
        </ul>
      </Card>

      <p className="text-center">
        {confirmDelete ? (
          <span className="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
            删除这条成绩记录？（题目作答记录保留）
            <Button variant="danger" size="sm" disabled={busy} onClick={() => void deleteExamResult(result.id)}>
              确认删除
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
              取消
            </Button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="cursor-pointer text-xs text-zinc-400 underline underline-offset-2 hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300">
            删除这条成绩记录
          </button>
        )}
      </p>
    </div>
  )
}
