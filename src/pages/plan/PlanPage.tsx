import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { CalendarCheck, Check, Plus, Sparkles, Target, Trash2 } from 'lucide-react'
import { useSettings } from '../../db/settings'
import { usePlanItems, addWeeklyTask, deletePhase, deletePlanItem, seedDefaultPhases, toggleCheckIn, toggleWeeklyDone } from '../../db/plan'
import {
  checkInStreak,
  checkedIn,
  phaseOf,
  phaseProgress,
  phasesFromItems,
  shiftWeek,
  tasksForWeek,
  weekRangeLabel,
  weekStartKey,
} from '../../lib/plan'
import { daysUntil } from '../../lib/countdown'
import { todayKey } from '../../lib/time'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { Button, buttonVariants } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Card, CardBody, CardHeader, CardTitle } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageLoading } from '../../components/ui/Spinner'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { cn } from '../../lib/cn'

const PHASE_TONE = { 基础: 'blue', 强化: 'orange', 冲刺: 'red' } as const
const INPUT =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100'

/** 一个阶段的时间进度（渲染在调用方的 <li> 内） */
function PhaseRow({ phase, today }: { phase: ReturnType<typeof phasesFromItems>[number]; today: string }) {
  const progress = phaseProgress(phase, today)
  const state = !progress.started ? '未开始' : progress.ended ? '已结束' : '进行中'
  return (
    <div className="px-5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
          <Badge tone={PHASE_TONE[phase.kind]}>{phase.kind}</Badge>
          {phase.title}
        </span>
        <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
          {state}
          {!progress.ended && progress.started && ` · 剩 ${progress.daysLeft} 天`}
        </span>
      </div>
      <p className="mt-0.5 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
        {phase.start} ~ {phase.end}（{progress.daysTotal} 天）
      </p>
      <ProgressBar className="mt-2" value={progress.percent} max={100} label={`${phase.kind}进度`} barClassName={cn(progress.started && !progress.ended && 'bg-subject')} />
    </div>
  )
}

