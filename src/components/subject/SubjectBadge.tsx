import type { ReactNode } from 'react'
import type { SubjectCode } from '../../data/types'
import { subjectName } from '../../data/subjects'
import { cn } from '../../lib/cn'

/** 科目标签：用对应科目的主题色显示（数据结构蓝 / 组成原理紫 / 操作系统橙 / 网络绿） */
export function SubjectBadge({ code, className }: { code: SubjectCode; className?: string }) {
  return (
    <span
      data-subject={code}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md bg-subject-soft px-2 py-0.5 text-xs font-medium text-subject-strong whitespace-nowrap',
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-subject" aria-hidden="true" />
      {subjectName(code)}
    </span>
  )
}

/** 在任意内容外面包一层，让内部的 subject-* 颜色跟随科目 */
export function SubjectScope({ code, className, children }: { code: SubjectCode; className?: string; children: ReactNode }) {
  return (
    <div data-subject={code} className={className}>
      {children}
    </div>
  )
}
