import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { BookX, Search } from 'lucide-react'
import { content } from '../../data/content'
import { SUBJECTS } from '../../data/subjects'
import type { Question, QuestionSource, QuestionType, SubjectCode } from '../../data/types'
import { useAttempts } from '../../db/attempts'
import { toggleFavorite, useFavoriteIds, useQuestionBank } from '../../db/questions'
import { compareQuestions, DEFAULT_PRACTICE_FILTER, filterQuestions, sourceLabel, summarizeAttempts, type AttemptStats, type PracticeFilter, type QuestionStatus, TYPE_LABELS } from '../../lib/practice'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageLoading } from '../../components/ui/Spinner'
import { FilterChip } from '../../components/practice/FilterChip'
import { FavoriteButton } from '../../components/practice/PracticeSession'
import { QuestionMeta, stemExcerpt } from '../../components/question/QuestionView'

const STATUS_OPTIONS: readonly { value: QuestionStatus; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'fresh', label: '没做过' },
  { value: 'wrong', label: '做错过' },
  { value: 'done', label: '做过' },
  { value: 'favorite', label: '已收藏' },
]

/** 这道题的做题情况文字，如"对 2 · 错 1" */
function StatsText({ stats }: { stats: AttemptStats | undefined }) {
  if (!stats || stats.attempts === 0) return <span className="text-xs text-zinc-400 dark:text-zinc-500">没做过</span>
  return (
    <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
      <span className={stats.correct > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}>对 {stats.correct}</span>
      {' · '}
      <span className={stats.wrong > 0 ? 'text-red-500 dark:text-red-400' : ''}>错 {stats.wrong}</span>
    </span>
  )
}

