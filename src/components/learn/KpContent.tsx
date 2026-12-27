import { lazy, Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, ArrowRight, FileText, Menu, PencilLine } from 'lucide-react'
import type { KnowledgePoint } from '../../data/types'
import { content, hasKpContent, loadKpContent } from '../../data/content'
import { subjectName } from '../../data/subjects'
import { markKpStudied } from '../../db/kpStatus'
import { updateSettings } from '../../db/settings'
import { useQuestionBank } from '../../db/questions'
import { extractToc, type TocItem } from '../../lib/markdown'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { useUiStore } from '../../store/ui'
import { cn } from '../../lib/cn'
import { SubjectBadge } from '../subject/SubjectBadge'
import { ImportanceBadge } from '../ui/Badge'
import { buttonVariants } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Spinner } from '../ui/Spinner'
import { KpStatusControl } from './KpStatusControl'

// Markdown 渲染器连同 KaTeX 体积较大，用到时再加载；等待期间标题和目录已经可以操作
const MarkdownRenderer = lazy(() =>
  import('../md/MarkdownRenderer').then((m) => ({ default: m.MarkdownRenderer })),
)

/** 按需加载讲解正文：undefined = 加载中，null = 尚未编写 */
function useKpMarkdown(kpId: string): string | null | undefined {
  const [markdown, setMarkdown] = useState<string | null | undefined>(() => (hasKpContent(kpId) ? undefined : null))

  useEffect(() => {
    let cancelled = false
    setMarkdown(undefined)
    loadKpContent(kpId).then((text) => {
      if (!cancelled) setMarkdown(text)
    })
    return () => {
      cancelled = true
    }
  }, [kpId])

  return markdown
}

