import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Flag, Send } from 'lucide-react'
import type { ExamAnswer } from '../../db/schema'
import type { Paper, Question } from '../../data/types'
import { formatDuration } from '../../lib/time'
import { isAnswered, paperNumbering, remainingMs, sectionTitle, type ExamDraft } from '../../lib/exam'
import { cn } from '../../lib/cn'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { Button } from '../ui/Button'
import { ProgressBar } from '../ui/ProgressBar'
import { OptionsBlock, QuestionStem } from '../question/QuestionView'

/**
 * 模考的答题界面：左边是当前题目，右边是倒计时和答题卡。
 * 不显示对错，交卷后才判分。作答和计时通过回调交给页面保存草稿。
 */

/** 答题卡上的一个格子 */
interface SheetCell {
  number: number
  questionId: string
  answered: boolean
  flagged: boolean
  current: boolean
}

export function AnswerSheet({ cells, onJump }: { cells: SheetCell[]; onJump: (number: number) => void }) {
  return (
    <div role="group" aria-label="答题卡" className="grid grid-cols-8 gap-1.5">
      {cells.map((cell) => (
        <button
          key={cell.questionId}
          type="button"
          aria-label={`第 ${cell.number} 题${cell.answered ? '，已作答' : '，未作答'}${cell.flagged ? '，已标记' : ''}`}
          aria-current={cell.current ? 'true' : undefined}
          onClick={() => onJump(cell.number)}
          className={cn(
            'relative grid h-9 cursor-pointer place-items-center rounded-lg border text-sm tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-subject',
            cell.answered
              ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
              : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800',
            cell.current && 'ring-2 ring-subject ring-offset-1 ring-offset-white dark:ring-offset-zinc-900',
          )}
        >
          {cell.number}
          {cell.flagged && <span className="absolute -top-1 -right-1 size-2 rounded-full bg-amber-500" aria-hidden="true" />}
        </button>
      ))}
    </div>
  )
}

/** 试卷按题号展开后的每一行 */
export interface ExamRow {
  number: number
  sectionIndex: number
  question: Question | undefined
}

/** 把试卷展开成题号列表；题库里找不到的题目也会占一个题号 */
export function examRows(paper: Paper, byId: ReadonlyMap<string, Question>): ExamRow[] {
  const numbering = paperNumbering(paper)
  return paper.sections.flatMap((section, sectionIndex) =>
    section.questionIds.map((questionId) => ({ number: numbering.get(questionId) ?? 0, sectionIndex, question: byId.get(questionId) })),
  )
}

/** 每个部分的标题，如"一、单项选择题（第 1–20 题，每题 2 分）" */
export function sectionTitles(paper: Paper, byId: ReadonlyMap<string, Question>): string[] {
  const numbering = paperNumbering(paper)
  return paper.sections.map((section, index) => {
    const found = section.questionIds.flatMap((id) => byId.get(id) ?? [])
    return sectionTitle(index, section, found, numbering.get(section.questionIds[0]) ?? 1)
  })
}

