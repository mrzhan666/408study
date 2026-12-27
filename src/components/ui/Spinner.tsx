import { LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/cn'

/** 加载指示 */
export function Spinner({ className, label = '加载中' }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex items-center gap-2 text-sm text-zinc-500', className)}>
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      {label}
    </span>
  )
}

/** 整页加载（路由级懒加载时显示） */
export function PageLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner label="加载中…" />
    </div>
  )
}
