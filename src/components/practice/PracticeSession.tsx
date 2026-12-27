import { useEffect, useRef, useState } from 'react'
import { Check, Flag, Star, X } from 'lucide-react'
import type { AttemptRecord, SelfRating } from '../../db/schema'
import type { Question } from '../../data/types'
import { recordAttempt } from '../../db/attempts'
import { reportQuestionError } from '../../db/questions'
import { gradeChoice, gradeComprehensive, type PracticeFilter, type SessionOrder } from '../../lib/practice'
import { cn } from '../../lib/cn'
import { Button } from '../ui/Button'
import { ProgressBar } from '../ui/ProgressBar'
import { AnswerReveal, KpChips, OptionsBlock, QuestionStem, SubQuestionsBlock } from '../question/QuestionView'

/** 本组里一道题的作答结果 */
export interface SessionAnswer {
  questionId: string
  isCorrect: boolean
  score: number
  maxScore: number
  durationSec: number
}

/** 一组练习 */
export interface PracticeSessionData {
  questions: Question[]
  filter: PracticeFilter
  order: SessionOrder
  count: number | 'all'
  /** 这一组练习的分组 id，写在每条作答记录上 */
  groupId: string
  startedAt: number
  /** practice 普通刷题（缺省）；review 错题复习：答对会推进错题本的复习轮次 */
  mode?: 'practice' | 'review'
}

interface AttemptResult {
  isCorrect: boolean
  score: number
  maxScore: number
  durationSec: number
}

interface AttemptDetail {
  userAnswer: AttemptRecord['userAnswer']
  selfRating: AttemptRecord['selfRating']
}

/** 收藏按钮（刷题、题库共用） */
export function FavoriteButton({ active, onClick, withText = false }: { active: boolean; onClick: () => void; withText?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? '取消收藏' : '收藏'}
      title={active ? '取消收藏' : '收藏'}
      onClick={onClick}
      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-amber-500 focus-visible:outline-2 focus-visible:outline-subject dark:text-zinc-400 dark:hover:bg-zinc-800"
    >
      <Star className={cn('size-[18px]', active && 'fill-amber-400 text-amber-400')} aria-hidden="true" />
      {withText && '收藏'}
    </button>
  )
}

