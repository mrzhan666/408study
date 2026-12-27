import { lazy, Suspense } from 'react'
import { cn } from '../../lib/cn'
import { Spinner } from '../ui/Spinner'

// Markdown 渲染器连同 KaTeX 体积较大，用到时再加载
const MarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((m) => ({ default: m.MarkdownRenderer })),
)

/** 与讲解页一致的排版 */
const PROSE = 'prose prose-zinc max-w-none prose-p:leading-[1.85] prose-headings:font-semibold dark:prose-invert'

/** 渲染一段 Markdown（题干、选项、解析等） */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn(PROSE, className)}>
      <Suspense fallback={<Spinner label="正在准备渲染器…" />}>
        <MarkdownRenderer>{children}</MarkdownRenderer>
      </Suspense>
    </div>
  )
}
