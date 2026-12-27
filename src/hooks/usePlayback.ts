import { useEffect, useRef, useState } from 'react'

export const SPEEDS = [
  { value: 'slow', label: '慢', ms: 800 },
  { value: 'normal', label: '正常', ms: 450 },
  { value: 'fast', label: '快', ms: 200 },
] as const
export type Speed = (typeof SPEEDS)[number]['value']

/**
 * 可视化通用的逐帧播放控制：管理游标、播放状态与速度。
 * 传入帧数，返回当前游标和播放 / 暂停 / 单步 / 重置等操作。
 */
export function usePlayback(frameCount: number) {
  const [cursor, setCursor] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<Speed>('normal')
  const timer = useRef<number | null>(null)

  useEffect(() => {
    if (!playing) return
    if (cursor >= frameCount - 1) {
      setPlaying(false)
      return
    }
    const ms = SPEEDS.find((s) => s.value === speed)!.ms
    timer.current = window.setTimeout(() => setCursor((c) => Math.min(frameCount - 1, c + 1)), ms)
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [playing, cursor, frameCount, speed])

  const reset = () => {
    setCursor(0)
    setPlaying(false)
  }
  const step = (delta: number) => {
    setPlaying(false)
    setCursor((c) => Math.max(0, Math.min(frameCount - 1, c + delta)))
  }

  return { cursor, setCursor, playing, setPlaying, speed, setSpeed, reset, step }
}