/** "题目或解析有误"：在当前页面里填写，不离开练习 */
export function ReportBox({ questionId, onClose }: { questionId: string; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [saved, setSaved] = useState(false)

  const submit = async () => {
    if (reason.trim() === '') return
    await reportQuestionError(questionId, reason)
    setSaved(true)
  }

  if (saved) {
    return (
      <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
        已记录，可在"内容管理 → 报错记录"里查看。
      </p>
    )
  }

  return (
    <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <label htmlFor="report-reason" className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
        题目或解析哪里有问题？
      </label>
      <textarea
        id="report-reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={2}
        placeholder="例如：答案应为 C；解析第三行的结论有误"
        className="mt-2 w-full resize-y rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-950"
      />
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>
          取消
        </Button>
        <Button size="sm" disabled={reason.trim() === ''} onClick={() => void submit()}>
          提交
        </Button>
      </div>
    </div>
  )
}

/**
 * 一道题的作答过程。
 * 单选题：选 → 提交 → 显示答案与解析。
 * 综合题：先自己作答 → 查看参考答案并给每一问自评（会 / 部分会 / 不会）→ 提交。
 * 每换一道题都会重新挂载（key 不同），所以状态不用手动重置。
 */
function AttemptCard({
  question,
  last,
  lastLabel,
  favorite,
  onToggleFavorite,
  onDone,
  onNext,
}: {
  question: Question
  last: boolean
  /** 最后一题做完后按钮上的文字 */
  lastLabel: string
  favorite: boolean
  onToggleFavorite: () => void
  onDone: (result: AttemptResult, detail: AttemptDetail) => void
  onNext: () => void
}) {
  const single = question.type === 'single_choice' ? question : null
  const comprehensive = question.type === 'comprehensive' ? question : null
  const [phase, setPhase] = useState<'answer' | 'rate' | 'done'>('answer')
  const [chosen, setChosen] = useState<string | null>(null)
  const [ratings, setRatings] = useState<Record<string, SelfRating>>({})
  const [result, setResult] = useState<AttemptResult | null>(null)
  const [reporting, setReporting] = useState(false)
  const startedAt = useRef(performance.now())

  // 综合题的自评得分；还有小问没评时为 null
  const grade = comprehensive ? gradeComprehensive(comprehensive, ratings) : null

  const elapsed = () => (performance.now() - startedAt.current) / 1000

  const submit = () => {
    if (single) {
      if (phase !== 'answer' || chosen === null) return
      const graded = gradeChoice(single, chosen)
      const next = { isCorrect: graded.isCorrect, score: graded.score, maxScore: single.score, durationSec: elapsed() }
      setResult(next)
      setPhase('done')
      onDone(next, { userAnswer: chosen, selfRating: null })
    } else if (comprehensive) {
      if (phase !== 'rate' || grade === null) return
      const values = Object.values(ratings)
      const selfRating: SelfRating = values.includes('unknown') ? 'unknown' : values.includes('partial') ? 'partial' : 'know'
      const next = { isCorrect: grade.passed, score: grade.score, maxScore: comprehensive.score, durationSec: elapsed() }
      setResult(next)
      setPhase('done')
      onDone(next, { userAnswer: { ...ratings }, selfRating })
    }
  }

  // 键盘：A–D 或 1–4 选择选项；Enter 提交 / 进入下一题（焦点在按钮上时交给按钮自己处理，避免触发两次）
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (!target || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return
      if (single && phase === 'answer') {
        const key = event.key.toUpperCase()
        const byLetter = key.length === 1 && key >= 'A' && key <= 'Z' ? single.options.find((o) => o.key === key) : undefined
        const byNumber = /^[1-9]$/.test(event.key) ? single.options[Number(event.key) - 1] : undefined
        const option = byLetter ?? byNumber
        if (option) {
          event.preventDefault()
          setChosen(option.key)
          return
        }
      }
      if (event.key === 'Enter' && target.tagName !== 'BUTTON') {
        event.preventDefault()
        if (phase === 'answer' && single && chosen !== null) submit()
        else if (phase === 'rate' && grade !== null) submit()
        else if (phase === 'done') onNext()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div>
      <QuestionStem
        question={question}
        actions={
          <>
            <FavoriteButton active={favorite} onClick={onToggleFavorite} />
            <button
              type="button"
              onClick={() => setReporting((v) => !v)}
              aria-expanded={reporting}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <Flag className="size-4" aria-hidden="true" />
              报错
            </button>
          </>
        }
      />
      <KpChips ids={question.knowledgePointIds} className="mt-3" newTab />

      <div className="mt-5">
        {single && <OptionsBlock question={single} chosen={chosen} revealed={phase === 'done'} onSelect={setChosen} />}
        {comprehensive && (
          <SubQuestionsBlock
            question={comprehensive}
            revealed={phase !== 'answer'}
            ratings={ratings}
            onRate={(label, rating) => setRatings((prev) => ({ ...prev, [label]: rating }))}
          />
        )}
      </div>

      {phase === 'answer' && (
        <div className="mt-6">
          {single ? (
            <Button disabled={chosen === null} onClick={submit}>
              提交答案
            </Button>
          ) : (
            <Button onClick={() => setPhase('rate')}>做完了吗？查看参考答案并自评</Button>
          )}
        </div>
      )}

      {phase === 'rate' && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <span className="text-sm text-zinc-600 tabular-nums dark:text-zinc-400" aria-live="polite">
            {grade === null ? '请给每一问选择你的掌握情况' : `自评得分 ${grade} / ${question.score} 分`}
          </span>
          <Button disabled={grade === null} onClick={submit}>
            提交自评
          </Button>
        </div>
      )}

      {phase === 'done' && result && (
        <div className="mt-6 space-y-4">
          <AnswerReveal
            question={question}
            tone={single ? (result.isCorrect ? 'correct' : 'wrong') : 'neutral'}
            title={
              single ? (
                <span className="inline-flex items-center gap-1.5">
                  {result.isCorrect ? <Check className="size-4" aria-hidden="true" /> : <X className="size-4" aria-hidden="true" />}
                  {result.isCorrect ? '回答正确' : '回答错误'}
                </span>
              ) : (
                `自评 ${result.score} / ${result.maxScore} 分`
              )
            }
          />
          <div className="flex justify-end">
            <Button onClick={onNext}>{last ? lastLabel : '下一题'}</Button>
          </div>
        </div>
      )}

      {reporting && <ReportBox questionId={question.id} onClose={() => setReporting(false)} />}
    </div>
  )
}

/** 一组练习：顶部进度，下面是当前题目 */
export function PracticeSession({
  session,
  favorites,
  onToggleFavorite,
  onFinish,
  onQuit,
}: {
  session: PracticeSessionData
  favorites: ReadonlySet<string>
  onToggleFavorite: (questionId: string) => void
  onFinish: (answers: SessionAnswer[]) => void
  onQuit: () => void
}) {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<SessionAnswer[]>([])
  const total = session.questions.length
  const question = session.questions[index]
  const correct = answers.filter((a) => a.isCorrect).length
  const reviewing = session.mode === 'review'

  if (!question) return null

  const handleDone = (q: Question, result: AttemptResult, detail: AttemptDetail) => {
    setAnswers((list) => [...list, { questionId: q.id, ...result }])
    // 写入作答记录并更新知识点掌握度与错题本的复习计划；失败不影响继续做题
    void recordAttempt({
      questionId: q.id,
      userAnswer: detail.userAnswer,
      isCorrect: result.isCorrect,
      selfRating: detail.selfRating,
      score: result.score,
      maxScore: result.maxScore,
      durationSec: result.durationSec,
      mode: session.mode ?? 'practice',
      sessionGroupId: session.groupId,
      knowledgePointIds: q.knowledgePointIds,
    }).catch(() => undefined)
  }

  const next = () => {
    if (index + 1 >= total) onFinish(answers)
    else setIndex(index + 1)
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-zinc-200 bg-white px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
            第 {index + 1} / {total} 题{reviewing && <span className="ml-2 font-normal text-zinc-500 dark:text-zinc-400">错题复习</span>}
          </p>
          <p className="text-zinc-500 tabular-nums dark:text-zinc-400" aria-live="polite">
            已答 {answers.length} · 做对 {correct}
          </p>
          <Button variant="ghost" size="sm" onClick={() => (answers.length === 0 ? onQuit() : onFinish(answers))}>
            {reviewing ? '结束复习' : '结束练习'}
          </Button>
        </div>
        <ProgressBar className="mt-2" value={index} max={total} label={reviewing ? '复习进度' : '本组进度'} />
      </div>

      <div
        key={question.id}
        data-subject={question.subject}
        className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <AttemptCard
          question={question}
          last={index + 1 >= total}
          lastLabel={reviewing ? '查看复习小结' : '查看本组小结'}
          favorite={favorites.has(question.id)}
          onToggleFavorite={() => onToggleFavorite(question.id)}
          onDone={(result, detail) => handleDone(question, result, detail)}
          onNext={next}
        />
      </div>

      <p className="text-center text-xs text-zinc-400 dark:text-zinc-500">键盘：A–D 或 1–4 选择选项，Enter 提交、进入下一题</p>
    </div>
  )
}
