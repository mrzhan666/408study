import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { KnowledgePoint, Question, QuestionSource, SingleChoiceQuestion, ComprehensiveQuestion } from '../../data/types'
import { content } from '../../data/content'
import type { SelfRating } from '../../db/schema'
import { cn } from '../../lib/cn'
import {
  DIFFICULTY_LABELS,
  SELF_RATING_LABELS,
  SELF_RATING_ORDER,
  sourceLabel,
  TYPE_LABELS,
} from '../../lib/practice'
import { Badge } from '../ui/Badge'
import { SegmentedControl } from '../ui/SegmentedControl'
import { Markdown } from '../md/Markdown'

/**
 * 题目的各个展示部件：元信息标签、题干、选项、小问、答案与解析。
 * 刷题、题库、内容管理都从这里拼装，保证同一个题在各处长得一样。
 */

export function SourceBadge({ source, year }: { source: QuestionSource; year?: number | null }) {
  const tone = source === 'exam' ? 'orange' : source === 'user' ? 'green' : 'zinc'
  return (
    <Badge tone={tone} className="font-normal">
      {sourceLabel(source, year ?? null)}
    </Badge>
  )
}

/** 题型、来源、难度、分值、"待校验" */
export function QuestionMeta({ question, className }: { question: Question; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400', className)}>
      <Badge tone={question.type === 'single_choice' ? 'blue' : 'orange'}>{TYPE_LABELS[question.type]}</Badge>
      <SourceBadge source={question.source} year={question.year} />
      <span>难度 {DIFFICULTY_LABELS[question.difficulty]}</span>
      <span className="tabular-nums">{question.score} 分</span>
      {!question.verified && <Badge tone="medium">待校验</Badge>}
    </div>
  )
}

/** 关联的知识点，点击跳到讲解。newTab 为 true 时在新标签页打开（刷题中途不想丢掉当前进度时用） */
export function KpChips({ ids, className, newTab = false }: { ids: readonly string[]; className?: string; newTab?: boolean }) {
  const kps = ids.map((id) => content.kpById.get(id)).filter((kp): kp is KnowledgePoint => !!kp)
  if (kps.length === 0) return null
  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {kps.map((kp) => (
        <Link
          key={kp.id}
          to={`/learn/${kp.id}`}
          data-subject={kp.subject}
          {...(newTab ? { target: '_blank', rel: 'noopener' } : {})}
          className="rounded-md bg-subject-soft px-2 py-0.5 text-xs text-subject-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-subject"
        >
          {kp.name}
        </Link>
      ))}
    </div>
  )
}

/** 题干：上方是元信息（右侧可放收藏等操作），下面是正文 */
export function QuestionStem({ question, actions, className }: { question: Question; actions?: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <QuestionMeta question={question} />
        {actions && <div className="flex items-center gap-1">{actions}</div>}
      </div>
      <Markdown className="mt-3">{question.stem}</Markdown>
    </div>
  )
}