export default function QuestionBankPage() {
  useDocumentTitle('题库')
  const bank = useQuestionBank()
  const attempts = useAttempts()
  const favorites = useFavoriteIds()
  const [params, setParams] = useSearchParams()

  const subjectParam = params.get('subject') ?? ''
  const subjects = subjectParam.split(',').filter(Boolean) as SubjectCode[]
  const chapterId = params.get('chapter') ?? ''
  const type = params.get('type') ?? ''
  const source = params.get('source') ?? ''
  const rawStatus = params.get('status') ?? 'all'
  const status: QuestionStatus = STATUS_OPTIONS.some((o) => o.value === rawStatus) ? (rawStatus as QuestionStatus) : 'all'
  const keyword = (params.get('q') ?? '').trim()

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  const stats = useMemo(() => (attempts ? summarizeAttempts(attempts) : undefined), [attempts])
  const list = useMemo(() => {
    if (!bank || !stats || !favorites) return []
    const filter: PracticeFilter = {
      ...DEFAULT_PRACTICE_FILTER,
      subjects: subjectParam.split(',').filter(Boolean) as SubjectCode[],
      chapterIds: chapterId ? [chapterId] : [],
      types: type ? ([type] as QuestionType[]) : [],
      sources: source ? ([source] as QuestionSource[]) : [],
      status,
    }
    const byKeyword = (q: Question) => {
      if (keyword === '') return true
      const haystack = `${q.id} ${q.stem} ${q.tags.join(' ')} ${q.knowledgePointIds.map((id) => content.kpById.get(id)?.name ?? '').join(' ')}`.toLowerCase()
      return keyword.toLowerCase().split(/\s+/).every((term) => haystack.includes(term))
    }
    return filterQuestions(bank.questions, filter, stats, favorites).filter(byKeyword).sort(compareQuestions)
  }, [bank, stats, favorites, subjectParam, chapterId, type, source, status, keyword])

  if (!bank || !stats || !favorites) return <PageLoading />

  const chapters = content.chapters.filter((c) => subjects.length === 0 || subjects.includes(c.subject))
  const countBy = (source: QuestionSource) => bank.questions.filter((q) => q.source === source).length
  const selectClass =
    'h-8 cursor-pointer rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-800 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100'

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">题库</h1>
        <p className="mt-1 text-sm text-zinc-500 tabular-nums dark:text-zinc-400">
          共 {bank.questions.length} 题 · 原创 {countBy('original')} · 真题 {countBy('exam')} · 我的 {countBy('user')}
        </p>
      </header>

      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center gap-2">
          {SUBJECTS.map((subject) => (
            <FilterChip
              key={subject.code}
              active={subjects.includes(subject.code)}
              onClick={() => update({ subject: subjects.includes(subject.code) ? subjects.filter((s) => s !== subject.code).join(',') || null : [...subjects, subject.code].join(',') })}
            >
              {subject.name}
            </FilterChip>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
          <label className="relative block">
            <span className="sr-only">搜索题干</span>
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
            <input
              type="search"
              value={keyword}
              onChange={(e) => update({ q: e.target.value.trim() || null })}
              placeholder="搜索题干、编号或标签"
              className="h-8 w-full rounded-lg border border-zinc-300 bg-white pr-2 pl-8 text-sm text-zinc-800 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </label>
          <select aria-label="章" value={chapterId} onChange={(e) => update({ chapter: e.target.value || null })} className={selectClass}>
            <option value="">全部章</option>
            {chapters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select aria-label="题型" value={type} onChange={(e) => update({ type: e.target.value || null })} className={selectClass}>
            <option value="">全部题型</option>
            <option value="single_choice">单选题</option>
            <option value="comprehensive">综合题</option>
          </select>
          <select aria-label="来源" value={source} onChange={(e) => update({ source: e.target.value || null })} className={selectClass}>
            <option value="">全部来源</option>
            <option value="original">原创</option>
            <option value="exam">真题</option>
            <option value="user">我的</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-zinc-500 dark:text-zinc-400">做题情况</span>
          {STATUS_OPTIONS.map((option) => (
            <FilterChip key={option.value} active={status === option.value} onClick={() => update({ status: option.value === 'all' ? null : option.value })}>
              {option.label}
            </FilterChip>
          ))}
          <span className="ml-auto text-xs tabular-nums text-zinc-500 dark:text-zinc-400" aria-live="polite">{list.length} 题</span>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <EmptyState
            icon={BookX}
            title={bank.questions.length === 0 ? '题库里还没有题目' : '没有符合筛选条件的题目'}
            description={
              source === 'exam' && countBy('exam') === 0
                ? '真题需要你自己在"内容管理"里粘贴导入，网站不会内置任何真题。'
                : '换一换筛选条件，或者清除关键词再试。'
            }
            action={
              <Button variant="secondary" size="sm" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                清除筛选
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="space-y-2">
          {list.map((q) => {
            const chapter = content.chapterById.get(q.chapterId)
            return (
              <li key={q.id} data-subject={q.subject} className="group relative rounded-xl border border-zinc-200 bg-white transition-colors hover:border-subject/60 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-subject/60">
                <Link
                  to={`/questions/${q.id}`}
                  aria-label={`查看题目：${stemExcerpt(q.stem, 40)}`}
                  className="block px-4 py-3 pr-12 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-subject"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <QuestionMeta question={q} />
                    <span className="text-xs text-zinc-400 dark:text-zinc-500">
                      {q.id} · {chapter?.name ?? q.chapterId}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[15px] leading-relaxed text-zinc-900 dark:text-zinc-100">{stemExcerpt(q.stem, 120)}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                    <StatsText stats={stats.get(q.id)} />
                    <span>{q.knowledgePointIds.map((id) => content.kpById.get(id)?.name ?? id).join('、')}</span>
                  </div>
                </Link>
                <div className="absolute top-2.5 right-2">
                  <FavoriteButton active={favorites.has(q.id)} onClick={() => void toggleFavorite(q.id)} />
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <p className="text-xs text-zinc-400 dark:text-zinc-500">
        题目标签说明：{sourceLabel('original', null)}题由本站编写；{sourceLabel('exam', null)}只能由你在"内容管理"中导入；{TYPE_LABELS.comprehensive}作答后按"会 / 部分会 / 不会"自评。
      </p>
    </div>
  )
}
