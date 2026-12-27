import { useMemo } from 'react'
import { Link } from 'react-router'
import { ArrowRight, PencilLine, RotateCcw, Timer } from 'lucide-react'
import { content, getKp, nextKpToStudy, type ContentIndex } from '../data/content'
import { SUBJECTS } from '../data/subjects'
import { useSettings } from '../db/settings'
import { useKpStatusList, type KpMasteryStatus } from '../db/kpStatus'
import { useAttempts } from '../db/attempts'
import { useExamResults } from '../db/exams'
import { useQuestionBank } from '../db/questions'
import { useReviewSchedules } from '../db/reviews'
import { countdownLabel, daysUntil, formatDateCN } from '../lib/countdown'
import { summarizeProgress } from '../lib/progress'
import { accuracyPercent, summarizeAttempts } from '../lib/practice'
import { isReviewDue } from '../lib/review'
import { formatDateTime, toDateKey, todayKey } from '../lib/time'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { Badge } from '../components/ui/Badge'
import { buttonVariants } from '../components/ui/Button'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/Card'
import { ProgressBar } from '../components/ui/ProgressBar'
import { cn } from '../lib/cn'

/** 四门课的学习进度（已学知识点数 / 总数） */
function subjectProgressRows(index: ContentIndex, statusOf: (kpId: string) => KpMasteryStatus | undefined) {
  return SUBJECTS.map((subject) => {
    const kps = index.knowledgePoints.filter((kp) => kp.subject === subject.code)
    return { subject, ...summarizeProgress(kps.map((kp) => kp.id), statusOf) }
  })
}

