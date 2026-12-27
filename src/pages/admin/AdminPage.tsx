import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Download, Flag, PencilLine, Play, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { builtinQuestionById } from '../../data/questions'
import { clearQuestionOverride, deleteErrorReport, deleteUserQuestion, useErrorReports, useQuestionBank, type QuestionBank } from '../../db/questions'
import { deleteUserPaper, useUserPapers } from '../../db/papers'
import { useExamResults } from '../../db/exams'
import { formatDateTime, todayKey } from '../../lib/time'
import { downloadJsonFile } from '../../lib/download'
import { summarizePaper } from '../../lib/exam'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { Button, buttonVariants } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageLoading } from '../../components/ui/Spinner'
import { QuestionMeta, stemExcerpt } from '../../components/question/QuestionView'
import { ImportPanel } from '../../components/admin/ImportPanel'
import { PaperImportPanel } from '../../components/admin/PaperImportPanel'

const TABS = [
  { value: 'import', label: '粘贴导入' },
  { value: 'papers', label: '试卷' },
  { value: 'mine', label: '我的题目' },
  { value: 'export', label: '导出' },
  { value: 'reports', label: '报错记录' },
] as const
type Tab = (typeof TABS)[number]['value']

/** 修改内置题目时可能改动的字段（与 QuestionForm 保持一致） */
const EDITABLE_FIELDS = ['subject', 'chapterId', 'knowledgePointIds', 'type', 'difficulty', 'year', 'stem', 'options', 'answer', 'subQuestions', 'analysis', 'score', 'verified', 'tags'] as const

const FIELD_LABELS: Record<string, string> = {
  subject: '科目',
  chapterId: '章',
  knowledgePointIds: '知识点',
  type: '题型',
  difficulty: '难度',
  year: '年份',
  stem: '题干',
  options: '选项',
  answer: '答案',
  subQuestions: '小问',
  analysis: '解析',
  score: '分值',
  verified: '校验状态',
  tags: '标签',
}

/** 需要两步确认的删除按钮：点一次变成"确认删除"，再点才真正删除 */
function ConfirmDelete({ onConfirm, label = '删除' }: { onConfirm: () => void; label?: string }) {
  const [arming, setArming] = useState(false)
  return arming ? (
    <span className="inline-flex items-center gap-1">
      <Button variant="danger" size="sm" onClick={onConfirm}>
        确认删除
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setArming(false)}>
        取消
      </Button>
    </span>
  ) : (
    <Button variant="ghost" size="sm" onClick={() => setArming(true)}>
      <Trash2 className="size-4" aria-hidden="true" />
      {label}
    </Button>
  )
}

