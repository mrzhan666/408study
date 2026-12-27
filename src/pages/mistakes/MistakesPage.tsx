import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Eye, NotebookPen, RotateCcw, X } from 'lucide-react'
import type { Question, SubjectCode } from '../../data/types'
import { SUBJECTS } from '../../data/subjects'
import { useAttempts } from '../../db/attempts'
import { toggleFavorite, useFavoriteIds, useQuestionBank } from '../../db/questions'
import { removeFromMistakes, useReviewSchedules } from '../../db/reviews'
import { summarizeAttempts, type AttemptStats } from '../../lib/practice'
import { isReviewDue, reviewDueLabel, reviewRoundLabel, splitByDue } from '../../lib/review'
import { formatDateTime } from '../../lib/time'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { Button, buttonVariants } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageLoading } from '../../components/ui/Spinner'
import { stemExcerpt } from '../../components/question/QuestionView'
import { FavoriteButton } from '../../components/practice/PracticeSession'
import { FilterChip } from '../../components/practice/FilterChip'
import type { ReviewSchedule } from '../../db/schema'

type View = 'due' | 'upcoming' | 'all'

interface MistakeItem {
  schedule: ReviewSchedule
  question: Question
  stats: AttemptStats | undefined
  due: boolean
}

/**
 * 错题本：/mistakes
 * 做错的题自动收进来，按 1 / 3 / 7 / 15 / 30 天安排复习；复习答对逐轮推进，五轮后移出。
 */
