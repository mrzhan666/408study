import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Check, Layers, RotateCcw, X } from 'lucide-react'
import { flashcards } from '../../data/memorize'
import { SUBJECTS, subjectName } from '../../data/subjects'
import type { SubjectCode } from '../../data/types'
import { buildFlashcardQueue, flashcardStudyOrder, rateFlashcard, useFlashcardStates } from '../../db/flashcards'
import { REVIEW_STAGE_COUNT, reviewRoundLabel } from '../../lib/review'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { Button, buttonVariants } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Card, CardBody } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageLoading } from '../../components/ui/Spinner'
import { Markdown } from '../../components/md/Markdown'
import { KpChips } from '../../components/question/QuestionView'
import { FilterChip } from '../../components/practice/FilterChip'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { cn } from '../../lib/cn'

/** 背诵卡片：翻转看答案，自评"记住了 / 没记住"，按间隔安排下次复习 */
export default function FlashcardsPage() {
  useDocumentTitle('背诵卡片')
  useStudyTimer(true)
  const states = useFlashcardStates()
  const [subject, setSubject] = useState<SubjectCode | ''>('')
  const [queue, setQueue] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [finished, setFinished] = useState(false)
  const [result, setResult] = useState({ total: 0, remembered: 0 })
  const [nonce, setNonce] = useState(0)

  const filtered = useMemo(() => (subject ? flashcards.filter((c) => c.subject === subject) : [...flashcards]), [subject])
  const summary = useMemo(() => (states ? buildFlashcardQueue(states) : null), [states])
  const statesLoaded = states !== undefined
  // 队列只在"进入 / 换科目 / 再来一轮"时按当时的复习状态确定，答题过程中保持稳定
  const statesRef = useRef(states)
  statesRef.current = states

  useEffect(() => {
    const current = statesRef.current
    if (!current) return
    const scoped = buildFlashcardQueue(current)
    const ids = new Set(filtered.map((c) => c.id))
    setQueue(flashcardStudyOrder({ due: scoped.due.filter((id) => ids.has(id)), fresh: scoped.fresh.filter((id) => ids.has(id)), upcoming: [], done: [] }))
    setIndex(0)
    setFlipped(false)
    setFinished(false)
    setResult({ total: 0, remembered: 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, nonce, statesLoaded])

  const restart = () => setNonce((n) => n + 1)

  const card = flashcards.find((c) => c.id === queue[index])
  const total = queue.length

  const answer = async (remembered: boolean) => {
    if (!card) return
    await rateFlashcard(card.id, remembered)
    setResult((r) => ({ total: r.total + 1, remembered: r.remembered + (remembered ? 1 : 0) }))
    if (index + 1 >= total) setFinished(true)
    else {
      setIndex(index + 1)
      setFlipped(false)
    }
  }

  // 键盘：空格/回车翻面，翻面后 1=记住了 0=没记住
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(event.target.tagName)) return
      if (!card || finished) return
      if ((event.key === ' ' || event.key === 'Enter') && !flipped) {
        event.preventDefault()
        setFlipped(true)
      } else if (flipped && (event.key === '1' || event.key === '0')) {
        event.preventDefault()
        void answer(event.key === '1')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!states || !summary) return <PageLoading />

  const progress = (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {[
        { label: '新卡', value: summary.fresh.length, tone: 'blue' as const },
        { label: '今天该复习', value: summary.due.length, tone: 'orange' as const },
        { label: '未到期', value: summary.upcoming.length, tone: 'zinc' as const },
        { label: '已背完', value: summary.done.length, tone: 'green' as const },
      ].map((s) => (
        <div key={s.label} className="rounded-lg bg-zinc-100 px-3 py-2 text-center dark:bg-zinc-800/60">
          <p className="text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{s.value}</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{s.label}</p>
        </div>
      ))}
    </div>
  )

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">背诵卡片</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            共 {flashcards.length} 张卡。先回忆再翻面对照，记住的间隔会越来越长，没记住的明天再来。
          </p>
        </div>
        <Link to="/cheatsheet" className={buttonVariants('secondary')}>
          <Layers className="size-4" aria-hidden="true" />
          去速查表
        </Link>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="科目">
        <FilterChip active={subject === ''} onClick={() => setSubject('')}>
          全部
        </FilterChip>
        {SUBJECTS.map((s) => (
          <FilterChip key={s.code} active={subject === s.code} onClick={() => setSubject(s.code)}>
            {s.name}
          </FilterChip>
        ))}
      </div>

      {progress}

      {finished ? (
        <Card>
          <CardBody className="px-6 py-10 text-center">
            <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">本轮完成</p>
            <p className="mt-2 text-5xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
              {result.total === 0 ? '—' : `${Math.round((result.remembered / result.total) * 100)}%`}
            </p>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              复习 {result.total} 张，记住 {result.remembered} 张
            </p>
            <Button className="mt-6" onClick={restart}>
              <RotateCcw className="size-4" aria-hidden="true" />
              再来一轮
            </Button>
          </CardBody>
        </Card>
      ) : total === 0 ? (
        <Card>
          <EmptyState icon={Check} title="今天没有要背的卡片" description={filtered.length === 0 ? '这个科目还没有卡片。' : '新卡和到期的都背完了，明天再来，或去速查表看看。'} />
        </Card>
      ) : (
        card && (
          <div className="mx-auto max-w-2xl space-y-4">
            <div className="flex items-center justify-between text-sm tabular-nums text-zinc-500 dark:text-zinc-400">
              <span>
                第 {index + 1} / {total} 张
              </span>
              <span data-subject={card.subject} className="flex items-center gap-2">
                <Badge tone="subject">{subjectName(card.subject)}</Badge>
                {states.get(card.id) && states.get(card.id)!.stage < REVIEW_STAGE_COUNT && <Badge tone="blue">{reviewRoundLabel(states.get(card.id)!.stage)}</Badge>}
              </span>
            </div>
            <ProgressBar value={index} max={total} label="本轮进度" />

            <button
              type="button"
              onClick={() => setFlipped(true)}
              aria-label={flipped ? '答案' : '题目，点击翻面'}
              className={cn(
                'block w-full cursor-pointer rounded-2xl border-2 p-6 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-subject sm:p-8',
                flipped ? 'border-subject/40 bg-subject-soft/30 dark:bg-zinc-900' : 'border-zinc-200 bg-white hover:border-subject/50 dark:border-zinc-700 dark:bg-zinc-900',
              )}
              data-subject={card.subject}
            >
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{flipped ? '答案' : '问题 · 点击或按空格翻面'}</p>
              <Markdown className="mt-3 text-lg font-medium leading-relaxed text-zinc-900 dark:text-zinc-50">{flipped ? card.back : card.front}</Markdown>
              {flipped && card.knowledgePointIds.length > 0 && <KpChips ids={card.knowledgePointIds} className="mt-4" />}
            </button>

            {flipped ? (
              <div className="flex justify-center gap-3">
                <Button variant="danger" onClick={() => void answer(false)}>
                  <X className="size-4" aria-hidden="true" />
                  没记住
                </Button>
                <Button variant="accent" onClick={() => void answer(true)}>
                  <Check className="size-4" aria-hidden="true" />
                  记住了
                </Button>
              </div>
            ) : (
              <p className="text-center text-xs text-zinc-400 dark:text-zinc-500">先在脑子里过一遍答案，再翻面对照</p>
            )}
          </div>
        )
      )}

      <p className="text-center text-xs text-zinc-400 dark:text-zinc-500">键盘：空格 / 回车翻面，翻面后 1 记住了、0 没记住</p>
    </div>
  )
}
