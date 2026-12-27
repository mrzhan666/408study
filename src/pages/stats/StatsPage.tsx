import { useMemo } from 'react'
import { Link } from 'react-router'
import { Flame, PencilLine, RotateCcw, Timer } from 'lucide-react'
import type { EChartsCoreOption } from '../../lib/echarts'
import { content } from '../../data/content'
import { SUBJECTS, subjectName } from '../../data/subjects'
import { useAttempts } from '../../db/attempts'
import { useKpStatusList } from '../../db/kpStatus'
import { useStudySessions } from '../../db/studySession'
import { useQuestionBank } from '../../db/questions'
import { useReviewSchedules } from '../../db/reviews'
import { useExamResults } from '../../db/exams'
import {
  accuracyByDimension,
  dailyAccuracy,
  dailyCounts,
  heatmap,
  overallStats,
  reviewOverview,
  studyStreak,
  subjectMastery,
} from '../../lib/stats'
import { DIFFICULTY_LABELS, TYPE_LABELS } from '../../lib/practice'
import { formatDuration, toDateKey } from '../../lib/time'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { useResolvedDark } from '../../hooks/useResolvedDark'
import { buttonVariants } from '../../components/ui/Button'
import { Card, CardBody, CardHeader, CardTitle } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageLoading } from '../../components/ui/Spinner'
import { Chart } from '../../components/stats/Chart'

/** 一个统计数字块 */
function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
      <p className="text-xs text-zinc-500 dark:text-zinc-400">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{value}</p>
      {sub && <p className="mt-0.5 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">{sub}</p>}
    </div>
  )
}

const WEEKDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export default function StatsPage() {
  useDocumentTitle('学习数据')
  useStudyTimer(true)
  const dark = useResolvedDark()
  const attempts = useAttempts()
  const sessions = useStudySessions()
  const statuses = useKpStatusList()
  const bank = useQuestionBank()
  const schedules = useReviewSchedules()
  const results = useExamResults()

  const data = useMemo(() => {
    if (!attempts || !sessions || !statuses || !bank || !schedules) return null
    const counts = dailyCounts(attempts, 30)
    const heat = heatmap(attempts, sessions, 18)
    const maxHeat = Math.max(1, ...heat.map((c) => Math.max(c.count, Math.round(c.seconds / 600))))
    return {
      overall: overallStats(attempts, sessions),
      streak: studyStreak(attempts, sessions),
      counts,
      heat,
      maxHeat,
      mastery: subjectMastery(statuses, content.knowledgePoints),
      byType: accuracyByDimension(attempts, bank.byId, (q) => q.type, (key) => TYPE_LABELS[key as keyof typeof TYPE_LABELS] ?? key),
      byDifficulty: accuracyByDimension(attempts, bank.byId, (q) => String(q.difficulty), (key) => DIFFICULTY_LABELS[Number(key) as 1 | 2 | 3 | 4 | 5] ?? key),
      review: reviewOverview(schedules),
      exams: results ?? [],
    }
  }, [attempts, sessions, statuses, bank, schedules, results])

  if (!data) return <PageLoading />

  const { overall, streak, counts, heat, maxHeat, mastery, byType, byDifficulty, review, exams } = data
  const hasActivity = overall.attempts > 0 || overall.studySeconds > 0

  const trendOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['做题量', '正确率'], bottom: 0, icon: 'roundRect' },
    grid: { left: 36, right: 36, top: 20, bottom: 44 },
    xAxis: { type: 'category', data: counts.map((c) => c.date.slice(5)), boundaryGap: false },
    yAxis: [
      { type: 'value', name: '题', minInterval: 1 },
      { type: 'value', name: '%', min: 0, max: 100, splitLine: { show: false } },
    ],
    series: [
      { name: '做题量', type: 'bar', data: counts.map((c) => c.count), itemStyle: { color: dark ? '#3b82f6' : '#60a5fa', borderRadius: [3, 3, 0, 0] } },
      { name: '正确率', type: 'line', yAxisIndex: 1, data: dailyAccuracy(counts), smooth: true, connectNulls: false, itemStyle: { color: dark ? '#f97316' : '#ea580c' }, lineStyle: { width: 2 } },
    ],
  }

  const masteryOption: EChartsCoreOption = {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 96, right: 40, top: 12, bottom: 24 },
    xAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}' } },
    yAxis: { type: 'category', data: mastery.map((m) => subjectName(m.subject)).reverse() },
    series: [
      {
        type: 'bar',
        data: mastery
          .map((m) => ({ value: m.avgMastery ?? 0, itemStyle: { color: SUBJECTS.find((s) => s.code === m.subject)?.color, borderRadius: [0, 4, 4, 0] } }))
          .reverse(),
        label: { show: true, position: 'right', formatter: (p: { value: number }) => (p.value > 0 ? `${p.value}` : '未开始') },
        barWidth: 18,
      },
    ],
  }

  const pieOption = (rows: { label: string; percent: number | null; total: number }[]): EChartsCoreOption => ({
    tooltip: { trigger: 'item', formatter: (p: { name: string; value: number; percent: number }) => `${p.name}：${p.value} / ${rows.find((r) => r.label === p.name)?.total ?? 0} 题（${p.percent}%）` },
    legend: { bottom: 0, icon: 'circle' },
    series: [
      {
        type: 'pie',
        radius: ['45%', '70%'],
        center: ['50%', '45%'],
        data: rows.map((r) => ({ name: r.label, value: r.total })),
        label: { formatter: '{b}\n{d}%' },
      },
    ],
  })

  const heatOption: EChartsCoreOption = {
    tooltip: {
      formatter: (p: { value: [string, number] }) => {
        const cell = heat.find((c) => c.date === p.value[0])
        if (!cell) return p.value[0]
        const [y, m, d] = cell.date.split('-').map(Number)
        const weekday = WEEKDAY[new Date(y, m - 1, d).getDay()]
        return `${cell.date} ${weekday}<br/>做题 ${cell.count} 题 · 学习 ${formatDuration(cell.seconds)}`
      },
    },
    visualMap: {
      min: 0,
      max: maxHeat,
      calculable: false,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemWidth: 12,
      itemHeight: 80,
      inRange: { color: dark ? ['#1e293b', '#1d4ed8', '#60a5fa', '#93c5fd'] : ['#f1f5f9', '#bfdbfe', '#3b82f6', '#1d4ed8'] },
      text: ['多', '少'],
    },
    calendar: {
      top: 24,
      left: 40,
      right: 20,
      cellSize: ['auto', 14],
      range: [heat[0].date, heat[heat.length - 1].date],
      itemStyle: { borderWidth: 2, borderColor: dark ? '#18181b' : '#ffffff' },
      splitLine: { show: false },
      dayLabel: { firstDay: 0, nameMap: WEEKDAY },
      monthLabel: { nameMap: 'ZH' },
      yearLabel: { show: false },
    },
    series: [{ type: 'heatmap', coordinateSystem: 'calendar', data: heat.map((c) => [c.date, Math.max(c.count, Math.round(c.seconds / 600))]) }],
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">学习数据</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">全部来自本机的做题与学习记录，只统计你真实做过的事。</p>
        </div>
        <Link to="/practice" className={buttonVariants('accent')}>
          <PencilLine className="size-4" aria-hidden="true" />
          去刷题
        </Link>
      </header>

      {!hasActivity ? (
        <Card>
          <EmptyState
            icon={Flame}
            title="还没有学习数据"
            description="开始阅读知识点、刷题或模考后，这里会出现做题趋势、四科掌握度和学习热力图。"
            action={
              <div className="flex gap-2">
                <Link to="/learn" className={buttonVariants('secondary')}>
                  去学习
                </Link>
                <Link to="/practice" className={buttonVariants('accent')}>
                  去刷题
                </Link>
              </div>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Stat label="累计做题" value={`${overall.attempts} 题`} sub={`做对 ${overall.correct} 题`} />
            <Stat label="总体正确率" value={overall.accuracy !== null ? `${overall.accuracy}%` : '–'} />
            <Stat label="连续学习" value={`${streak.current} 天`} sub={`最长 ${streak.longest} 天 · 共 ${streak.activeDays} 天`} />
            <Stat label="累计学习时长" value={formatDuration(overall.studySeconds)} />
            <Stat label="待复习错题" value={`${review.due} 题`} sub={review.week > 0 ? `未来一周还有 ${review.week} 题` : '错题本共 ' + review.total + ' 题'} />
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>近 30 天做题与正确率</CardTitle>
            </CardHeader>
            <CardBody className="pt-1">
              <Chart option={trendOption} dark={dark} height={300} />
            </CardBody>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>四科平均掌握度</CardTitle>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">按做题正确率与可信度计算（0–100）</span>
              </CardHeader>
              <CardBody className="pt-1">
                <Chart option={masteryOption} dark={dark} height={220} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>各难度正确率</CardTitle>
              </CardHeader>
              <CardBody className="pt-1">
                {byDifficulty.length === 0 ? <p className="py-10 text-center text-sm text-zinc-500">还没有足够的数据。</p> : <Chart option={pieOption(byDifficulty)} dark={dark} height={220} />}
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>各题型做题分布</CardTitle>
              </CardHeader>
              <CardBody className="pt-1">
                {byType.length === 0 ? <p className="py-10 text-center text-sm text-zinc-500">还没有足够的数据。</p> : <Chart option={pieOption(byType)} dark={dark} height={220} />}
              </CardBody>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>学习热力图</CardTitle>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">颜色深浅表示当天做题数与学习时长</span>
              </CardHeader>
              <CardBody className="pt-1">
                <Chart option={heatOption} dark={dark} height={190} />
              </CardBody>
            </Card>
          </div>

          {exams.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>模考成绩走势</CardTitle>
              </CardHeader>
              <CardBody className="pt-1">
                <Chart
                  dark={dark}
                  height={240}
                  option={{
                    tooltip: { trigger: 'axis', formatter: (p: { dataIndex: number }[]) => {
                      const r = [...exams].reverse()[p[0].dataIndex]
                      return r ? `${r.paperName}<br/>${r.totalScore} / ${r.detail.paper.totalScore} 分` : ''
                    } },
                    grid: { left: 40, right: 20, top: 20, bottom: 30 },
                    xAxis: { type: 'category', data: [...exams].reverse().map((r) => toDateKey(new Date(r.finishedAt)).slice(5)) },
                    yAxis: { type: 'value', name: '分' },
                    series: [{ type: 'line', data: [...exams].reverse().map((r) => r.totalScore), smooth: true, areaStyle: { opacity: 0.12 }, itemStyle: { color: dark ? '#8b5cf6' : '#7c3aed' }, label: { show: exams.length <= 12, formatter: '{c}' } }],
                  }}
                />
              </CardBody>
            </Card>
          )}

          <div className="flex flex-wrap gap-2">
            <Link to="/mistakes" className={buttonVariants('secondary')}>
              <RotateCcw className="size-4" aria-hidden="true" />
              去错题本复习
            </Link>
            <Link to="/exam" className={buttonVariants('secondary')}>
              <Timer className="size-4" aria-hidden="true" />
              去模考
            </Link>
          </div>
        </>
      )}
    </div>
  )
}
