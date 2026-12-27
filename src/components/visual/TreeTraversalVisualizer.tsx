import { useMemo, useState } from 'react'
import { Binary } from 'lucide-react'
import {
  buildTreeFrames,
  layoutTree,
  SAMPLE_TREE,
  TREE_ORDERS,
  type TreeOrder,
} from '../../lib/traversalViz'
import { usePlayback } from '../../hooks/usePlayback'
import { Badge } from '../ui/Badge'
import { Card, CardBody } from '../ui/Card'
import { cn } from '../../lib/cn'
import { PlaybackControls } from './PlaybackControls'

/** 二叉树遍历可视化：SVG 画出树形，按选定的遍历顺序逐帧高亮访问过程 */
export function TreeTraversalVisualizer() {
  const [order, setOrder] = useState<TreeOrder>('pre')
  const frames = useMemo(() => buildTreeFrames(SAMPLE_TREE, order), [order])
  const layout = useMemo(() => layoutTree(SAMPLE_TREE), [])
  const { cursor, playing, setPlaying, speed, setSpeed, reset, step } = usePlayback(frames.length)
  const frame = frames[Math.min(cursor, frames.length - 1)]

  const visitedSet = new Set(frame?.visited)
  const frontierSet = new Set(frame?.frontier)
  const orderMeta = TREE_ORDERS.find((o) => o.key === order)!

  // 结点坐标：x 用中序列号，y 用深度
  const cols = Math.max(...[...layout.values()].map((p) => p.x)) + 1
  const rows = Math.max(...[...layout.values()].map((p) => p.y)) + 1
  const cellW = 100 / cols
  const cellH = 100 / rows
  const cx = (id: string) => (layout.get(id)!.x + 0.5) * cellW
  const cy = (id: string) => (layout.get(id)!.y + 0.5) * cellH

  // 边集合
  const edges: [string, string][] = []
  ;(function collect(node: typeof SAMPLE_TREE) {
    if (node.left) {
      edges.push([node.id, node.left.id])
      collect(node.left)
    }
    if (node.right) {
      edges.push([node.id, node.right.id])
      collect(node.right)
    }
  })(SAMPLE_TREE)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="遍历顺序">
        {TREE_ORDERS.map((o) => (
          <button
            key={o.key}
            type="button"
            aria-pressed={order === o.key}
            onClick={() => {
              setOrder(o.key)
              reset()
            }}
            className={cn(
              'h-9 cursor-pointer rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-subject',
              order === o.key
                ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800',
            )}
          >
            {o.label}
          </button>
        ))}
        <Badge tone="zinc" className="self-center">
          {orderMeta.hint}
        </Badge>
      </div>

      <Card>
        <CardBody className="p-4 sm:p-6">
          <div className="mx-auto aspect-[1.6/1] w-full max-w-2xl">
            <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={`二叉树${orderMeta.label}遍历第 ${cursor + 1} 帧`}>
              {edges.map(([a, b]) => (
                <line key={`${a}-${b}`} x1={cx(a)} y1={cy(a)} x2={cx(b)} y2={cy(b)} className="stroke-zinc-300 dark:stroke-zinc-700" strokeWidth={0.6} />
              ))}
              {[...layout.keys()].map((id) => {
                const node = findNode(SAMPLE_TREE, id)!
                const visited = visitedSet.has(id)
                const current = frame?.current === id
                const inFrontier = frontierSet.has(id) && !visited
                return (
                  <g key={id}>
                    <circle
                      cx={cx(id)}
                      cy={cy(id)}
                      r={5.5}
                      className={cn(
                        'transition-all duration-200',
                        current ? 'fill-amber-500 stroke-amber-600' : visited ? 'fill-emerald-500 stroke-emerald-600' : inFrontier ? 'fill-blue-400 stroke-blue-500' : 'fill-white stroke-zinc-400 dark:fill-zinc-800 dark:stroke-zinc-500',
                      )}
                      strokeWidth={0.8}
                    />
                    <text x={cx(id)} y={cy(id)} textAnchor="middle" dominantBaseline="central" className={cn('text-[4px] font-bold', visited || inFrontier ? 'fill-white' : 'fill-zinc-700 dark:fill-zinc-200')}>
                      {id}
                    </text>
                    <text x={cx(id)} y={cy(id) + 8} textAnchor="middle" className="text-[3px] fill-zinc-400 dark:fill-zinc-500">
                      {node.value}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          <p className="mt-2 min-h-6 text-center text-sm text-zinc-700 dark:text-zinc-300" aria-live="polite">
            {frame?.note}
          </p>

          <div className="mt-2 flex flex-wrap justify-center gap-1 font-mono text-sm">
            <span className="text-zinc-500 dark:text-zinc-400">访问序列：</span>
            {frame?.visited.map((id, i) => (
              <span key={id} className={cn('rounded px-1.5 tabular-nums', i === frame.visited.length - 1 ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300')}>
                {id}
              </span>
            ))}
            {(!frame || frame.visited.length === 0) && <span className="text-zinc-400">（尚未访问）</span>}
          </div>

          <div className="mt-4">
            <PlaybackControls cursor={cursor} frameCount={frames.length} playing={playing} speed={speed} onTogglePlay={() => setPlaying((p) => !p)} onStep={step} onReset={reset} onSpeed={setSpeed} />
          </div>
          <p className="mt-2 text-center text-xs tabular-nums text-zinc-500 dark:text-zinc-400">第 {Math.min(cursor + 1, frames.length)} / {frames.length} 帧</p>
        </CardBody>
      </Card>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="flex items-center gap-1.5"><Binary className="size-3.5" aria-hidden="true" />白=未访问</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-blue-400" aria-hidden="true" />在栈 / 队列中</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-amber-500" aria-hidden="true" />当前</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-emerald-500" aria-hidden="true" />已访问</span>
      </div>
    </div>
  )
}

function findNode(node: typeof SAMPLE_TREE, id: string): { id: string; value: number } | null {
  if (node.id === id) return node
  if (node.left) {
    const hit = findNode(node.left, id)
    if (hit) return hit
  }
  if (node.right) return findNode(node.right, id)
  return null
}
