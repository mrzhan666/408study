import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react'
import { Button } from '../ui/Button'
import { SPEEDS, type Speed } from '../../hooks/usePlayback'
import { cn } from '../../lib/cn'

/** 可视化通用的播放控制条 */
export function PlaybackControls({
  cursor,
  frameCount,
  playing,
  speed,
  onTogglePlay,
  onStep,
  onReset,
  onSpeed,
  extra,
}: {
  cursor: number
  frameCount: number
  playing: boolean
  speed: Speed
  onTogglePlay: () => void
  onStep: (delta: number) => void
  onReset: () => void
  onSpeed: (speed: Speed) => void
  extra?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button variant="ghost" size="sm" onClick={onReset} title="重置">
        <RotateCcw className="size-4" aria-hidden="true" />
      </Button>
      <Button variant="ghost" size="sm" disabled={cursor === 0} onClick={() => onStep(-1)} title="上一步">
        <SkipBack className="size-4" aria-hidden="true" />
      </Button>
      <Button size="sm" onClick={onTogglePlay} disabled={cursor >= frameCount - 1 && !playing}>
        {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
        {playing ? '暂停' : '播放'}
      </Button>
      <Button variant="ghost" size="sm" disabled={cursor >= frameCount - 1} onClick={() => onStep(1)} title="下一步">
        <SkipForward className="size-4" aria-hidden="true" />
      </Button>
      {extra}
      <div className="ml-1 flex gap-1 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800" role="group" aria-label="速度">
        {SPEEDS.map((s) => (
          <button
            key={s.value}
            type="button"
            aria-pressed={speed === s.value}
            onClick={() => onSpeed(s.value)}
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
  )
}
