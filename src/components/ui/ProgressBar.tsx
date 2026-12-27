import { cn } from '../../lib/cn'

export function ProgressBar({
  value,
  max,
  barClassName,
  className,
  label,
}: {
  value: number
  max: number
  barClassName?: string
  className?: string
  /** 无障碍说明，例如"数据结构学习进度" */
  label?: string
}) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-label={label}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800', className)}
    >
      <div
        className={cn('h-full rounded-full bg-subject transition-[width] duration-300 ease-out', barClassName)}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
