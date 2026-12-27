import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { NotebookPen } from 'lucide-react'
import type { Question } from '../../data/types'
import type { ExamResult, ReviewSchedule } from '../../db/schema'
import { useExamResults } from '../../db/exams'
import { toggleFavorite, useFavoriteIds, useQuestionBank, type QuestionBank } from '../../db/questions'
import { useReviewSchedules } from '../../db/reviews'
import { evaluateExam } from '../../lib/exam'
import { DEFAULT_PRACTICE_FILTER } from '../../lib/practice'
import { splitByDue } from '../../lib/review'
import { newId } from '../../lib/id'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { buttonVariants } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageLoading } from '../../components/ui/Spinner'
import { stemExcerpt } from '../../components/question/QuestionView'
import { PracticeSession, type PracticeSessionData, type SessionAnswer } from '../../components/practice/PracticeSession'
import { PracticeSummary } from '../../components/practice/PracticeSummary'

/**
 * 错题复习：/review
 * - /review 或 /review?due=1：今天到期的错题，过期的排前面（可用 subject 限定科目）；
 * - /review?q=题目id,题目id：复习指定的题；
 * - /review?exam=成绩id：复习某场模考里的错题。
 * 答对推进错题本的复习轮次，答错回到第一轮（见 lib/review.ts）。
 */
export function resolveReviewQuestions(
  params: URLSearchParams,
  bank: QuestionBank,
  schedules: readonly ReviewSchedule[],
  results: readonly ExamResult[],
  now: number,
): Question[] {
  const pick = (ids: readonly string[]) => ids.flatMap((id) => bank.byId.get(id) ?? [])

  const examId = params.get('exam')
  if (examId) {
    const result = results.find((r) => r.id === examId)
    if (!result) return []
    const evaluation = evaluateExam(result.detail.paper, result.detail.answers, result.detail.ratings, bank.byId)
    return pick(evaluation.questions.filter((q) => !q.correct).map((q) => q.questionId))
  }

  const ids = params.get('q')
  if (ids) return pick(ids.split(',').map((id) => id.trim()).filter(Boolean))

  const subject = params.get('subject')
  const due = splitByDue(schedules, now).due
  return pick(due.map((s) => s.questionId).filter((id) => {
    const question = bank.byId.get(id)
    return question && (!subject || question.subject === subject)
  }))
}

export default function ReviewPage() {
  useDocumentTitle('错题复习')
  useStudyTimer(true)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const bank = useQuestionBank()
  const schedules = useReviewSchedules()
  const results = useExamResults()
  const favorites = useFavoriteIds()
  const [loaded, setLoaded] = useState(false)
  const [questions, setQuestions] = useState<Question[]>([])
  const [session, setSession] = useState<PracticeSessionData | null>(null)
  const [summary, setSummary] = useState<{ session: PracticeSessionData; answers: SessionAnswer[] } | null>(null)

  // 进入页面时确定要复习的题目；开始之后名单不再变化（作答会改动复习计划）
  useEffect(() => {
    if (loaded || !bank || !schedules || !results) return
    setQuestions(resolveReviewQuestions(params, bank, schedules, results, Date.now()))
    setLoaded(true)
  }, [loaded, bank, schedules, results, params])

  const start = (list: Question[]) => {
    if (list.length === 0) return
    setSummary(null)
    setSession({ questions: list, filter: DEFAULT_PRACTICE_FILTER, order: 'sequential', count: 'all', groupId: newId('S'), startedAt: Date.now(), mode: 'review' })
    window.scrollTo({ top: 0 })
  }

  const back = <Link to="/mistakes" className={buttonVariants('ghost', 'sm')}>返回错题本</Link>

  if (!loaded || !favorites) return <PageLoading />

  if (summary) {
    return (
      <PracticeSummary
        session={summary.session}
        answers={summary.answers}
        onRetryWrong={() => {
          const wrongIds = new Set(summary.answers.filter((a) => !a.isCorrect).map((a) => a.questionId))
          start(summary.session.questions.filter((q) => wrongIds.has(q.id)))
        }}
        onAgain={() => start(summary.session.questions)}
        onBack={() => navigate('/mistakes')}
        backLabel="返回错题本"
      />
    )
  }

  if (session) {
    return (
      <PracticeSession
        session={session}
        favorites={favorites}
        onToggleFavorite={(questionId) => void toggleFavorite(questionId)}
        onFinish={(answers) => {
          setSummary({ session, answers })
          setSession(null)
          window.scrollTo({ top: 0 })
        }}
        onQuit={() => setSession(null)}
      />
    )
  }

  if (questions.length === 0) {
    return (
      <div className="mx-auto max-w-xl">
        <EmptyState
          icon={NotebookPen}
          title={params.get('q') || params.get('exam') ? '没有可复习的题目' : '今天没有到期的错题'}
          description={params.get('q') || params.get('exam') ? '这些题目可能已经从题库里删除了。' : '做错的题会自动收进错题本，到期后在这里复习。也可以去错题本看看还没到期的题。'}
          action={back}
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">错题复习</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          共 {questions.length} 题。每道题作答后立即显示答案和解析：答对进入下一轮，答错明天再复习。
        </p>
      </div>
      <ol className="space-y-1.5">
        {questions.map((question, index) => (
          <li key={question.id} data-subject={question.subject} className="text-sm text-zinc-700 dark:text-zinc-300">
            <span className="tabular-nums text-zinc-400">{index + 1}.</span> {stemExcerpt(question.stem, 60)}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonVariants('accent')} onClick={() => start(questions)}>
          开始复习
        </button>
        {back}
      </div>
    </div>
  )
}
