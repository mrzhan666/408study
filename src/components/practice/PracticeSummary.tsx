import { Link } from 'react-router'
import { Check, RotateCcw, X } from 'lucide-react'
import type { Question } from '../../data/types'
import { accuracyPercent, TYPE_LABELS } from '../../lib/practice'
import { formatDuration } from '../../lib/time'
import { Button } from '../ui/Button'
import { Card, CardBody, CardHeader, CardTitle } from '../ui/Card'
import { stemExcerpt } from '../question/QuestionView'
import type { PracticeSessionData, SessionAnswer } from './PracticeSession'

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-zinc-50 px-2 py-3 dark:bg-zinc-800/60">
      <dt className="text-xs text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{value}</dd>
    </div>
  )
}

/** 一组练习结束后的小结：正确率、用时、逐题情况，以及重做错题 */
export function PracticeSummary({
  session,
  answers,
  onRetryWrong,
  onAgain,
  onBack,
}: {
  session: PracticeSessionData
  answers: SessionAnswer[]
  onRetryWrong: () => void
  onAgain: () => void
  onBack: () => void
}) {
  const total = answers.length
  const correct = answers.filter((a) => a.isCorrect).length
  const wrongQuestions: Question[] = answers
    .filter((a) => !a.isCorrect)
    .flatMap((a) => session.questions.filter((q) => q.id === a.questionId))
  const seconds = Math.round(answers.reduce((sum, a) => sum + a.durationSec, 0))

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card>
        <CardBody className="px-6 py-8 text-center">
          <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">
            {total > 0 && total === session.questions.length ? '本组练习完成' : '练习已结束'}
          </p>
          {total > 0 ? (
            <>
              <p className="mt-2 text-6xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {accuracyPercent(correct, total)}
                <span className="ml-1 text-2xl font-medium text-zinc-500 dark:text-zinc-400">%</span>
              </p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">正确率</p>
              <dl className="mt-6 grid grid-cols-3 gap-2 text-sm">
                <Stat label="答题" value={`${total} 题`} />
                <Stat label="做对" value={`${correct} 题`} />
                <Stat label="用时" value={formatDuration(seconds)} />
              </dl>
            </>
          ) : (
            <p className="mt-2 text-lg text-zinc-600 dark:text-zinc-400">这一组还没有作答。</p>
          )}

          <div className="mt-7 flex flex-wrap justify-center gap-2">
            {wrongQuestions.length > 0 && (
              <Button onClick={onRetryWrong}>
                <RotateCcw className="size-4" aria-hidden="true" />
                重做本组错题（{wrongQuestions.length}）
              </Button>
            )}
            <Button variant={wrongQuestions.length > 0 ? 'secondary' : 'primary'} onClick={onAgain}>
              再来一组
            </Button>
            <Button variant="ghost" onClick={onBack}>
              返回设置
            </Button>
          </div>
        </CardBody>
      </Card>

      {total > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>本组答题情况</CardTitle>
          </CardHeader>
          <ul className="divide-y divide-zinc-100 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {answers.flatMap((answer, index) => {
              const question = session.questions.find((q) => q.id === answer.questionId)
              if (!question) return []
              return [
                <li key={`${answer.questionId}-${index}`}>
                  <Link
                    to={`/questions/${question.id}`}
                    data-subject={question.subject}
                    className="flex items-start gap-3 px-5 py-3 text-sm transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-subject dark:hover:bg-zinc-800/60"
                  >
                    {answer.isCorrect ? (
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="做对" />
                    ) : (
                      <X className="mt-0.5 size-4 shrink-0 text-red-500 dark:text-red-400" aria-label="做错" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-medium text-zinc-900 dark:text-zinc-100">{stemExcerpt(question.stem, 70)}</span>
                      <span className="mt-0.5 block text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                        {TYPE_LABELS[question.type]} · {answer.score} / {answer.maxScore} 分 · 用时 {formatDuration(answer.durationSec)}
                      </span>
                    </span>
                  </Link>
                </li>,
              ]
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}