export function ExamRunner({
  draft,
  rows,
  titles,
  onAnswer,
  onToggleFlag,
  onTick,
  onSubmit,
  submitting,
}: {
  draft: ExamDraft
  rows: ExamRow[]
  titles: string[]
  onAnswer: (questionId: string, answer: ExamAnswer) => void
  onToggleFlag: (questionId: string) => void
  /** 当前题目停留计时（每秒一次） */
  onTick: (questionId: string) => void
  onSubmit: (auto: boolean) => void
  submitting: boolean
}) {
  const [index, setIndex] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [confirming, setConfirming] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  // 时间到时只自动交卷一次
  const autoSubmitted = useRef(false)

  const row = rows[index]
  const question = row?.question
  const total = rows.length
  const remaining = remainingMs(draft, now)
  const answeredCount = rows.filter((r) => isAnswered(draft.answers[r.question?.id ?? ''])).length
  const flagged = question ? draft.flags.includes(question.id) : false
  const low = remaining < 5 * 60_000

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = rows[indexRef.current]?.question
      if (current) onTickRef.current(current.id)
      setNow(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  // 最新回调放在 ref 里，定时器只需要注册一次
  const indexRef = useRef(index)
  indexRef.current = index
  const onTickRef = useRef(onTick)
  onTickRef.current = onTick

  useEffect(() => {
    if (remaining <= 0 && !autoSubmitted.current && !submitting) {
      autoSubmitted.current = true
      onSubmit(true)
    }
  }, [remaining, submitting, onSubmit])

  // 键盘：A–D / 1–4 选择选项，← → 切换题目，F 标记，Enter 下一题
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (!question || question.type !== 'single_choice') {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          setIndex((i) => Math.max(0, Math.min(total - 1, i + (event.key === 'ArrowRight' ? 1 : -1))))
        }
        return
      }
      const key = event.key.toUpperCase()
      const option =
        key.length === 1 && key >= 'A' && key <= 'Z'
          ? question.options.find((o) => o.key === key)
          : /^[1-9]$/.test(event.key)
            ? question.options[Number(event.key) - 1]
            : undefined
      if (option) {
        event.preventDefault()
        onAnswer(question.id, { chosen: option.key, text: null })
        return
      }
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault()
          setIndex((i) => Math.max(0, i - 1))
          break
        case 'ArrowRight':
        case 'Enter':
          event.preventDefault()
          if (index + 1 >= total) setConfirming(true)
          else setIndex(index + 1)
          break
        case 'f':
        case 'F':
          event.preventDefault()
          onToggleFlag(question.id)
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!row || !question) {
    // 题目被删除：仍占一个题号
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">第 {row?.number} 题的题目已被删除，无法作答。</p>
        <Button onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}>下一题</Button>
      </div>
    )
  }

  const single = question.type === 'single_choice' ? question : null
  const answer = draft.answers[question.id]
  const cells: SheetCell[] = rows.map((r, i) => ({
    number: r.number,
    questionId: r.question?.id ?? `missing-${i}`,
    answered: r.question ? isAnswered(draft.answers[r.question.id]) : false,
    flagged: r.question ? draft.flags.includes(r.question.id) : false,
    current: i === index,
  }))
  const jump = (number: number) => {
    const target = rows.findIndex((r) => r.number === number)
    if (target >= 0) setIndex(target)
    if (!isDesktop) setSheetOpen(false)
  }

  const sidebar = (
    <div className="space-y-4">
      <div className={cn('text-center', low && 'text-red-600 dark:text-red-400')}>
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">剩余时间</p>
        <p className="mt-0.5 text-3xl font-bold tabular-nums" aria-live="off">
          {formatDuration(Math.ceil(remaining / 1000))}
        </p>
      </div>
      <div>
        <p className="flex justify-between text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
          <span>已答 {answeredCount} / {total}</span>
          <span>标记 {draft.flags.length}</span>
        </p>
        <ProgressBar className="mt-1.5" value={answeredCount} max={total} label="作答进度" />
      </div>
      <AnswerSheet cells={cells} onJump={jump} />
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
        <li className="flex items-center gap-1">
          <span className="size-3 rounded-sm border border-zinc-300 bg-white dark:border-zinc-600 dark:bg-zinc-900" aria-hidden="true" />
          未作答
        </li>
        <li className="flex items-center gap-1">
          <span className="size-3 rounded-sm bg-zinc-900 dark:bg-zinc-100" aria-hidden="true" />
          已作答
        </li>
        <li className="flex items-center gap-1">
          <span className="size-3 rounded-full bg-amber-500" aria-hidden="true" />
          标记
        </li>
      </ul>
      <Button variant="danger" className="w-full" disabled={submitting} onClick={() => setConfirming(true)}>
        <Send className="size-4" aria-hidden="true" />
        {submitting ? '正在交卷…' : '交卷'}
      </Button>
    </div>
  )

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="space-y-4">
        <div className="rounded-xl border border-zinc-200 bg-white px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
              第 {row.number} 题 <span className="font-normal text-zinc-500 dark:text-zinc-400">/ 共 {total} 题 · {question.score} 分</span>
            </p>
            <div className="flex items-center gap-2">
              {/* 手机端：倒计时和答题卡开关放在题目上方 */}
              <span className={cn('tabular-nums lg:hidden', low ? 'font-semibold text-red-600 dark:text-red-400' : 'text-zinc-700 dark:text-zinc-300')}>
                {formatDuration(Math.ceil(remaining / 1000))}
              </span>
              <button
                type="button"
                aria-pressed={flagged}
                onClick={() => onToggleFlag(question.id)}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-subject',
                  flagged
                    ? 'border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-300'
                    : 'border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800',
                )}
              >
                <Flag className="size-4" aria-hidden="true" />
                {flagged ? '已标记' : '标记'}
              </button>
            </div>
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{titles[row.sectionIndex]}</p>
        </div>

        <div
          key={question.id}
          data-subject={question.subject}
          className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <QuestionStem question={question} />
          <div className="mt-5">
            {single ? (
              <OptionsBlock question={single} chosen={answer?.chosen ?? null} revealed={false} onSelect={(key) => onAnswer(question.id, { chosen: key, text: null })} />
            ) : (
              <div>
                <p className="mb-2 text-sm text-zinc-600 dark:text-zinc-400">
                  共 {question.score} 分。在下面写下你的作答（支持 Markdown 和 LaTeX 公式），交卷后对照参考答案自评。
                </p>
                <textarea
                  aria-label="我的作答"
                  rows={14}
                  value={answer?.text ?? ''}
                  onChange={(e) => onAnswer(question.id, { chosen: null, text: e.target.value })}
                  placeholder="在此作答…"
                  className="w-full resize-y rounded-xl border border-zinc-300 bg-white p-3 font-mono text-sm leading-relaxed text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              <ChevronLeft className="size-4" aria-hidden="true" />
              上一题
            </Button>
            {index + 1 < total ? (
              <Button onClick={() => setIndex(index + 1)}>
                下一题
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button variant="danger" onClick={() => setConfirming(true)}>
                <Send className="size-4" aria-hidden="true" />
                交卷
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* 手机端：可折叠的答题卡；桌面端固定在右侧 */}
      <aside className="lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 lg:p-5">
          <button
            type="button"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between text-sm font-medium text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject lg:hidden dark:text-zinc-100"
          >
            答题卡
            <span className="text-xs font-normal tabular-nums text-zinc-500 dark:text-zinc-400">
              已答 {answeredCount} / {total}
            </span>
          </button>
          <div className={cn(sheetOpen ? 'mt-4 space-y-4' : 'hidden', 'lg:mt-0 lg:block lg:space-y-4')}>{sidebar}</div>
        </div>
      </aside>

      {confirming && (
        <div role="dialog" aria-modal="true" aria-labelledby="submit-title" className="fixed inset-0 z-50 grid place-items-center bg-zinc-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
            <h2 id="submit-title" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              确认交卷？
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              已作答 {answeredCount} / {total} 题
              {answeredCount < total ? `，还有 ${total - answeredCount} 题未作答，未作答的题按 0 分计。` : '。'}
              交卷后单选题自动判分，综合题需要你对照参考答案自评。
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                继续答题
              </Button>
              <Button variant="danger" disabled={submitting} onClick={() => onSubmit(false)}>
                确认交卷
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