export default function HomePage() {
  useDocumentTitle()
  const settings = useSettings()
  const statusList = useKpStatusList()
  const bank = useQuestionBank()
  const attempts = useAttempts()
  const schedules = useReviewSchedules()
  const examResults = useExamResults()

  const days = daysUntil(settings.examDate)
  const lastKp = settings.lastKpId ? getKp(settings.lastKpId) : null
  const resumeTarget = lastKp ?? nextKpToStudy('DS', null)
  const resumeChapter = resumeTarget ? content.chapterById.get(resumeTarget.chapterId) : undefined

  const statusOf = (kpId: string) => statusList?.find((r) => r.kpId === kpId)?.status
  const rows = subjectProgressRows(content, statusOf)
  const total = rows.reduce((sum, r) => sum + r.total, 0)
  const started = rows.reduce((sum, r) => sum + r.started, 0)

  // 今天的做题情况、做错的题目数
  const todayKeyNow = todayKey()
  const todayList = attempts?.filter((a) => toDateKey(new Date(a.attemptedAt)) === todayKeyNow) ?? []
  const today = { count: todayList.length, correct: todayList.filter((a) => a.isCorrect).length }
  const todayAccuracy = accuracyPercent(today.correct, today.count)
  const wrongCount = useMemo(() => (attempts ? [...summarizeAttempts(attempts).values()].filter((s) => s.wrong > 0).length : 0), [attempts])

  // 错题本里今天到期的复习、最近一次模考
  const now = Date.now()
  const liveSchedules = (schedules ?? []).filter((s) => bank?.byId.has(s.questionId))
  const scheduleCount = liveSchedules.length
  const dueCount = liveSchedules.filter((s) => isReviewDue(s.nextReviewAt, now)).length
  const latestExam = examResults?.[0]

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {/* 左侧（宽屏占两列）：倒计时、四科概览 */}
      <div className="space-y-5 lg:col-span-2">
        <section
          aria-label="考试倒计时"
          className="relative overflow-hidden rounded-2xl bg-blue-600 px-6 py-7 text-white sm:px-8"
        >
          <div className="absolute -top-12 -right-12 size-44 rounded-full bg-white/10" aria-hidden="true" />
          <div className="absolute -right-2 top-16 size-20 rounded-full bg-white/10" aria-hidden="true" />
          <p className="text-sm font-medium text-blue-100">
            {Number.isNaN(days) ? '尚未设置考试日期' : days > 0 ? '距离考试还有' : days === 0 ? '今天考试' : '考试已结束'}
          </p>
          {days > 0 ? (
            <p className="mt-1 text-6xl font-bold tabular-nums tracking-tight">
              {days}
              <span className="ml-2 text-xl font-normal text-blue-100">天</span>
            </p>
          ) : (
            <p className="mt-1 text-3xl font-bold">{Number.isNaN(days) ? '请在设置中填写' : countdownLabel(days)}</p>
          )}
          <p className="mt-4 text-sm text-blue-100">
            考试日期 {formatDateCN(settings.examDate)} · 目标 {settings.targetScore} 分（满分 150）
          </p>
        </section>

        <Card>
          <CardHeader>
            <CardTitle>四科掌握概览</CardTitle>
            <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              已学 {started} / {total} 个知识点
            </span>
          </CardHeader>
          <CardBody className="space-y-1.5 pt-3">
            {rows.map(({ subject, started: s, total: t, mastered }) => {
              const target = nextKpToStudy(subject.code, settings.lastKpId)
              return (
                <Link
                  key={subject.code}
                  to={target ? `/learn/${target.id}` : '/learn'}
                  data-subject={subject.code}
                  aria-label={`${subject.name}：已学 ${s} 个，共 ${t} 个知识点`}
                  className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-subject dark:hover:bg-zinc-800"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-subject text-xs font-bold text-zinc-950">
                    {subject.code}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                        {subject.name}
                        <span className="ml-2 text-xs font-normal text-zinc-500 dark:text-zinc-400">约 {subject.fullScore} 分</span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                        {s}/{t}{mastered > 0 && ` · 已掌握 ${mastered}`}
                      </span>
                    </span>
                    <ProgressBar value={s} max={t} className="mt-1.5" label={`${subject.name}学习进度`} />
                  </span>
                </Link>
              )
            })}
          </CardBody>
        </Card>
      </div>

      {/* 右侧：继续学习、今日、最近模考 */}
      <div className="space-y-5">
        <Card>
          <CardBody>
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">继续上次学习</p>
            {resumeTarget ? (
              <div data-subject={resumeTarget.subject} className="mt-3">
                <Link
                  to={`/learn/${resumeTarget.id}`}
                  className={cn(
                    'block rounded-lg p-3 transition-colors hover:bg-subject-soft/60 focus-visible:outline-2 focus-visible:outline-subject',
                  )}
                >
                  <span className="text-xs font-medium text-subject-strong">{resumeTarget.id}</span>
                  <span className="mt-0.5 block text-base font-semibold text-zinc-900 dark:text-zinc-100">{resumeTarget.name}</span>
                  <span className="mt-0.5 block text-xs text-zinc-500 dark:text-zinc-400">
                    {resumeChapter?.name ?? ''}
                    {lastKp ? '' : ' · 从这里开始'}
                  </span>
                </Link>
                <Link to={`/learn/${resumeTarget.id}`} className={buttonVariants('accent', 'md', 'mt-3 w-full')}>
                  {lastKp ? '继续阅读' : '开始学习'}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <p className="mt-3 text-sm text-zinc-500">还没有可学习的知识点。</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader className="pt-5">
            <CardTitle>刷题</CardTitle>
            <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">题库 {bank ? bank.questions.length : '…'} 题</span>
          </CardHeader>
          <CardBody className="space-y-3 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-zinc-700 dark:text-zinc-300">今日做题</span>
              <span className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                {today.count} 题{todayAccuracy !== null ? ` · 正确率 ${todayAccuracy}%` : ''}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-zinc-700 dark:text-zinc-300">做错的题</span>
              <span className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{wrongCount} 道</span>
            </div>
            <div className="flex gap-2 pt-1">
              <Link to="/practice" className={buttonVariants('accent', 'md', 'flex-1')}>
                <PencilLine className="size-4" aria-hidden="true" />
                开始刷题
              </Link>
              <Link
                to="/practice?status=wrong"
                aria-disabled={wrongCount === 0}
                title={wrongCount === 0 ? '还没有做错的题' : undefined}
                className={buttonVariants('secondary', 'md', wrongCount === 0 ? 'pointer-events-none opacity-50' : undefined)}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                重做错题
              </Link>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader className="pt-5">
            <CardTitle>今日</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-zinc-700 dark:text-zinc-300">待复习</span>
              <span className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{dueCount} 题</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-zinc-700 dark:text-zinc-300">错题本</span>
              <span className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{scheduleCount} 题</span>
            </div>
            <div className="flex gap-2 pt-1">
              <Link
                to={dueCount > 0 ? '/review' : '/mistakes'}
                className={buttonVariants(dueCount > 0 ? 'accent' : 'secondary', 'md', 'flex-1')}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                {dueCount > 0 ? `复习 ${dueCount} 题` : '查看错题本'}
              </Link>
              <Link to="/exam" className={buttonVariants('secondary', 'md', 'flex-1')}>
                <Timer className="size-4" aria-hidden="true" />
                真题模考
              </Link>
            </div>
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">错题按 1 / 3 / 7 / 15 / 30 天安排复习，到期后在这里提醒。学习计划上线后可在这里打卡今日任务。</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader className="pt-5">
            <CardTitle>最近模考</CardTitle>
          </CardHeader>
          <CardBody className="pt-3">
            {latestExam ? (
              <Link to={`/exam/result/${encodeURIComponent(latestExam.id)}`} className="block rounded-lg p-2 -m-2 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-subject dark:hover:bg-zinc-800">
                <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{latestExam.paperName}</p>
                <p className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                    {latestExam.totalScore}
                    <span className="ml-1 text-sm font-normal text-zinc-500 dark:text-zinc-400">/ {latestExam.detail.paper.totalScore} 分</span>
                  </span>
                  {latestExam.detail.status === 'grading' && (
                    <Badge tone="orange" className="align-middle">
                      待自评
                    </Badge>
                  )}
                </p>
                <p className="mt-1 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">{formatDateTime(latestExam.finishedAt)}</p>
              </Link>
            ) : (
              <div className="flex items-center gap-3 text-zinc-500 dark:text-zinc-400">
                <Timer className="size-5 shrink-0" aria-hidden="true" />
                <p className="text-sm leading-relaxed">暂无模考记录。可以先做一套单元测验，或导入真题后开始模考。</p>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