export default function MistakesPage() {
  useDocumentTitle('错题本')
  useStudyTimer(true)
  const bank = useQuestionBank()
  const attempts = useAttempts()
  const schedules = useReviewSchedules()
  const favorites = useFavoriteIds()
  const [params, setParams] = useSearchParams()
  const [now, setNow] = useState(() => Date.now())
  // 过几分钟"今天该复习"的名单可能变化，定时刷新
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const subjectParam = params.get('subject')
  const subject = SUBJECTS.some((s) => s.code === subjectParam) ? (subjectParam as SubjectCode) : null
  const viewParam = params.get('view')
  const view: View = viewParam === 'upcoming' || viewParam === 'all' ? viewParam : 'due'

  const stats = useMemo(() => (attempts ? summarizeAttempts(attempts) : undefined), [attempts])
  const items: MistakeItem[] | undefined = useMemo(() => {
    if (!bank || !schedules) return undefined
    const { due, upcoming } = splitByDue(schedules, now)
    const toItems = (list: ReviewSchedule[], isDue: boolean): MistakeItem[] =>
      list.flatMap((schedule) => {
        const question = bank.byId.get(schedule.questionId)
        if (!question) return [] // 题目已被删除
        return [{ schedule, question, stats: stats?.get(question.id), due: isDue }]
      })
    const all = [...toItems(due, true), ...toItems(upcoming, false)]
    return subject ? all.filter((item) => item.question.subject === subject) : all
  }, [bank, schedules, stats, now, subject])

  if (!bank || !favorites || !items) return <PageLoading />

  const dueItems = items.filter((item) => item.due)
  const upcomingItems = items.filter((item) => !item.due)
  const shown = view === 'due' ? dueItems : view === 'upcoming' ? upcomingItems : items
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value === null) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }
  const reviewHref = (list: MistakeItem[]) => {
    if (view === 'due' && !subject) return '/review'
    return `/review?q=${list.map((item) => item.question.id).join(',')}`
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">错题本</h1>
          <p className="mt-1 text-sm tabular-nums text-zinc-600 dark:text-zinc-400">
            共 {items.length} 题 · 今天该复习 <span className="font-semibold text-zinc-900 dark:text-zinc-50">{dueItems.length}</span> 题
            <span className="mx-1.5 text-zinc-300 dark:text-zinc-700">|</span>
            做错的题自动收入，按 1 / 3 / 7 / 15 / 30 天复习五轮后移出
          </p>
        </div>
        {dueItems.length > 0 && (
          <Link to={reviewHref(dueItems)} className={buttonVariants('accent')}>
            <RotateCcw className="size-4" aria-hidden="true" />
            开始复习（{dueItems.length} 题）
          </Link>
        )}
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="科目">
          <FilterChip active={subject === null} onClick={() => setParam('subject', null)}>
            全部
          </FilterChip>
          {SUBJECTS.map((s) => (
            <FilterChip key={s.code} active={subject === s.code} onClick={() => setParam('subject', s.code)}>
              {s.name}
            </FilterChip>
          ))}
        </div>
        <div className="flex gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800" role="tablist" aria-label="视图">
          {(
            [
              ['due', `今天该复习 ${dueItems.length}`],
              ['upcoming', `未到期 ${upcomingItems.length}`],
              ['all', `全部 ${items.length}`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={view === value}
              onClick={() => setParam('view', value === 'due' ? null : value)}
              className={`h-8 cursor-pointer rounded-lg px-3 text-sm font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-subject ${
                view === value ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-950 dark:text-white' : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <Card>
          <EmptyState icon={NotebookPen} title="错题本是空的" description="刷题、模考、复习时做错的题会自动收进来，第二天开始安排复习。" action={<Link to="/practice" className={buttonVariants('secondary')}>去刷题</Link>} />
        </Card>
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState
            icon={NotebookPen}
            title={view === 'due' ? '今天的复习任务完成了' : '没有这一类的错题'}
            description={view === 'due' ? '今天到期的错题都复习过了，明天再来看看。' : '换个视图或科目看看。'}
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {shown.map(({ schedule, question, stats }) => {
            const remove = () => void removeFromMistakes(question.id)
            return (
              <li key={question.id} data-subject={question.subject}>
                <Card className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={schedule.stage === 0 ? 'orange' : 'blue'}>{reviewRoundLabel(schedule.stage)}</Badge>
                        <Badge tone={isReviewDue(schedule.nextReviewAt, now) ? 'red' : 'zinc'}>{reviewDueLabel(schedule.nextReviewAt, now)}</Badge>
                        <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                          做错 {stats?.wrong ?? 0} 次{stats?.lastAt ? ` · 最近 ${formatDateTime(stats.lastAt)}` : ''}
                        </span>
                      </div>
                      <Link to={`/questions/${encodeURIComponent(question.id)}`} className="mt-2 block text-sm font-medium text-zinc-900 hover:underline sm:text-base dark:text-zinc-100">
                        {stemExcerpt(question.stem, 100)}
                      </Link>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <FavoriteButton active={favorites.has(question.id)} onClick={() => void toggleFavorite(question.id)} />
                      <Link to={`/review?q=${encodeURIComponent(question.id)}`} className={buttonVariants('ghost', 'sm')}>
                        <RotateCcw className="size-4" aria-hidden="true" />
                        复习这题
                      </Link>
                      <Link to={`/questions/${encodeURIComponent(question.id)}`} className={buttonVariants('ghost', 'sm')} aria-label="查看解析">
                        <Eye className="size-4" aria-hidden="true" />
                      </Link>
                      <TwoStepRemove onConfirm={remove} />
                    </div>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      {view === 'all' && dueItems.length > 0 && (
        <p className="text-center">
          <Link to={reviewHref(dueItems)} className={buttonVariants('secondary')}>
            <RotateCcw className="size-4" aria-hidden="true" />
            复习其中到期的 {dueItems.length} 题
          </Link>
        </p>
      )}
    </div>
  )
}

/** "移出错题本"需要两步：点一次变成确认，再点才真正移出 */
function TwoStepRemove({ onConfirm }: { onConfirm: () => void }) {
  const [arming, setArming] = useState(false)
  return arming ? (
    <span className="inline-flex items-center gap-1">
      <Button variant="danger" size="sm" onClick={onConfirm}>
        确认移出
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setArming(false)}>
        取消
      </Button>
    </span>
  ) : (
    <Button variant="ghost" size="sm" onClick={() => setArming(true)}>
      <X className="size-4" aria-hidden="true" />
      移出
    </Button>
  )
}
