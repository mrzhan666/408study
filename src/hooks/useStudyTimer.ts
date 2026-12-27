import { useEffect, useRef } from 'react'
import { addStudySeconds } from '../db/studySession'
import { todayKey } from '../lib/time'

const FLUSH_INTERVAL_SEC = 15

/**
 * 学习时长计时：active 为 true 期间累计时间，只统计页面处于可见状态的时间，
 * 每 15 秒写入一次 IndexedDB（studySessions 表），组件卸载或页面隐藏时也会把已累计的写入。
 */
export function useStudyTimer(active: boolean): void {
  const pendingSec = useRef(0)

  useEffect(() => {
    if (!active) return
    let lastTick = Date.now()

    const flush = () => {
      const whole = Math.floor(pendingSec.current)
      if (whole <= 0) return
      pendingSec.current -= whole
      void addStudySeconds(todayKey(), whole)
    }

    const timer = window.setInterval(() => {
      const now = Date.now()
      if (document.visibilityState === 'visible') pendingSec.current += (now - lastTick) / 1000
      lastTick = now
      if (pendingSec.current >= FLUSH_INTERVAL_SEC) flush()
    }, 1000)

    const onHide = () => {
      if (document.visibilityState !== 'visible') flush()
    }

    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [active])
}
