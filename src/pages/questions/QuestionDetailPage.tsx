import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { BookX, Flag, History, PencilLine } from 'lucide-react'
import type { ComprehensiveQuestion, SingleChoiceQuestion } from '../../data/types'
import { content } from '../../data/content'
import { builtinQuestionById } from '../../data/questions'
import { useAttempts } from '../../db/attempts'
import { clearQuestionOverride, toggleFavorite, useFavoriteIds, useQuestionBank } from '../../db/questions'
import { formatDateTime } from '../../lib/time'
import { accuracyPercent, sourceLabel, TYPE_LABELS } from '../../lib/practice'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { Button, buttonVariants } from '../../components/ui/Button'
import { Card, CardBody, CardHeader, CardTitle } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageLoading } from '../../components/ui/Spinner'
import { FavoriteButton, ReportBox } from '../../components/practice/PracticeSession'
import { AnswerReveal, KpChips, OptionsBlock, QuestionStem, SubQuestionsBlock } from '../../components/question/QuestionView'

const MODE_LABELS = { practice: '练习', exam: '模考', review: '复习' } as const

export default function QuestionDetailPage() {
  const { id = '' } = useParams()
  const bank = useQuestionBank()
  const attempts = useAttempts()
  const favorites = useFavoriteIds()
  const [reporting, setReporting] = useState(false)
  const [reverted, setReverted] = useState(false)

  const question = bank?.byId.get(id)
  useDocumentTitle(question ? `${TYPE_LABELS[question.type]} ${question.id}` : '题目')

  if (!bank || !attempts || !favorites) return <PageLoading />

  if (!question) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={BookX}
          title="题目不存在"
          description="它可能已被删除，或者链接有误。"
          action={
            <Link to="/questions" className={buttonVariants('secondary')}>
              返回题库
            </Link>
          }
        />
      </div>
    )
  }

  const single: SingleChoiceQuestion | null = question.type === 'single_choice' ? question : null
  const comprehensive: ComprehensiveQuestion | null = question.type === 'comprehensive' ? question : null
  const isBuiltin = builtinQuestionById.has(question.id)
  const isUser = bank.userQuestions.some((r) => r.id === question.id)
  const isOverridden = bank.overrides.some((o) => o.baseId === question.id)
  const history = attempts
    .filter((a) => a.questionId === question.id)
    .sort((a, b) => b.attemptedAt - a.attemptedAt)
  const correct = history.filter((a) => a.isCorrect).length
  const practiceTarget = question.knowledgePointIds[0]

  return (
    <div data-subject={question.subject} className="mx-auto max-w-3xl space-y-4">
      <nav aria-label="面包屑" className="flex flex-wrap items-center gap-1.5 text-sm text-zinc-500 dark:text-zinc-400">
        <Link to="/questions" className="hover:text-zinc-900 dark:hover:text-zinc-100">
          题库
        </Link>
        <span aria-hidden="true">/</span>
        <span>{question.id}</span>
      </nav>

      <Card className="p-4 sm:p-6">
        <QuestionStem question={question} actions={<FavoriteButton active={favorites.has(question.id)} onClick={() => void toggleFavorite(question.id)} />} />
        <KpChips ids={question.knowledgePointIds} className="mt-3" />

        <div className="mt-5">
          {single && <OptionsBlock question={single} chosen={single.answer} revealed disabled />}
          {comprehensive && <SubQuestionsBlock question={comprehensive} revealed />}
        </div>

        <AnswerReveal className="mt-6" question={question} title="答案与解析" />

        {isOverridden && (
          <p className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
            这是一道内置题目，你修改过它的内容。
            {!reverted && (
              <button
                type="button"
                className="cursor-pointer font-medium underline underline-offset-2 hover:text-amber-600 focus-visible:outline-2 focus-visible:outline-amber-600 dark:hover:text-amber-200"
                onClick={() => {
                  void clearQuestionOverride(question.id)
                  setReverted(true)
                }}
              >
                恢复原题
              </button>
            )}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">{sourceLabel(question.source, question.year)}</span>
          {(isBuiltin || isUser) && (
            <Link to={`/admin/edit/${encodeURIComponent(question.id)}`} className={buttonVariants('secondary', 'sm', 'ml-auto')}>
              <PencilLine className="size-4" aria-hidden="true" />
              编辑这道题
            </Link>
          )}
          <Button variant="secondary" size="sm" onClick={() => setReporting((v) => !v)} aria-expanded={reporting}>
            <Flag className="size-4" aria-hidden="true" />
            报错
          </Button>
        </div>
        {reporting && <ReportBox questionId={question.id} onClose={() => setReporting(false)} />}
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <History className="size-4 text-zinc-400" aria-hidden="true" />
            作答记录
          </CardTitle>
          <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
            {history.length === 0 ? '还没做过' : `做过 ${history.length} 次 · 做对 ${correct} 次`}
            {history.length > 0 && accuracyPercent(correct, history.length) !== null ? ` · ${accuracyPercent(correct, history.length)}%` : ''}
          </span>
        </CardHeader>
        {history.length === 0 ? (
          <CardBody className="pt-3 text-sm text-zinc-500 dark:text-zinc-400">
            {practiceTarget ? (
              <>
                可以
                <Link
                  to={`/practice?kp=${encodeURIComponent(practiceTarget)}`}
                  data-subject={question.subject}
                  className="mx-1 font-medium text-subject-strong underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-subject"
                >
                  练习"{content.kpById.get(practiceTarget)?.name ?? practiceTarget}"的相关题目
                </Link>
                来检验一下。
              </>
            ) : (
              '在刷题页可以练习相关知识点。'
            )}
          </CardBody>
        ) : (
          <ul className="divide-y divide-zinc-100 border-t border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
            {history.slice(0, 20).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5">
                <span className={a.isCorrect ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'font-medium text-red-500 dark:text-red-400'}>
                  {a.isCorrect ? '做对' : '做错'}
                </span>
                {typeof a.score === 'number' && (
                  <span className="tabular-nums text-zinc-700 dark:text-zinc-300">
                    {a.score}
                    {a.maxScore ? ` / ${a.maxScore}` : ''} 分
                  </span>
                )}
                <span className="text-zinc-500 dark:text-zinc-400">{MODE_LABELS[a.mode]}</span>
                <span className="ml-auto text-xs tabular-nums text-zinc-400 dark:text-zinc-500">{formatDateTime(a.attemptedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
