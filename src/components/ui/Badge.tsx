import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

/** 语义化的标签色调 */
export type BadgeTone = 'zinc' | 'subject' | 'high' | 'medium' | 'low' | 'blue' | 'green' | 'orange' | 'red'

const TONES: Record<BadgeTone, string> = {
  zinc: 'bg-zinc-100 text-zinc-700 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700',
  // subject 跟随所在容器的 data-subject（科目主题色）
  subject: 'bg-subject-soft text-subject-strong ring-subject/30',
  high: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900',
  medium: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900',
  low: 'bg-zinc-100 text-zinc-600 ring-zinc-200 dark:bg-zinc-800/60 dark:text-zinc-400 dark:ring-zinc-700',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-900',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-900',
  red: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900',
}

export function Badge({ tone = 'zinc', className, children }: { tone?: BadgeTone; className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

/** 重要程度：高频 / 常考 / 一般 */
export function ImportanceBadge({ importance, className }: { importance: 'high' | 'medium' | 'low'; className?: string }) {
  const label = { high: '高频', medium: '常考', low: '一般' }[importance]
  return (
    <Badge tone={importance} className={className}>
      {label}
    </Badge>
  )
}
