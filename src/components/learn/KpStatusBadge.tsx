import type { KpMasteryStatus } from '../../db/kpStatus'
import { KP_STATUS_LABELS } from '../../db/kpStatus'
import { cn } from '../../lib/cn'

const DOT: Record<KpMasteryStatus, string> = {
  not_started: 'bg-zinc-300 dark:bg-zinc-600',
  learning: 'bg-blue-500',
  mastered: 'bg-emerald-500',
  review: 'bg-orange-500',
}

/** 知识点掌握状态圆点（用在知识树上） */
export function KpStatusDot({ status, className }: { status: KpMasteryStatus | undefined; className?: string }) {
  return (
    <span
      role="img"
      aria-label={KP_STATUS_LABELS[status ?? 'not_started']}
      title={KP_STATUS_LABELS[status ?? 'not_started']}
      className={cn('inline-block size-2 shrink-0 rounded-full', DOT[status ?? 'not_started'], className)}
    />
  )
}

const BADGE_TONE: Record<KpMasteryStatus, string> = {
  not_started: 'bg-zinc-100 text-zinc-600 ring-zinc-200 dark:bg-zinc-800/60 dark:text-zinc-400 dark:ring-zinc-700',
  learning: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-900',
  mastered: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900',
  review: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-900',
}

/** 知识点掌握状态标签 */
export function KpStatusBadge({ status, className }: { status: KpMasteryStatus | undefined; className?: string }) {
  const key = status ?? 'not_started'
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        BADGE_TONE[key],
        className,
      )}
    >
      {KP_STATUS_LABELS[key]}
    </span>
  )
}