/** 题干的纯文本摘要（列表里显示用） */
export function stemExcerpt(stem: string, max = 80): string {
  const plain = stem
    .replace(/```[\s\S]*?```/g, '（代码略）')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$([^$]*)\$/g, '$1')
    .replace(/[`*#>|_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return plain.length > max ? `${plain.slice(0, max)}…` : plain
}

/**
 * 单选题的选项。
 * 未提交：选中的高亮；提交后（revealed）：正确项标绿，错选的标红，其余变淡。
 */
export function OptionsBlock({
  question,
  chosen,
  revealed,
  disabled = false,
  onSelect,
  className,
}: {
  question: SingleChoiceQuestion
  chosen: string | null
  revealed: boolean
  disabled?: boolean
  onSelect?: (key: string) => void
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label="选项" className={cn('space-y-2', className)}>
      {question.options.map((option) => {
        const selected = chosen === option.key
        const isAnswer = option.key === question.answer
        const showCorrect = revealed && isAnswer
        const showWrong = revealed && selected && !isAnswer
        return (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onSelect?.(option.key)}
            className={cn(
              'flex w-full cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-subject disabled:cursor-default',
              !revealed &&
                'border-zinc-200 bg-white hover:border-subject/60 hover:bg-subject-soft/40 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800',
              !revealed && selected && 'border-subject bg-subject-soft/60 dark:bg-zinc-800',
              revealed && !showCorrect && !showWrong && 'border-zinc-200 bg-white opacity-60 dark:border-zinc-800 dark:bg-zinc-900',
              showCorrect && 'border-emerald-500 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40',
              showWrong && 'border-red-400 bg-red-50 dark:border-red-700 dark:bg-red-950/40',
            )}
          >
            <span
              className={cn(
                'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                !revealed && 'border-zinc-300 text-zinc-600 dark:border-zinc-600 dark:text-zinc-300',
                !revealed && selected && 'border-subject bg-subject text-zinc-950',
                showCorrect && 'border-emerald-600 bg-emerald-600 text-white',
                showWrong && 'border-red-500 bg-red-500 text-white',
                revealed && !showCorrect && !showWrong && 'border-zinc-300 text-zinc-400 dark:border-zinc-700',
              )}
            >
              {option.key}
            </span>
            <Markdown className="min-w-0 flex-1 prose-p:my-0">{option.text}</Markdown>
          </button>
        )
      })}
    </div>
  )
}

/** 综合题的小问；revealed 后显示参考答案、评分要点，并让用户给每一问自评 */
export function SubQuestionsBlock({
  question,
  revealed,
  ratings,
  onRate,
  className,
}: {
  question: ComprehensiveQuestion
  revealed: boolean
  ratings?: Readonly<Record<string, SelfRating | undefined>>
  onRate?: (label: string, rating: SelfRating) => void
  className?: string
}) {
  return (
    <ol className={cn('space-y-4', className)}>
      {question.subQuestions.map((sub) => (
        <li
          key={sub.label}
          className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-baseline gap-2">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{sub.label}</span>
            <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">{sub.score} 分</span>
          </div>
          <Markdown className="mt-2 prose-p:my-1">{sub.stem}</Markdown>

          {revealed && (
            <div className="mt-3 space-y-3 border-t border-dashed border-zinc-200 pt-3 dark:border-zinc-700">
              <div>
                <p className="mb-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">参考答案</p>
                <Markdown className="prose-p:my-1 prose-pre:my-2">{sub.answer}</Markdown>
                {sub.rubric.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-zinc-600 dark:text-zinc-400">
                    {sub.rubric.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
              {onRate && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-zinc-500 dark:text-zinc-400">你的掌握情况</span>
                  <SegmentedControl<SelfRating | ''>
                    ariaLabel={`第 ${sub.label} 问的掌握情况`}
                    options={SELF_RATING_ORDER.map((rating) => ({ value: rating, label: SELF_RATING_LABELS[rating] }))}
                    value={ratings?.[sub.label] ?? ''}
                    onChange={(rating) => {
                      if (rating) onRate(sub.label, rating)
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}

/** 提交后显示的区域：结论、正确答案、解析 */
export function AnswerReveal({
  question,
  tone = 'neutral',
  title,
  children,
  className,
}: {
  question: Question
  tone?: 'correct' | 'wrong' | 'neutral'
  title?: ReactNode
  children?: ReactNode
  className?: string
}) {
  const palette = {
    correct: 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30',
    wrong: 'border-red-300 bg-red-50/70 dark:border-red-900 dark:bg-red-950/30',
    neutral: 'border-blue-200 bg-blue-50/60 dark:border-blue-900 dark:bg-blue-950/30',
  }[tone]
  const titleColor = {
    correct: 'text-emerald-700 dark:text-emerald-400',
    wrong: 'text-red-700 dark:text-red-400',
    neutral: 'text-zinc-900 dark:text-zinc-100',
  }[tone]
  return (
    <div role="status" className={cn('rounded-xl border p-4', palette, className)}>
      {title && <p className={cn('font-semibold', titleColor)}>{title}</p>}
      {question.type === 'single_choice' && (
        <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">
          正确答案：<span className="font-bold text-zinc-900 dark:text-zinc-50">{question.answer}</span>
        </p>
      )}
      <p className="mt-3 text-xs font-semibold text-zinc-500 dark:text-zinc-400">解析</p>
      <Markdown className="mt-1 prose-p:my-1 prose-pre:my-2">{question.analysis}</Markdown>
      {children}
    </div>
  )
}
