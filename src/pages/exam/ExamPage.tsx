import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronRight, Play, Plus, Timer } from 'lucide-react'
import type { Paper, SubjectCode } from '../../data/types'
import { content } from '../../data/content'
import { SUBJECTS, subjectName } from '../../data/subjects'
import { useExamResults, examDraftPaperIds, loadExamDraft, saveExamDraft } from '../../db/exams'
import { usePapers, type PaperEntry } from '../../db/papers'
import { useQuestionBank } from '../../db/questions'
import { buildAdHocPaper, countAvailable, createExamDraft, remainingMs, summarizePaper, type ExamDraft } from '../../lib/exam'
import { accuracyPercent } from '../../lib/practice'
import { formatDateTime, formatDuration } from '../../lib/time'
import { newId } from '../../lib/id'
import { cn } from '../../lib/cn'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { Badge } from '../../components/ui/Badge'
import { Button, buttonVariants } from '../../components/ui/Button'
import { Card, CardBody, CardHeader, CardTitle } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageLoading } from '../../components/ui/Spinner'
import { FilterChip } from '../../components/practice/FilterChip'

const INPUT = 'h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100'

/** 一张试卷卡片：题量、分值、时长，历次成绩，以及开始 / 继续模考 */
function PaperCard({
  entry,
  bank,
  results,
  draft,
}: {
  entry: PaperEntry
  bank: NonNullable<ReturnType<typeof useQuestionBank>>
  results: ReturnType<typeof useExamResults>
  draft: ExamDraft | null
}) {
  const paper = entry.paper
  const summary = useMemo(() => summarizePaper(paper, bank.byId), [paper, bank])
  const history = (results ?? []).filter((r) => r.paperId === paper.id)
  const best = history.reduce((max, r) => Math.max(max, r.totalScore), 0)
  const total = summary.totalScore

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{paper.name}</h3>
            {paper.year ? <Badge tone="blue">{paper.year} 年真题</Badge> : entry.origin === 'builtin' ? <Badge tone="green">原创</Badge> : <Badge tone="zinc">自建</Badge>}
            {summary.missing.length > 0 && (
              <span title={summary.missing.join('、')}>
                <Badge tone="red">{summary.missing.length} 题缺失</Badge>
              </span>
            )}
          </div>
          <p className="mt-1 text-sm tabular-nums text-zinc-500 dark:text-zinc-400">
            {summary.questions.length} 题 · 满分 {total} 分 · 限时 {paper.durationMinutes} 分钟
            <span className="mx-1.5 text-zinc-300 dark:text-zinc-700">|</span>
            单选 {summary.byType.single_choice.count} 题 {summary.byType.single_choice.score} 分 · 综合 {summary.byType.comprehensive.count} 题{' '}
            {summary.byType.comprehensive.score} 分
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
            {Object.entries(summary.bySubject)
              .filter(([, s]) => s.count > 0)
              .map(([code, s]) => `${subjectName(code)} ${s.count} 题`)
              .join(' · ')}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          {draft ? (
            <Link to={`/exam/${encodeURIComponent(paper.id)}`} className={buttonVariants('accent')}>
              继续模考
              <span className="ml-1 tabular-nums opacity-80">{formatDuration(Math.max(0, Math.ceil(remainingMs(draft, Date.now()) / 1000)))}</span>
            </Link>
          ) : (
            <Link to={`/exam/${encodeURIComponent(paper.id)}`} className={buttonVariants('accent')}>
              <Play className="size-4" aria-hidden="true" />
              开始模考
            </Link>
          )}
          {history.length > 0 && <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">已考 {history.length} 次 · 最高 {best} 分</span>}
        </div>
      </div>

      {history.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-zinc-100 pt-3 text-sm dark:border-zinc-800">
          {history.slice(0, 3).map((r) => (
            <li key={r.id}>
              <Link
                to={`/exam/result/${encodeURIComponent(r.id)}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1 text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-subject dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <span className="tabular-nums text-zinc-500 dark:text-zinc-400">{formatDateTime(r.finishedAt)}</span>
                <span className="tabular-nums">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-50">{r.totalScore}</span>
                  <span className="text-zinc-500 dark:text-zinc-400"> / {total} 分</span>
                  {r.detail.status === 'grading' && (
                    <Badge tone="orange" className="ml-2">
                      待自评
                    </Badge>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** 快速组卷：从某一科（或某几章）随机抽题，组成一份只在本次使用的试卷 */
function QuickBuild({ bank, onStart }: { bank: NonNullable<ReturnType<typeof useQuestionBank>>; onStart: (draft: ExamDraft) => void }) {
  const [subject, setSubject] = useState<SubjectCode>('DS')
  const [chapters, setChapters] = useState<string[]>([])
  const [singleCount, setSingleCount] = useState(20)
  const [comprehensiveCount, setComprehensiveCount] = useState(2)
  const [minutes, setMinutes] = useState(60)
  const [notice, setNotice] = useState<string | null>(null)

  const chapterList = content.chapters.filter((c) => c.subject === subject)
  const available = countAvailable(bank.questions, subject, chapters)

  const start = () => {
    const { paper } = buildAdHocPaper(
      {
        name: `${subjectName(subject)}${chapters.length > 0 ? ' ' + chapters.map((id) => content.chapterById.get(id)?.name ?? id).join('、') : ''} 随机测验`,
        subject,
        chapterIds: chapters,
        singleCount: Math.max(0, singleCount),
        comprehensiveCount: Math.max(0, comprehensiveCount),
        durationMinutes: Math.min(600, Math.max(1, minutes)),
      },
      bank.questions,
    )
    if (!paper) {
      setNotice('这个范围内没有可用的题目，换一个科目或章试试。')
      return
    }
    const draft = { ...createExamDraft(paper), examId: newId('X') }
    saveExamDraft(draft)
    onStart(draft)
  }

  return (
    <Card className="p-4 sm:p-5">
      <CardHeader className="p-0 pb-1">
        <CardTitle>快速组卷</CardTitle>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">从题库里随机抽题，限时作答，交卷后判分。适合做章节测验。</span>
      </CardHeader>
      <CardBody className="space-y-4 p-0 pt-3">
        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">科目</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="科目">
            {SUBJECTS.map((s) => (
              <FilterChip key={s.code} active={subject === s.code} onClick={() => { setSubject(s.code); setChapters([]) }}>
                {s.name}
              </FilterChip>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
            章<span className="ml-2 text-xs font-normal text-zinc-500 dark:text-zinc-400">不选就是整科</span>
          </p>
          <div className="flex flex-wrap gap-2" data-subject={subject}>
            {chapterList.map((chapter) => (
              <FilterChip
                key={chapter.id}
                active={chapters.includes(chapter.id)}
                onClick={() => setChapters((list) => (list.includes(chapter.id) ? list.filter((id) => id !== chapter.id) : [...list, chapter.id]))}
              >
                {chapter.name}
              </FilterChip>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="text-sm text-zinc-700 dark:text-zinc-300">
            <span className="mb-1.5 block font-medium">单选题</span>
            <span className="flex items-center gap-2">
              <input type="number" min={0} max={100} value={singleCount} onChange={(e) => setSingleCount(Number(e.target.value))} className={INPUT} aria-label="单选题数量" />
              <span className="shrink-0 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">/ {available.single} 题</span>
            </span>
          </label>
          <label className="text-sm text-zinc-700 dark:text-zinc-300">
            <span className="mb-1.5 block font-medium">综合题</span>
            <span className="flex items-center gap-2">
              <input type="number" min={0} max={50} value={comprehensiveCount} onChange={(e) => setComprehensiveCount(Number(e.target.value))} className={INPUT} aria-label="综合题数量" />
              <span className="shrink-0 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">/ {available.comprehensive} 题</span>
            </span>
          </label>
          <label className="text-sm text-zinc-700 dark:text-zinc-300">
            <span className="mb-1.5 block font-medium">限时（分钟）</span>
            <input type="number" min={1} max={600} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={INPUT} />
          </label>
          <div className="flex items-end">
            <Button className="w-full" onClick={start}>
              <Play className="size-4" aria-hidden="true" />
              开始模考
            </Button>
          </div>
        </div>
        {notice && (
          <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
            {notice}
          </p>
        )}
      </CardBody>
    </Card>
  )
}

export default function ExamPage() {
  useDocumentTitle('真题模考')
  useStudyTimer(true)
  const navigate = useNavigate()
  const papers = usePapers()
  const bank = useQuestionBank()
  const results = useExamResults()
  // 进行中的模考存在本机 localStorage，不是响应式的：进入页面时读一次
  const [drafts] = useState<ExamDraft[]>(() => examDraftPaperIds().flatMap((id) => loadExamDraft(id) ?? []))

  if (!papers || !bank || !results) return <PageLoading />

  const draftOf = (paper: Paper) => drafts.find((d) => d.paperId === paper.id) ?? null
  const mine = papers.entries.filter((e) => e.origin === 'user')
  const builtin = papers.entries.filter((e) => e.origin === 'builtin')
  const latest = results.slice(0, 8)

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">真题模考</h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            限时作答，答题卡随时跳题，交卷后单选题自动判分，综合题对照参考答案自评，生成成绩报告。
            <span className="text-amber-700 dark:text-amber-400">真题试卷需要你在"内容管理 → 试卷"里导入，网站不内置任何真题。</span>
          </p>
        </div>
        <Link to="/admin?tab=papers" className={buttonVariants('secondary')}>
          <Plus className="size-4" aria-hidden="true" />
          导入真题试卷
        </Link>
      </header>

      <QuickBuild bank={bank} onStart={(draft) => navigate(`/exam/${encodeURIComponent(draft.paper.id)}`)} />

      <section aria-label="我的试卷">
        <h2 className="mb-2 flex items-center justify-between text-base font-semibold text-zinc-900 dark:text-zinc-100">
          我的试卷
          <span className="text-xs font-normal tabular-nums text-zinc-500 dark:text-zinc-400">{mine.length} 份</span>
        </h2>
        {mine.length === 0 ? (
          <Card>
            <EmptyState
              icon={Timer}
              title="还没有导入试卷"
              description="把真题的题目整理成 JSON 后粘贴导入，题目会进入题库，试卷会出现在这里。格式说明在导入页面里。"
              action={
                <Link to="/admin?tab=papers" className={buttonVariants('secondary')}>
                  去导入
                </Link>
              }
            />
          </Card>
        ) : (
          <div className="space-y-3">
            {mine.map((entry) => (
              <PaperCard key={entry.paper.id} entry={entry} bank={bank} results={results} draft={draftOf(entry.paper)} />
            ))}
          </div>
        )}
      </section>

      <section aria-label="内置试卷">
        <h2 className="mb-2 flex items-center justify-between text-base font-semibold text-zinc-900 dark:text-zinc-100">
          单元测验
          <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">原创题 · {builtin.length} 份</span>
        </h2>
        <div className="space-y-3">
          {builtin.map((entry) => (
            <PaperCard key={entry.paper.id} entry={entry} bank={bank} results={results} draft={draftOf(entry.paper)} />
          ))}
        </div>
      </section>

      <section aria-label="最近成绩">
        <h2 className="mb-2 text-base font-semibold text-zinc-900 dark:text-zinc-100">最近成绩</h2>
        {latest.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">还没有模考记录。</p>
        ) : (
          <Card>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {latest.map((r) => (
                <li key={r.id}>
                  <Link
                    to={`/exam/result/${encodeURIComponent(r.id)}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-subject dark:hover:bg-zinc-800/60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-zinc-900 dark:text-zinc-100">{r.paperName}</span>
                      <span className="block text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                        {formatDateTime(r.finishedAt)} · 用时 {formatDuration(r.durationSec)}
                      </span>
                    </span>
                    <span className="tabular-nums text-zinc-700 dark:text-zinc-300">
                      <span className={cn('font-semibold text-zinc-900 dark:text-zinc-50', r.detail.status === 'grading' && 'text-zinc-400')}>{r.totalScore}</span> 分
                      {r.detail.status === 'grading' ? (
                        <Badge tone="orange" className="ml-2">
                          待自评
                        </Badge>
                      ) : (
                        <span className="ml-2 text-xs text-zinc-500 dark:text-zinc-400">得分率 {accuracyPercent(r.totalScore, r.detail.paper.totalScore)}%</span>
                      )}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-zinc-400" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  )
}
