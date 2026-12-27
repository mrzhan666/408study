import { useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { SUBJECTS } from '../../data/subjects'
import { content, getKp, kpPath } from '../../data/content'
import { useKpStatusList, type KpMasteryStatus } from '../../db/kpStatus'
import { summarizeProgress } from '../../lib/progress'
import { useUiStore } from '../../store/ui'
import { cn } from '../../lib/cn'
import { KpStatusDot } from './KpStatusBadge'
import { ProgressBar } from '../ui/ProgressBar'

/**
 * 知识树：科目 → 章 → 知识点，三级。
 * - 每章显示"已学/总数"和学习进度条；每个知识点前用圆点表示掌握状态。
 * - 展开状态记在界面状态里（会记住）；当前知识点所在的科目和章总是展开的。
 */
export function KnowledgeTree({
  selectedKpId,
  onNavigate,
}: {
  selectedKpId: string | null
  /** 点击知识点后的回调（手机端用来关闭目录抽屉） */
  onNavigate?: () => void
}) {
  const expanded = useUiStore((s) => s.expanded)
  const setExpanded = useUiStore((s) => s.setExpanded)
  const statusList = useKpStatusList()
  const selected = getKp(selectedKpId)

  const statusById = useMemo(() => {
    const map = new Map<string, KpMasteryStatus>()
    for (const record of statusList ?? []) map.set(record.kpId, record.status)
    return map
  }, [statusList])
  const statusOf = (kpId: string) => statusById.get(kpId)

  // 让当前知识点保持在树的可见范围内
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    rootRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
  }, [selectedKpId])

  const chevron = (open: boolean) => (
    <ChevronRight
      aria-hidden="true"
      className={cn('size-4 shrink-0 text-zinc-400 transition-transform duration-150', open && 'rotate-90')}
    />
  )

  return (
    <nav aria-label="知识体系" className="text-sm">
      <div ref={rootRef} className="space-y-1">
        {SUBJECTS.map((subject) => {
          const subjectKey = `subj:${subject.code}`
          // 没有记录时：有当前知识点就展开它所在的科目，否则默认展开第一门
          const subjectOpen = expanded[subjectKey] ?? (selected ? selected.subject === subject.code : subject.code === SUBJECTS[0].code)
          const chapters = content.chaptersBySubject[subject.code]
          const kpsOfSubject = content.knowledgePoints.filter((kp) => kp.subject === subject.code)
          const subjectProgress = summarizeProgress(
            kpsOfSubject.map((kp) => kp.id),
            statusOf,
          )

          return (
            // data-subject 让这一科内部的 subject-* 颜色变成该科的主题色
            <section key={subject.code} data-subject={subject.code}>
              <button
                type="button"
                aria-expanded={subjectOpen}
                onClick={() => setExpanded(subjectKey, !subjectOpen)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-left font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-subject dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                {chevron(subjectOpen)}
                <span className="h-4 w-1 shrink-0 rounded-full bg-subject" aria-hidden="true" />
                <span className="flex-1 truncate">{subject.name}</span>
                <span className="text-xs font-normal tabular-nums text-zinc-500 dark:text-zinc-400">
                  {subjectProgress.started}/{subjectProgress.total}
                </span>
              </button>

              {subjectOpen && (
                <ul className="mt-0.5 ml-[15px] space-y-0.5 border-l border-zinc-200 pl-2 dark:border-zinc-800">
                  {chapters.map((chapter, index) => {
                    const chapterKey = `chap:${chapter.id}`
                    const chapterOpen =
                      expanded[chapterKey] ?? (selected ? selected.chapterId === chapter.id : subjectOpen && index === 0)
                    const kps = content.kpsByChapter.get(chapter.id) ?? []
                    const progress = summarizeProgress(
                      kps.map((kp) => kp.id),
                      statusOf,
                    )

                    return (
                      <li key={chapter.id}>
                        <button
                          type="button"
                          aria-expanded={chapterOpen}
                          onClick={() => setExpanded(chapterKey, !chapterOpen)}
                          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                        >
                          {chevron(chapterOpen)}
                          <span className="flex-1 truncate">{chapter.name}</span>
                          <span
                            className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400"
                            title={`已学 ${progress.started} 个，共 ${progress.total} 个知识点，已掌握 ${progress.mastered} 个`}
                          >
                            {progress.started}/{progress.total}
                          </span>
                        </button>

                        {chapterOpen && (
                          <>
                            <ProgressBar
                              value={progress.started}
                              max={progress.total}
                              className="mx-2 mb-1.5 h-1"
                              label={`${chapter.name}学习进度`}
                            />
                            <ul className="mb-1.5 space-y-px">
                              {kps.map((kp) => {
                                const active = kp.id === selectedKpId
                                return (
                                  <li key={kp.id}>
                                    <Link
                                      to={kpPath(kp.id)}
                                      onClick={onNavigate}
                                      aria-current={active ? 'page' : undefined}
                                      title={kp.summary ? `${kp.id} ${kp.name}：${kp.summary}` : `${kp.id} ${kp.name}`}
                                      className={cn(
                                        'flex items-center gap-2 rounded-md py-1.5 pr-2 pl-7 transition-colors focus-visible:outline-2 focus-visible:outline-subject',
                                        active
                                          ? 'bg-subject-soft font-medium text-subject-strong'
                                          : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100',
                                      )}
                                    >
                                      <span className="flex-1 truncate">{kp.name}</span>
                                      <KpStatusDot status={statusOf(kp.id)} />
                                    </Link>
                                  </li>
                                )
                              })}
                            </ul>
                          </>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
      </div>

      <p className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1 px-2 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="flex items-center gap-1 whitespace-nowrap"><KpStatusDot status="not_started" />未开始</span>
        <span className="flex items-center gap-1 whitespace-nowrap"><KpStatusDot status="learning" />学习中</span>
        <span className="flex items-center gap-1 whitespace-nowrap"><KpStatusDot status="mastered" />已掌握</span>
        <span className="flex items-center gap-1 whitespace-nowrap"><KpStatusDot status="review" />需复习</span>
      </p>
    </nav>
  )
}
