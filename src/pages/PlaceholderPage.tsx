import { Link } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import type { NavItem } from '../app/nav'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { Badge } from '../components/ui/Badge'
import { buttonVariants } from '../components/ui/Button'
import { Card } from '../components/ui/Card'

/** 尚未上线的模块的占位页：说明这个模块会做什么、在哪个里程碑交付 */
export default function PlaceholderPage({ item }: { item: NavItem }) {
  useDocumentTitle(item.label)
  const Icon = item.icon

  return (
    <div className="mx-auto max-w-2xl pt-4">
      <Link to="/" className={buttonVariants('ghost', 'sm', '-ml-3 text-zinc-500')}>
        <ChevronLeft className="size-4" aria-hidden="true" />
        返回首页
      </Link>
      <Card className="mt-4">
        <div className="px-6 py-12 text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
            <Icon className="size-7" aria-hidden="true" />
          </div>
          <h1 className="flex items-center justify-center gap-2 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            {item.label}
            {item.milestone && <Badge tone="blue">计划在 {item.milestone} 交付</Badge>}
          </h1>
          <p className="mx-auto mt-3 max-w-md leading-relaxed text-zinc-600 dark:text-zinc-400">{item.description}</p>
          <p className="mt-6 text-xs text-zinc-400 dark:text-zinc-500">
            每个里程碑完成后都会更新这个网站，你不需要做任何操作。
          </p>
        </div>
      </Card>
    </div>
  )
}
