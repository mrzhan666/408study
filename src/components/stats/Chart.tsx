import { useEffect, useMemo, useRef } from 'react'
import { echarts, type EChartsCoreOption } from '../../lib/echarts'
import { cn } from '../../lib/cn'

/**
 * 一个自适应容器宽度、跟随深浅色的 ECharts 图表。
 * - 背景强制透明，融入页面卡片；深浅色用内置主题切换坐标轴 / 文字颜色。
 * - dark 变化时重建实例；option 变化时增量更新；容器尺寸变化时自动 resize。
 */
export function Chart({ option, dark, className, height = 280 }: { option: EChartsCoreOption; dark: boolean; className?: string; height?: number }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<ReturnType<typeof echarts.init> | null>(null)

  // 背景透明，其余交给调用方与主题
  const finalOption = useMemo<EChartsCoreOption>(() => ({ ...option, backgroundColor: 'transparent' }), [option])

  // 深浅色变化时重建（内置主题的文字 / 轴线颜色在 init 时固定）
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const chart = echarts.init(host, dark ? 'dark' : undefined, { renderer: 'canvas' })
    chartRef.current = chart
    chart.setOption(finalOption, true)
    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(host)
    return () => {
      observer.disconnect()
      chart.dispose()
      chartRef.current = null
    }
    // finalOption 变化只需 setOption，不重建；这里只跟随 dark
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dark])

  useEffect(() => {
    chartRef.current?.setOption(finalOption, true)
  }, [finalOption])

  return <div ref={hostRef} className={cn('w-full', className)} style={{ height }} role="img" aria-label="图表" />
}