export default function PlanPage() {
  useDocumentTitle('学习计划')
  useStudyTimer(true)
  const settings = useSettings()
  const items = usePlanItems()
  const today = todayKey()
  const thisWeek = weekStartKey(today)
  const [weekOffset, setWeekOffset] = useState(0)
  const [newTask, setNewTask] = useState('')
  const [seeding, setSeeding] = useState(false)

  const view = useMemo(() => {
    if (!items) return null
    const phases = phasesFromItems(items)
    const weekStart = shiftWeek(thisWeek, weekOffset)
    const current = phases.length > 0 ? phaseOf(phases, today) : null
    return {
      phases,
      weekStart,
      current,
      weekTasks: tasksForWeek(items, weekStart),
      todayCheck: checkedIn(items, today),
      streak: checkInStreak(items, today),
      weekDone: tasksForWeek(items, weekStart).filter((t) => t.done).length,
    }
  }, [items, thisWeek, weekOffset, today])

  if (!view) return <PageLoading />
  const { phases, weekStart, current, weekTasks, todayCheck, streak } = view
  const daysToExam = daysUntil(settings.examDate)

  const seed = async () => {
    setSeeding(true)
    await seedDefaultPhases(settings.examDate)
    setSeeding(false)
  }

  const submitTask = async () => {
    if (newTask.trim() === '') return
    await addWeeklyTask(newTask, weekStart, current?.id ?? null)
    setNewTask('')
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">学习计划</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            基础 / 强化 / 冲刺三阶段，每周安排任务，每天打卡。距考试 {daysToExam > 0 ? `${daysToExam} 天` : '已开考'}。
          </p>
        </div>
        <Link to="/stats" className={buttonVariants('secondary')}>
          查看学习数据 →
        </Link>
      </header>

      {/* 今日打卡 */}
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className={cn('grid size-11 place-items-center rounded-xl', todayCheck?.done ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400' : 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800')}>
              <CalendarCheck className="size-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{todayCheck?.done ? '今天已打卡' : '今天还没有打卡'}</p>
              <p className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                连续 {streak} 天{current && ` · 当前：${current.kind}阶段`}
              </p>
            </div>
          </div>
          <Button variant={todayCheck?.done ? 'secondary' : 'accent'} onClick={() => void toggleCheckIn()}>
            <Check className="size-4" aria-hidden="true" />
            {todayCheck?.done ? '取消打卡' : '打卡'}
          </Button>
        </CardBody>
      </Card>

      {/* 阶段 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>
            <Target className="mr-1.5 inline size-4 text-zinc-400" aria-hidden="true" />
            三个阶段
          </CardTitle>
          {phases.length === 0 && (
            <Button size="sm" variant="secondary" disabled={seeding} onClick={() => void seed()}>
              <Sparkles className="size-4" aria-hidden="true" />
              {seeding ? '生成中…' : '按考试日期生成'}
            </Button>
          )}
        </CardHeader>
        {phases.length === 0 ? (
          <CardBody>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">还没有阶段。点"按考试日期生成"会自动把到考试前的时间分成基础、强化、冲刺三段，之后可以自行调整。</p>
          </CardBody>
        ) : (
          <ul className="divide-y divide-zinc-100 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {phases.map((phase) => (
              <li key={phase.id} className="relative">
                <PhaseRow phase={phase} today={today} />
                <button
                  type="button"
                  aria-label={`删除${phase.kind}阶段`}
                  onClick={() => void deletePhase(phase.id)}
                  className="absolute right-3 top-3 cursor-pointer rounded-md p-1 text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-subject dark:hover:bg-red-950/40"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* 每周任务 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>每周任务</CardTitle>
          <div className="flex items-center gap-1 text-sm">
            <Button size="sm" variant="ghost" onClick={() => setWeekOffset((n) => n - 1)}>
              上一周
            </Button>
            <span className="min-w-[7.5rem] text-center tabular-nums text-zinc-600 dark:text-zinc-300">
              {weekRangeLabel(weekStart)}
              {weekOffset === 0 && <span className="ml-1 text-xs text-zinc-400">本周</span>}
            </span>
            <Button size="sm" variant="ghost" onClick={() => setWeekOffset((n) => n + 1)}>
              下一周
            </Button>
          </div>
        </CardHeader>
        <CardBody className="pt-1">
          <div className="flex gap-2">
            <input
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void submitTask()}
              placeholder="这一周要完成什么？（回车添加）"
              className={INPUT}
              aria-label="新任务"
            />
            <Button onClick={() => void submitTask()} disabled={newTask.trim() === ''}>
              <Plus className="size-4" aria-hidden="true" />
              添加
            </Button>
          </div>
        </CardBody>
        {weekTasks.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-zinc-500 dark:text-zinc-400">这一周还没有任务。</p>
        ) : (
          <ul className="divide-y divide-zinc-100 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {weekTasks.map((task) => (
              <li key={task.id} className="flex items-center gap-3 px-5 py-2.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={task.done}
                  onClick={() => void toggleWeeklyDone(task.id)}
                  className={cn(
                    'grid size-5 shrink-0 cursor-pointer place-items-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-subject',
                    task.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-zinc-300 hover:border-subject dark:border-zinc-600',
                  )}
                  aria-label={task.done ? '标记为未完成' : '标记为完成'}
                >
                  {task.done && <Check className="size-3.5" aria-hidden="true" />}
                </button>
                <span className={cn('min-w-0 flex-1 text-sm', task.done ? 'text-zinc-400 line-through dark:text-zinc-500' : 'text-zinc-800 dark:text-zinc-200')}>{task.title}</span>
                <button
                  type="button"
                  onClick={() => void deletePlanItem(task.id)}
                  aria-label="删除任务"
                  className="cursor-pointer rounded-md p-1 text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-subject dark:hover:bg-red-950/40"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {phases.length === 0 && weekTasks.length === 0 && (
        <EmptyState
          icon={Target}
          title="计划是空的"
          description="先按考试日期生成三个阶段，再给本周加几条任务，每天来打个卡。"
          className="border border-dashed border-zinc-300 dark:border-zinc-700"
        />
      )}
    </div>
  )
}
