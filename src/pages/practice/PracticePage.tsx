import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { Difficulty, QuestionSource, QuestionType, SubjectCode } from '../../data/types'
import { content } from '../../data/content'
import { useAttempts } from '../../db/attempts'
import { toggleFavorite, useFavoriteIds, useQuestionBank } from '../../db/questions'
import { toDateKey, todayKey } from '../../lib/time'
import { newId } from '../../lib/id'
import {
  accuracyPercent,
  buildSession,
  DEFAULT_PRACTICE_FILTER,
  filterQuestions,
  summarizeAttempts,
  type PracticeFilter,
  type QuestionStatus,
} from '../../lib/practice'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { buttonVariants } from '../../components/ui/Button'
import { PageLoading } from '../../components/ui/Spinner'
import { PracticeFilterCard, type PracticeLaunch } from '../../components/practice/PracticeFilterCard'
import { PracticeSession, type PracticeSessionData, type SessionAnswer } from '../../components/practice/PracticeSession'
import { PracticeSummary } from '../../components/practice/PracticeSummary'

const FILTER_KEY = 'k408.practiceFilter'

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

/** 上次使用的筛选条件（存在本机）；读不出来就当没有 */
function loadSavedFilter(): PracticeFilter | null {
  try {
    const raw = localStorage.getItem(FILTER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, unknown> | null
    if (!parsed || typeof parsed !== 'object') return null
    const status = String(parsed.status)
    return {
      subjects: stringList(parsed.subjects) as SubjectCode[],
      chapterIds: stringList(parsed.chapterIds),
      knowledgePointIds: stringList(parsed.knowledgePointIds),
      types: stringList(parsed.types) as QuestionType[],
      sources: stringList(parsed.sources) as QuestionSource[],
      difficulties: stringList(parsed.difficulties)
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5) as Difficulty[],
      status: (['all', 'fresh', 'wrong', 'done', 'favorite'] as const).includes(status as QuestionStatus)
        ? (status as QuestionStatus)
        : 'all',
    }
  } catch {
    return null
  }
}

/**
 * 从网址带入的预设：/practice?kp=DS-03.2 只练这个知识点，?chapter=DS-03 练这一章，
 * ?status=wrong 直接练错题。都没有时用上次保存的条件。
 */
function initialFilter(params: URLSearchParams): PracticeFilter {
  const saved = loadSavedFilter() ?? DEFAULT_PRACTICE_FILTER
  const kpId = params.get('kp')
  const kp = kpId ? content.kpById.get(kpId) : undefined
  if (kp) return { ...DEFAULT_PRACTICE_FILTER, subjects: [kp.subject], chapterIds: [kp.chapterId], knowledgePointIds: [kp.id] }
  const chapterId = params.get('chapter')
  const chapter = chapterId ? content.chapterById.get(chapterId) : undefined
  if (chapter) return { ...DEFAULT_PRACTICE_FILTER, subjects: [chapter.subject], chapterIds: [chapter.id] }
  const status = params.get('status')
  if (status === 'wrong' || status === 'fresh' || status === 'favorite' || status === 'done') return { ...saved, status }
  return saved
}

export default function PracticePage() {
  useDocumentTitle('刷题')
  // 刷题时间计入学习时长
  useStudyTimer(true)

  const bank = useQuestionBank()
  const attempts = useAttempts()
  const favorites = useFavoriteIds()
  const [params] = useSearchParams()
  const [session, setSession] = useState<PracticeSessionData | null>(null)
  const [summary, setSummary] = useState<{ session: PracticeSessionData; answers: SessionAnswer[] } | null>(null)

  const stats = useMemo(() => (attempts ? summarizeAttempts(attempts) : undefined), [attempts])
  const today = useMemo(() => {
    if (!attempts) return { count: 0, correct: 0 }
    const key = todayKey()
    const list = attempts.filter((a) => toDateKey(new Date(a.attemptedAt)) === key)
    return { count: list.length, correct: list.filter((a) => a.isCorrect).length }
  }, [attempts])

  const start = ({ filter, order, count }: PracticeLaunch, questionsOverride?: ReturnType<typeof buildSession>) => {
    if (!bank || !stats || !favorites) return
    const questions = questionsOverride ?? buildSession(filterQuestions(bank.questions, filter, stats, favorites), order, count)
    if (questions.length === 0) return
    setSummary(null)
    setSession({ questions, filter, order, count, groupId: newId('S'), startedAt: Date.now() })
    window.scrollTo({ top: 0 })
  }

  const retryWrong = () => {
    if (!summary) return
    const wrongIds = new Set(summary.answers.filter((a) => !a.isCorrect).map((a) => a.questionId))
    const questions = summary.session.questions.filter((q) => wrongIds.has(q.id))
    start({ filter: summary.session.filter, order: 'sequential', count: 'all' }, questions)
  }

  if (!bank || !stats || !favorites) return <PageLoading />

  if (summary) {
    return (
      <PracticeSummary
        session={summary.session}
        answers={summary.answers}
        onRetryWrong={retryWrong}
        onAgain={() => start({ filter: summary.session.filter, order: summary.session.order, count: summary.session.count })}
        onBack={() => setSummary(null)}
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

  const accuracy = accuracyPercent(today.correct, today.count)

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">刷题</h1>
          <p className="mt-1 text-sm text-zinc-500 tabular-nums dark:text-zinc-400">
            题库共 {bank.questions.length} 题 · 今天做了 {today.count} 题{accuracy !== null ? `，正确率 ${accuracy}%` : ''}
          </p>
        </div>
        <Link to="/questions" className={buttonVariants('ghost', 'sm')}>
          浏览全部题目 →
        </Link>
      </header>

      <PracticeFilterCard
        bank={bank}
        stats={stats}
        favorites={favorites}
        initial={initialFilter(params)}
        onLaunch={(launch) => start(launch)}
      />
    </div>
  )
}