function MyQuestions({ bank }: { bank: QuestionBank }) {
  const userQuestions = [...bank.userQuestions].sort((a, b) => b.id.localeCompare(a.id))
  const overrides = bank.overrides.map((o) => ({ override: o, base: builtinQuestionById.get(o.baseId), current: o.baseId ? bank.byId.get(o.baseId) : undefined }))

  return (
    <div className="space-y-5">
      <section aria-label="我导入或录入的题目">
        <h2 className="mb-2 flex items-center justify-between text-base font-semibold text-zinc-900 dark:text-zinc-100">
          我导入和录入的题目
          <span className="text-xs font-normal tabular-nums text-zinc-500 dark:text-zinc-400">{userQuestions.length} 题</span>
        </h2>
        {userQuestions.length === 0 ? (
          <Card>
            <EmptyState
              icon={Plus}
              title="还没有自己的题目"
              description="可以粘贴导入真题，或者手动录入学长的笔记题、习题册里的错题。"
              action={
                <Link to="/admin/new" className={buttonVariants('secondary')}>
                  手动录入
                </Link>
              }
            />
          </Card>
        ) : (
          <Card>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {userQuestions.map((record) => {
                const q = record.question
                return (
                  <li key={record.id} data-subject={q.subject} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <QuestionMeta question={q} />
                        <span className="font-mono text-xs text-zinc-400">{q.id}</span>
                      </div>
                      <Link to={`/questions/${encodeURIComponent(q.id)}`} className="mt-1 block line-clamp-2 text-sm text-zinc-800 hover:underline dark:text-zinc-200">
                        {stemExcerpt(q.stem, 100)}
                      </Link>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Link to={`/admin/edit/${encodeURIComponent(q.id)}`} className={buttonVariants('ghost', 'sm')}>
                        <PencilLine className="size-4" aria-hidden="true" />
                        编辑
                      </Link>
                      <ConfirmDelete onConfirm={() => void deleteUserQuestion(q.id)} />
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>
        )}
      </section>

      <section aria-label="对内置题目的修改">
        <h2 className="mb-2 flex items-center justify-between text-base font-semibold text-zinc-900 dark:text-zinc-100">
          对内置题目的修改
          <span className="text-xs font-normal tabular-nums text-zinc-500 dark:text-zinc-400">{overrides.length} 处</span>
        </h2>
        {overrides.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">没有修改过内置题目。在题目详情页点"编辑这道题"即可修改，原题会保留。</p>
        ) : (
          <Card>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {overrides.map(({ override, base, current }) => (
                <li key={override.baseId} data-subject={base?.subject} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs text-zinc-400">{override.baseId}</span>
                      {EDITABLE_FIELDS.filter((f) => f in override.patch).map((f) => (
                        <Badge key={f} tone="orange">
                          {FIELD_LABELS[f]}
                        </Badge>
                      ))}
                    </div>
                    <Link to={`/questions/${encodeURIComponent(override.baseId)}`} className="mt-1 block line-clamp-2 text-sm text-zinc-800 hover:underline dark:text-zinc-200">
                      {current ? stemExcerpt(current.stem, 100) : '题目已不存在'}
                    </Link>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Link to={`/admin/edit/${encodeURIComponent(override.baseId)}`} className={buttonVariants('ghost', 'sm')}>
                      <PencilLine className="size-4" aria-hidden="true" />
                      编辑
                    </Link>
                    <Button variant="ghost" size="sm" onClick={() => void clearQuestionOverride(override.baseId)}>
                      <RotateCcw className="size-4" aria-hidden="true" />
                      恢复原题
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  )
}

/** 我导入的试卷：题量与分值、模考次数；删除试卷不会删除题目 */
function MyPapers({ bank }: { bank: QuestionBank }) {
  const papers = useUserPapers()
  const results = useExamResults()
  if (!papers || !results) return <PageLoading />
  const sorted = [...papers].sort((a, b) => b.id.localeCompare(a.id))

  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
        我导入的试卷
        <span className="ml-2 text-xs font-normal tabular-nums text-zinc-500 dark:text-zinc-400">{sorted.length} 份</span>
      </h2>
      {sorted.length === 0 ? (
        <Card>
          <EmptyState
            icon={Plus}
            title="还没有导入试卷"
            description={'在上方"粘贴导入试卷"里，把真题的题目整理成 JSON 粘贴进去即可。'}
          />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {sorted.map((record) => {
              const paper = record.paper
              const summary = summarizePaper(paper, bank.byId)
              const history = results.filter((r) => r.paperId === paper.id)
              const best = history.reduce((max, r) => Math.max(max, r.totalScore), 0)
              return (
                <li key={paper.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/exam/${encodeURIComponent(paper.id)}`} className="font-medium text-zinc-900 hover:underline dark:text-zinc-100">
                        {paper.name}
                      </Link>
                      {paper.year ? <Badge tone="blue">{paper.year} 年真题</Badge> : <Badge tone="zinc">自建</Badge>}
                      <span className="font-mono text-xs text-zinc-400">{paper.id}</span>
                    </div>
                    <p className="mt-1 text-sm tabular-nums text-zinc-500 dark:text-zinc-400">
                      {summary.questions.length} 题 · 满分 {paper.totalScore} 分 · 限时 {paper.durationMinutes} 分钟
                      {summary.missing.length > 0 && ` · ${summary.missing.length} 题已删除`}
                      {history.length > 0 && ` · 已考 ${history.length} 次，最高 ${best} 分`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Link to={`/exam/${encodeURIComponent(paper.id)}`} className={buttonVariants('ghost', 'sm')}>
                      <Play className="size-4" aria-hidden="true" />
                      模考
                    </Link>
                    <ConfirmDelete
                      label="删除"
                      onConfirm={() => void deleteUserPaper(paper.id)}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      <p className="text-sm text-zinc-500 dark:text-zinc-400">删除试卷后，试卷里的题目仍会保留在"我的题目"里。</p>
    </div>
  )
}

function ExportPanel({ bank }: { bank: QuestionBank }) {
  const questions = bank.userQuestions.map((r) => r.question)
  const overrides = bank.overrides
  return (
    <div className="max-w-2xl space-y-4">
      <Card className="p-5">
        <h2 className="font-semibold text-zinc-900 dark:text-zinc-100">导出我的题目和修改</h2>
        <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          导出你导入、录入的题目（{questions.length} 题）以及对内置题目的修改（{overrides.length} 处），得到一个 JSON 文件。可以用"粘贴导入"重新导入，也可以分享给别人。
          内置的原创题不需要导出，它们随网站发布。
        </p>
        <Button
          className="mt-4"
          disabled={questions.length === 0 && overrides.length === 0}
          onClick={() =>
            downloadJsonFile(`kaoyan-408-questions-${todayKey()}.json`, {
              format: 'kaoyan-408-questions',
              version: 1,
              exportedAt: new Date().toISOString(),
              questions,
              overrides,
            })
          }
        >
          <Download className="size-4" aria-hidden="true" />
          导出 JSON
        </Button>
        <p className="mt-3 text-xs text-zinc-400 dark:text-zinc-500">全部学习数据（做题记录、掌握状态等）请在"设置 → 数据备份与恢复"里备份。</p>
      </Card>
    </div>
  )
}

function ReportsPanel({ bank }: { bank: QuestionBank }) {
  const reports = useErrorReports()
  if (!reports) return <PageLoading />
  return (
    <div className="max-w-2xl space-y-4">
      {reports.length === 0 ? (
        <Card>
          <EmptyState icon={Flag} title="没有报错记录" description={'在刷题或题目详情页点"报错"，可以记下题目或解析的问题，方便之后修改。'} />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {reports.map((report) => {
              const question = bank.byId.get(report.questionId)
              return (
                <li key={report.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/questions/${encodeURIComponent(report.questionId)}`}
                      data-subject={question?.subject}
                      className="line-clamp-2 text-sm font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                    >
                      {question ? stemExcerpt(question.stem, 100) : `题目 ${report.questionId}（已删除）`}
                    </Link>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700 dark:text-zinc-300">{report.reason}</p>
                    <p className="mt-1 text-xs tabular-nums text-zinc-400 dark:text-zinc-500">{formatDateTime(report.createdAt)}</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => void deleteErrorReport(report.id)} aria-label="删除这条报错记录">
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}

export default function AdminPage() {
  useDocumentTitle('内容管理')
  const bank = useQuestionBank()
  const userPapers = useUserPapers()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab')
  const tab: Tab = TABS.some((t) => t.value === requested) ? (requested as Tab) : 'import'

  if (!bank || !userPapers) return <PageLoading />

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">内容管理</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            题库共 {bank.questions.length} 题：原创 {bank.questions.filter((q) => q.source === 'original').length} · 真题{' '}
            {bank.questions.filter((q) => q.source === 'exam').length} · 我的 {bank.questions.filter((q) => q.source === 'user').length}
            <span className="mx-1.5 text-zinc-300 dark:text-zinc-700">|</span>试卷 {userPapers.length} 份
          </p>
        </div>
        <Link to="/admin/new" className={buttonVariants('accent', 'md')}>
          <Plus className="size-4" aria-hidden="true" />
          手动录入
        </Link>
      </header>

      <nav aria-label="内容管理分区" className="flex flex-wrap gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-current={tab === t.value ? 'page' : undefined}
            onClick={() => setParams(tab === t.value ? {} : { tab: t.value }, { replace: true })}
            className={`h-8 cursor-pointer rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-subject ${
              tab === t.value ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-950 dark:text-white' : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            {t.label}
            {t.value === 'mine' && <span className="ml-1.5 text-xs font-normal tabular-nums text-zinc-400">{bank.userQuestions.length + bank.overrides.length}</span>}
            {t.value === 'papers' && <span className="ml-1.5 text-xs font-normal tabular-nums text-zinc-400">{userPapers.length}</span>}
          </button>
        ))}
      </nav>

      {tab === 'import' && <ImportPanel bank={bank} onImported={() => undefined} />}
      {tab === 'papers' && (
        <div className="space-y-6">
          <PaperImportPanel bank={bank} onImported={() => undefined} />
          <MyPapers bank={bank} />
        </div>
      )}
      {tab === 'mine' && <MyQuestions bank={bank} />}
      {tab === 'export' && <ExportPanel bank={bank} />}
      {tab === 'reports' && <ReportsPanel bank={bank} />}
    </div>
  )
}
