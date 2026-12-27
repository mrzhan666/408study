import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, Shuffle, SkipBack, SkipForward } from 'lucide-react'
import { SORT_ALGOS, buildSortFrames, randomArray, type SortAlgo } from '../../lib/sortViz'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { Card, CardBody } from '../ui/Card'
import { cn } from '../../lib/cn'

const SPEEDS = [
  { value: 'slow', label: '慢', ms: 700 },
  { value: 'normal', label: '正常', ms: 350 },
  { value: 'fast', label: '快', ms: 150 },
] as const
type Speed = (typeof SPEEDS)[number]['value']

/**
 * 排序可视化播放器：柱状图 + 播放控制。
 * 算法帧由 lib/sortViz.ts 的纯函数生成，这里只负责播放与配色。
 */
export function SortVisualizer() {
  const [algo, setAlgo] = useState<SortAlgo>('bubble')
  const [data, setData] = useState<number[]>(() => randomArray(10))
  const [cursor, setCursor] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<Speed>('normal')
  const timer = useRef<number | null>(null)

  const frames = useMemo(() => buildSortFrames(algo, data), [algo, data])
  const frame = frames[Math.min(cursor, frames.length - 1)]
  const max = Math.max(1, ...data)
  const algoMeta = SORT_ALGOS.find((a) => a.key === algo)!

  // 播放：到末尾自动停
  useEffect(() => {
    if (!playing) return
    if (cursor >= frames.length - 1) {
      setPlaying(false)
      return
    }
    const ms = SPEEDS.find((s) => s.value === speed)!.ms
    timer.current = window.setTimeout(() => setCursor((c) => Math.min(frames.length - 1, c + 1)), ms)
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [playing, cursor, frames.length, speed])

  const restart = (nextAlgo: SortAlgo = algo, nextData = data) => {
    setData(nextData)
    setAlgo(nextAlgo)
    setCursor(0)
    setPlaying(false)
  }

  const compareSet = new Set(frame?.compare ?? [])
  const swapSet = new Set(frame?.swap ?? [])
  const sortedSet = new Set(frame?.sorted ?? [])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="排序算法">
        {SORT_ALGOS.map((a) => (
          <button
            key={a.key}
            type="button"
            aria-pressed={algo === a.key}
            onClick={() => restart(a.key)}
            className={cn(
              'h-9 cursor-pointer rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-subject',
              algo === a.key
                ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800',
            )}
          >
            {a.name}
          </button>
        ))}
      </div>

      <Card>
        <CardBody className="p-4 sm:p-6">
          {/* 柱状图 */}
          <div className="flex h-56 items-end justify-center gap-1.5 sm:h-64 sm:gap-2" role="img" aria-label={`${algoMeta.name} 第 ${cursor + 1} 帧`}>
            {frame?.array.map((value, index) => {
              const isCompare = compareSet.has(index)
              const isSwap = swapSet.has(index)
              const isPivot = frame.pivot === index
              const isSorted = sortedSet.has(index)
              return (
                <div key={index} className="flex flex-1 flex-col items-center justify-end gap-1" style={{ maxWidth: 44 }}>
                  <span className="text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400 sm:text-xs">{value}</span>
                  <div
                    className={cn(
                      'w-full rounded-t transition-all duration-200',
                      isSwap ? 'bg-amber-500' : isCompare ? 'bg-red-500' : isPivot ? 'bg-purple-500' : isSorted ? 'bg-emerald-500' : 'bg-blue-500 dark:bg-blue-400',
                    )}
                    style={{ height: `${(value / max) * 100}%` }}
                  />
                  <span className="text-[9px] tabular-nums text-zinc-400 dark:text-zinc-600">{index}</span>
                </div>
              )
            })}
          </div>

          {/* 当前动作说明 */}
          <p className="mt-4 min-h-6 text-center text-sm text-zinc-700 dark:text-zinc-300" aria-live="polite">
            {frame?.note}
          </p>

          {/* 播放控制 */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => restart()} title="重置到初始">
              <RotateCcw className="size-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" disabled={cursor === 0} onClick={() => { setPlaying(false); setCursor((c) => Math.max(0, c - 1)) }} title="上一步">
              <SkipBack className="size-4" aria-hidden="true" />
            </Button>
            <Button size="sm" onClick={() => setPlaying((p) => !p)} disabled={cursor >= frames.length - 1 && !playing}>
              {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
              {playing ? '暂停' : '播放'}
            </Button>
            <Button variant="ghost" size="sm" disabled={cursor >= frames.length - 1} onClick={() => { setPlaying(false); setCursor((c) => Math.min(frames.length - 1, c + 1)) }} title="下一步">
              <SkipForward className="size-4" aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => restart(algo, randomArray(data.length))}
            >
              <Shuffle className="size-4" aria-hidden="true" />
              换一组数据
            </Button>
            <div className="ml-1 flex gap-1 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800" role="group" aria-label="速度">
              {SPEEDS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  aria-pressed={speed === s.value}
                  onClick={() => setSpeed(s.value)}
                  className={cn(
                    'h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-subject',
                    speed === s.value ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-950 dark:text-white' : 'text-zinc-500 dark:text-zinc-400',
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-3 text-center text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
            第 {Math.min(cursor + 1, frames.length)} / {frames.length} 帧 · {algoMeta.complexity} · {algoMeta.stable ? '稳定排序' : '不稳定排序'}
          </p>
        </CardBody>
      </Card>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-blue-500" aria-hidden="true" />未处理</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-red-500" aria-hidden="true" />正在比较</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-amber-500" aria-hidden="true" />发生交换 / 写入</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-purple-500" aria-hidden="true" />枢轴</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-emerald-500" aria-hidden="true" />已就位</span>
        <Badge tone="zinc">{algoMeta.idea}</Badge>
      </div>
    </div>
  )
}