/** 本页目录（宽屏时显示在右侧） */
function KpToc({ items }: { items: TocItem[] }) {
  return (
    <nav aria-label="本页目录" className="text-sm">
      <p className="mb-2 px-3 text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">本页目录</p>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className="-ml-px block border-l-2 border-transparent py-1 pr-2 pl-3 leading-snug text-zinc-600 transition-colors hover:border-subject hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function PagerLink({ kp, direction }: { kp: KnowledgePoint | null; direction: 'prev' | 'next' }) {
  const isPrev = direction === 'prev'
  // 没有上一篇时保留占位，让"下一篇"仍然靠右
  if (!kp) return <span className="hidden sm:block" aria-hidden="true" />

  return (
    <Link
      to={`/learn/${kp.id}`}
      data-subject={kp.subject}
      aria-label={`${isPrev ? '上一篇' : '下一篇'}：${kp.name}`}
      className="group flex min-w-0 flex-col gap-0.5 rounded-xl border border-zinc-200 bg-white p-3.5 transition-colors hover:border-subject/60 hover:bg-subject-soft/60 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
    >
      <span
        className={cn(
          'flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400',
          isPrev ? 'text-left' : 'justify-end',
        )}
      >
        {isPrev && <ArrowLeft className="size-3.5" aria-hidden="true" />}
        <span>{isPrev ? '上一篇' : '下一篇'}</span>
        {!isPrev && <ArrowRight className="size-3.5" aria-hidden="true" />}
      </span>
      <span
        className={cn(
          'truncate text-sm font-medium text-zinc-900 group-hover:text-subject-strong dark:text-zinc-100',
          isPrev ? 'text-left' : 'text-right',
        )}
      >
        {kp.name}
      </span>
    </Link>
  )
}

/** 知识点内容页：标题与标签、掌握状态、讲解正文、上一篇/下一篇 */
export function KpContent({ kp }: { kp: KnowledgePoint }) {
  const chapter = content.chapterById.get(kp.chapterId)
  const neighbors = content.neighbors.get(kp.id) ?? { prev: null, next: null }
  const markdown = useKpMarkdown(kp.id)
  const [toc, setToc] = useState<TocItem[]>([])
  const setMobileTreeOpen = useUiStore((s) => s.setMobileTreeOpen)

  useDocumentTitle(kp.name)
  // 阅读时间计入学习时长（只统计页面可见的时间）
  useStudyTimer(true)
  // 题库里与这个知识点相关的题目数
  const bank = useQuestionBank()
  const questionCount = bank ? bank.questions.filter((q) => q.knowledgePointIds.includes(kp.id)).length : 0

  useEffect(() => {
    // 记住上次读到的位置；首次阅读时状态自动变为"学习中"
    void markKpStudied(kp.id)
    void updateSettings({ lastKpId: kp.id })
    window.scrollTo({ top: 0 })
  }, [kp.id])

  useEffect(() => {
    setToc(typeof markdown === 'string' ? extractToc(markdown, 2) : [])
  }, [markdown])

  return (
    <div data-subject={kp.subject} className="min-w-0">
      <button
        type="button"
        onClick={() => setMobileTreeOpen(true)}
        className="mb-4 inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-800 lg:hidden dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
      >
        <Menu className="size-4" aria-hidden="true" />
        知识体系目录
      </button>

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_11rem] xl:gap-8">
        <article className="min-w-0">
          <header className="mb-6">
            <nav aria-label="面包屑" className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              <Link to="/learn" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                知识体系
              </Link>
              <span aria-hidden="true">/</span>
              <span>{subjectName(kp.subject)}</span>
              <span aria-hidden="true">/</span>
              <span>{chapter?.name ?? kp.chapterId}</span>
            </nav>

            <div className="flex flex-wrap items-center gap-2">
              <SubjectBadge code={kp.subject} />
              <ImportanceBadge importance={kp.importance} />
              <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">{kp.id}</span>
            </div>

            <h1 className="mt-3 text-2xl leading-tight font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">{kp.name}</h1>
            {kp.summary && (
              <p className="mt-2 text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-400">{kp.summary}</p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <KpStatusControl kpId={kp.id} />
              <Link
                to={`/practice?kp=${encodeURIComponent(kp.id)}`}
                className={buttonVariants('secondary', 'sm')}
                title="练习与这个知识点相关的题目"
              >
                <PencilLine className="size-4" aria-hidden="true" />
                相关题目
                <span className="tabular-nums text-zinc-500 dark:text-zinc-400">{questionCount}</span>
              </Link>
            </div>
          </header>

          {markdown === undefined ? (
            <div className="flex justify-center py-16">
              <Spinner label="正在加载讲解…" />
            </div>
          ) : markdown === null ? (
            <EmptyState
              icon={FileText}
              title="这篇讲解还在编写中"
              description="这个知识点的正文尚未完成，会按科目分批补全。你可以先标记掌握状态，或从目录切换到其他知识点。"
              action={
                <Link to="/learn" className={buttonVariants('secondary')}>
                  返回知识体系
                </Link>
              }
            />
          ) : (
            <div className="prose prose-zinc max-w-none prose-p:leading-[1.85] prose-headings:font-semibold dark:prose-invert">
              <Suspense fallback={<Spinner label="正在准备渲染器…" />}>
                <MarkdownRenderer>{markdown}</MarkdownRenderer>
              </Suspense>
            </div>
          )}

          <footer className="mt-12 grid gap-3 border-t border-zinc-200 pt-6 sm:grid-cols-2 dark:border-zinc-800">
            <PagerLink kp={content.kpById.get(neighbors.prev ?? '') ?? null} direction="prev" />
            <PagerLink kp={content.kpById.get(neighbors.next ?? '') ?? null} direction="next" />
          </footer>
        </article>

        {toc.length > 0 && (
          <aside className="sticky top-8 hidden max-h-[calc(100dvh-4rem)] overflow-y-auto xl:block">
            <KpToc items={toc} />
          </aside>
        )}
      </div>
    </div>
  )
}
