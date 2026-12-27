import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpDown, Binary, Network } from 'lucide-react'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { buttonVariants } from '../ui/Button'
import { cn } from '../../lib/cn'
import { SortVisualizer } from './SortVisualizer'
import { TreeTraversalVisualizer } from './TreeTraversalVisualizer'
import { GraphTraversalVisualizer } from './GraphTraversalVisualizer'

type Tab = 'sort' | 'tree' | 'graph'

const TABS: { key: Tab; label: string; icon: typeof ArrowUpDown }[] = [
  { key: 'sort', label: '排序', icon: ArrowUpDown },
  { key: 'tree', label: '二叉树遍历', icon: Binary },
  { key: 'graph', label: '图的遍历', icon: Network },
]

/** 可视化：数据结构算法的交互动画演示 */
export function VisualLab() {
  useDocumentTitle('可视化')
  useStudyTimer(true)
  const [tab, setTab] = useState<Tab>('sort')

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">可视化</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">把排序、二叉树遍历、图的搜索一步步演示出来，边看边理解算法的执行过程。</p>
        </div>
        <Link to="/learn" className={buttonVariants('secondary')}>
          回到知识体系 →
        </Link>
      </header>

      <nav aria-label="可视化工具" className="flex flex-wrap gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
        {TABS.map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.key}
              type="button"
              aria-current={tab === t.key ? 'page' : undefined}
              onClick={() => setTab(t.key)}
              className={cn(
                'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-subject',
                tab === t.key ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-950 dark:text-white' : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {t.label}
            </button>
          )
        })}
      </nav>

      {tab === 'sort' && <SortVisualizer />}
      {tab === 'tree' && <TreeTraversalVisualizer />}
      {tab === 'graph' && <GraphTraversalVisualizer />}
    </div>
  )
}
