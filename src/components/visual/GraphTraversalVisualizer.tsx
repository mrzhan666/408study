import { useMemo, useState } from 'react'
import { Network } from 'lucide-react'
import {
  buildGraphFrames,
  GRAPH_ORDERS,
  SAMPLE_GRAPH,
  SAMPLE_GRAPH_POS,
  type GraphOrder,
} from '../../lib/traversalViz'
import { usePlayback } from '../../hooks/usePlayback'
import { Badge } from '../ui/Badge'
import { Card, CardBody } from '../ui/Card'
import { cn } from '../../lib/cn'
import { PlaybackControls } from './PlaybackControls'

/** 图的遍历可视化：SVG 画出无向图，逐帧演示 BFS / DFS 的访问与队列 / 栈变化 */
export function GraphTraversalVisualizer() {
  const [order, setOrder] = useState<GraphOrder>('bfs')
  const frames = useMemo(() => buildGraphFrames(SAMPLE_GRAPH, order, 0), [order])
  const { cursor, playing, setPlaying, speed, setSpeed, reset, step } = usePlayback(frames.length)
  const frame = frames[Math.min(cursor, frames.length - 1)]

  const visitedSet = new Set(frame?.visited ?? [])
  const frontierSet = new Set(frame?.frontier ?? [])
  const orderMeta = GRAPH_ORDERS.find((o) => o.key === order)!
  const { vertices, adj } = SAMPLE_GRAPH

  // 边（去重，只画一次）
  const edges: [number, number][] = []
  for (let u = 0; u < adj.length; u++) for (const v of adj[u]) if (u < v) edges.push([u, v])

  const pos = (i: number) => SAMPLE_GRAPH_POS[vertices[i]]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="遍历方式">
        {GRAPH_ORDERS.map((o) => (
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
          <div className="mx-auto aspect-square w-full max-w-md">
            <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={`图${orderMeta.label}第 ${cursor + 1} 帧`}>
              {edges.map(([u, v]) => {
                const active = frame?.edge && ((frame.edge[0] === u && frame.edge[1] === v) || (frame.edge[0] === v && frame.edge[1] === u))
                return (
                  <line
                    key={`${u}-${v}`}
                    x1={pos(u).x}
                    y1={pos(u).y}
                    x2={pos(v).x}
                    y2={pos(v).y}
                    className={cn(active ? 'stroke-amber-500' : 'stroke-zinc-300 dark:stroke-zinc-700')}
                    strokeWidth={active ? 1.4 : 0.6}
                  />
                )
              })}
              {vertices.map((label, i) => {
                const visited = visitedSet.has(i)
                const current = frame?.current === i
                const inFrontier = frontierSet.has(i) && !visited
                const p = pos(i)
                return (
                  <g key={label}>
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={6}
                      className={cn(
                        'transition-all duration-200',
                        current ? 'fill-amber-500 stroke-amber-600' : visited ? 'fill-emerald-500 stroke-emerald-600' : inFrontier ? 'fill-blue-400 stroke-blue-500' : 'fill-white stroke-zinc-400 dark:fill-zinc-800 dark:stroke-zinc-500',
                      )}
                      strokeWidth={0.8}
                    />
                    <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" className={cn('text-[4.5px] font-bold', visited || inFrontier ? 'fill-white' : 'fill-zinc-700 dark:fill-zinc-200')}>
                      {label}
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
            {frame?.visited.map((i, idx) => (
              <span key={i} className={cn('rounded px-1.5', idx === frame.visited.length - 1 ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300')}>
                {vertices[i]}
              </span>
            ))}
            {(!frame || frame.visited.length === 0) && <span className="text-zinc-400">（尚未访问）</span>}
          </div>

          <div className="mt-2 flex flex-wrap justify-center gap-1 font-mono text-xs">
            <span className="text-zinc-500 dark:text-zinc-400">{order === 'bfs' ? '队列：' : '栈：'}</span>
            {(frame?.frontier ?? []).map((i, idx) => (
              <span key={`${i}-${idx}`} className="rounded bg-blue-100 px-1.5 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                {vertices[i]}
              </span>
            ))}
            {(frame?.frontier.length ?? 0) === 0 && <span className="text-zinc-400">（空）</span>}
          </div>

          <div className="mt-4">
            <PlaybackControls cursor={cursor} frameCount={frames.length} playing={playing} speed={speed} onTogglePlay={() => setPlaying((p) => !p)} onStep={step} onReset={reset} onSpeed={setSpeed} />
          </div>
          <p className="mt-2 text-center text-xs tabular-nums text-zinc-500 dark:text-zinc-400">第 {Math.min(cursor + 1, frames.length)} / {frames.length} 帧</p>
        </CardBody>
      </Card>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="flex items-center gap-1.5"><Network className="size-3.5" aria-hidden="true" />白=未访问</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-blue-400" aria-hidden="true" />在队列 / 栈中</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-amber-500" aria-hidden="true" />当前 / 正在考察的边</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-emerald-500" aria-hidden="true" />已访问</span>
      </div>
    </div>
  )
}
