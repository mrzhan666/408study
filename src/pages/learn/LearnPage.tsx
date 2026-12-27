import { Link, useParams } from 'react-router'
import { ArrowRight, SearchX } from 'lucide-react'
import { content, getKp, nextKpToStudy } from '../../data/content'
import { SUBJECTS } from '../../data/subjects'
import { useSettings } from '../../db/settings'
import { useKpStatusList } from '../../db/kpStatus'
import { summarizeProgress } from '../../lib/progress'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { buttonVariants } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { KpContent } from '../../components/learn/KpContent'
import { KnowledgeTree } from '../../components/learn/KnowledgeTree'
import { MobileTreeDrawer } from '../../components/learn/MobileTreeDrawer'

/** /learn（未选知识点）时的引导页：四门课的总览与入口 */
function LearnHome() {
  const lastKpId = useSettings().lastKpId
  const statusList = useKpStatusList()

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">408 知识体系</h1>
      <p className="mt-2 leading-relaxed text-zinc-600 dark:text-zinc-400">
        按左侧目录（手机端点上方按钮）选择知识点。每个知识点固定包含：一句话概述、核心概念与原理、考点与常见考法、必背公式与结论、易错点、典型例题、关联知识点。
      </p>

      <ul className="mt-6 space-y-3">
        {SUBJECTS.map((subject) => {
          const kps = content.knowledgePoints.filter((kp) => kp.subject === subject.code)
          const progress = summarizeProgress(kps.map((kp) => kp.id), (id) => statusList?.find((r) => r.kpId === id)?.status)
          const target = nextKpToStudy(subject.code, lastKpId)
          const chapters = content.chaptersBySubject[subject.code].length

          return (
            <li key={subject.code} data-subject={subject.code}>
              <Link
                to={target ? `/learn/${target.id}` : '/learn'}
                className="flex items-center gap-4 rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-subject/60 hover:bg-subject-soft/50 focus-visible:outline-2 focus-visible:outline-subject sm:p-5 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-subject text-sm font-bold text-zinc-950">
                  {subject.code}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">{subject.name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                      {progress.started}/{progress.total} 已学 · 约 {subject.fullScore} 分
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-zinc-500 dark:text-zinc-400">{chapters} 章 · {progress.total} 个知识点</span>
                  <ProgressBar value={progress.started} max={progress.total} className="mt-2" label={`${subject.name}学习进度`} />
                </span>
                <ArrowRight className="size-5 shrink-0 text-zinc-400" aria-hidden="true" />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default function LearnPage() {
  const { kpId } = useParams()
  const kp = getKp(kpId)
  useDocumentTitle(kp ? kp.name : '知识体系')

  return (
    <div className="mx-auto flex w-full max-w-7xl items-start gap-6">
      {/* 桌面端：左侧知识树，随页面固定 */}
      <aside className="sticky top-8 -mx-2 hidden max-h-[calc(100dvh-4rem)] w-64 shrink-0 overflow-y-auto px-2 lg:block">
        <KnowledgeTree selectedKpId={kp?.id ?? null} />
      </aside>

      <section className="min-w-0 flex-1">
        {kp ? (
          // key 让切换知识点时整体重新挂载（滚动到顶部、重新计时）
          <KpContent key={kp.id} kp={kp} />
        ) : kpId ? (
          <EmptyState
            icon={SearchX}
            title={`未找到知识点 ${kpId}`}
            description="地址可能有误，请从目录中重新选择。"
            action={
              <Link to="/learn" className={buttonVariants('secondary')}>
                返回知识体系
              </Link>
            }
          />
        ) : (
          <LearnHome />
        )}
      </section>

      <MobileTreeDrawer selectedKpId={kp?.id ?? null} />
    </div>
  )
}
