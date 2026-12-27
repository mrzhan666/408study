import { useMemo, useState, type ReactNode } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { content } from '../../data/content'
import { SUBJECTS } from '../../data/subjects'
import type { ComprehensiveQuestion, Difficulty, Question, QuestionSource, QuestionType, SingleChoiceQuestion, SubQuestion } from '../../data/types'
import { clearQuestionOverride, saveQuestionOverride, saveUserQuestion } from '../../db/questions'
import { DIFFICULTY_LABELS, generateQuestionId } from '../../lib/practice'
import { validateQuestion, type QuestionRefContext } from '../../data/validate'
import { Button } from '../ui/Button'
import { SegmentedControl } from '../ui/SegmentedControl'
import { Markdown } from '../md/Markdown'
import { QuestionMeta } from '../question/QuestionView'

type Draft = Record<string, unknown>

const inputClass =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100'
const labelClass = 'mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300'

const refContext: QuestionRefContext = {
  chapterSubject: (id) => content.chapterById.get(id)?.subject,
  kpSubject: (id) => content.kpById.get(id)?.subject,
}

/** 新题的空白草稿 */
function blankDraft(id: string, type: QuestionType): Draft {
  return {
    id,
    type,
    subject: 'DS',
    chapterId: content.chaptersBySubject.DS[0]?.id ?? '',
    knowledgePointIds: [],
    difficulty: 3,
    source: 'user',
    year: null,
    stem: '',
    options: [
      { key: 'A', text: '' },
      { key: 'B', text: '' },
      { key: 'C', text: '' },
      { key: 'D', text: '' },
    ],
    answer: 'A',
    subQuestions: [
      { label: '（1）', stem: '', score: 5, answer: '', rubric: [] },
      { label: '（2）', stem: '', score: 5, answer: '', rubric: [] },
    ],
    analysis: '',
    score: 2,
    verified: true,
    tags: [],
  }
}

/** 编辑内置题目时允许改动的字段 */
const EDITABLE_FIELDS = [
  'subject',
  'chapterId',
  'knowledgePointIds',
  'type',
  'difficulty',
  'year',
  'stem',
  'options',
  'answer',
  'subQuestions',
  'analysis',
  'score',
  'verified',
  'tags',
] as const

/** 只记录改动过的字段 */
function diffPatch(base: Question, next: Question): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  const a = base as unknown as Record<string, unknown>
  const b = next as unknown as Record<string, unknown>
  for (const field of EDITABLE_FIELDS) {
    if (JSON.stringify(a[field]) !== JSON.stringify(b[field])) patch[field] = b[field]
  }
  return patch
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">{hint}</p>}
    </div>
  )
}

/** 综合题的小问编辑器 */
function SubQuestionEditor({
  sub,
  index,
  onChange,
  onRemove,
  canRemove,
}: {
  sub: SubQuestion
  index: number
  onChange: (next: SubQuestion) => void
  onRemove: () => void
  canRemove: boolean
}) {
  return (
    <fieldset className="space-y-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
      <legend className="px-1 text-sm font-medium text-zinc-700 dark:text-zinc-300">第 {index + 1} 问</legend>
      <div className="flex gap-2">
        <input aria-label="小问序号" value={sub.label} onChange={(e) => onChange({ ...sub, label: e.target.value })} placeholder="（1）" className={`${inputClass} w-20`} />
        <input
          aria-label="小问分值"
          type="number"
          min={1}
          value={sub.score}
          onChange={(e) => onChange({ ...sub, score: Number(e.target.value) })}
          className={`${inputClass} w-24`}
        />
        <Button variant="ghost" size="sm" disabled={!canRemove} onClick={onRemove} aria-label={`删除第 ${index + 1} 问`}>
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <textarea aria-label="小问题干" rows={2} value={sub.stem} onChange={(e) => onChange({ ...sub, stem: e.target.value })} placeholder="小问题干" className={`${inputClass} resize-y`} />
      <textarea aria-label="参考答案" rows={3} value={sub.answer} onChange={(e) => onChange({ ...sub, answer: e.target.value })} placeholder="参考答案（支持 Markdown、代码块）" className={`${inputClass} resize-y`} />
      <textarea
        aria-label="评分要点"
        rows={2}
        value={sub.rubric.join('\n')}
        onChange={(e) => onChange({ ...sub, rubric: e.target.value.split('\n').filter((line) => line.trim() !== '') })}
        placeholder={'评分要点，每行一条，如：指出时间复杂度为 O(n)（2 分）'}
        className={`${inputClass} resize-y`}
      />
    </fieldset>
  )
}

/**
 * 题目录入 / 编辑表单，右侧实时预览。
 * - 新增：保存为用户题目（真题或手动录入）。
 * - 编辑用户题目：直接覆盖。
 * - 编辑内置题目：只保存改动过的字段（questionOverrides），原题不变，可随时恢复。
 */
export function QuestionForm({
  initial,
  builtinBase,
  onSaved,
  onCancel,
}: {
  /** 编辑时的原题；新增时为 null */
  initial: Question | null
  /** 编辑的是内置题目时为原题；否则为 null */
  builtinBase: Question | null
  onSaved: (question: Question) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState<Draft>(() => (initial ? (JSON.parse(JSON.stringify(initial)) as Draft) : blankDraft(generateQuestionId(), 'single_choice')))
  const [showErrors, setShowErrors] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const set = (patch: Draft) => {
    setDraft((d) => ({ ...d, ...patch }))
    setSaveError(null)
  }
  const type = draft.type as QuestionType
  const subject = draft.subject as (typeof SUBJECTS)[number]['code']
  const chapters = content.chaptersBySubject[subject] ?? []
  const kps = content.kpsByChapter.get(String(draft.chapterId ?? '')) ?? []

  const { question, errors } = useMemo(() => validateQuestion(draft, refContext), [draft])
  const preview = useMemo(() => question ?? ({ ...blankDraft('preview', type), ...draft } as unknown as Question), [question, draft, type])
  const subTotal = Array.isArray(draft.subQuestions)
    ? (draft.subQuestions as SubQuestion[]).reduce((sum, sub) => sum + (Number(sub.score) || 0), 0)
    : 0

  const changeType = (next: QuestionType) => set({ ...blankDraft(String(draft.id), next), subject, chapterId: draft.chapterId, knowledgePointIds: draft.knowledgePointIds })
  const changeSubject = (code: (typeof SUBJECTS)[number]['code']) => {
    const chapterId = content.chaptersBySubject[code][0]?.id ?? ''
    set({ subject: code, chapterId, knowledgePointIds: [] })
  }

  const save = async () => {
    setShowErrors(true)
    setSaveError(null)
    if (!question) return
    setSaving(true)
    try {
      if (builtinBase) {
        const patch = diffPatch(builtinBase, question)
        if (Object.keys(patch).length === 0) onSaved(builtinBase)
        else {
          await saveQuestionOverride(builtinBase.id, patch)
          onSaved(question)
        }
        return
      }
      // 用户题目只能是真题或手动录入的；粘贴进来的"原创"来源也按手动录入处理
      const toSave: Question = question.source === 'original' ? { ...question, source: 'user' } : question
      await saveUserQuestion(toSave)
      onSaved(toSave)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const options = Array.isArray(draft.options) ? (draft.options as { key: string; text: string }[]) : []

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
      <div className="space-y-5">
        {builtinBase && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
            这是内置题目。保存后只记录你改动的内容，原题保留，随时可以恢复。
            <button
              type="button"
              className="ml-2 cursor-pointer underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-amber-600"
              onClick={() => {
                void clearQuestionOverride(builtinBase.id)
                onSaved(builtinBase)
              }}
            >
              放弃修改、恢复原题
            </button>
          </p>
        )}

        <div className="space-y-5 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="题型">
              <SegmentedControl
                ariaLabel="题型"
                options={[
                  { value: 'single_choice', label: '单选题' },
                  { value: 'comprehensive', label: '综合题' },
                ]}
                value={type}
                onChange={changeType}
              />
            </Field>
            <Field label="科目">
              <select aria-label="科目" value={subject} onChange={(e) => changeSubject(e.target.value as (typeof SUBJECTS)[number]['code'])} className={inputClass}>
                {SUBJECTS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="章">
              <select aria-label="章" value={String(draft.chapterId ?? '')} onChange={(e) => set({ chapterId: e.target.value, knowledgePointIds: [] })} className={inputClass}>
                {chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="难度">
              <select aria-label="难度" value={String(draft.difficulty ?? '')} onChange={(e) => set({ difficulty: Number(e.target.value) as Difficulty })} className={inputClass}>
                {([1, 2, 3, 4, 5] as const).map((d) => (
                  <option key={d} value={d}>
                    {d} · {DIFFICULTY_LABELS[d]}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="关联知识点" hint="至少选一个，做题结果会影响这些知识点的掌握度">
            <div className="flex flex-wrap gap-2">
              {kps.map((kp) => {
                const ids = Array.isArray(draft.knowledgePointIds) ? (draft.knowledgePointIds as string[]) : []
                const active = ids.includes(kp.id)
                return (
                  <button
                    key={kp.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      set({ knowledgePointIds: active ? ids.filter((x) => x !== kp.id) : [...ids, kp.id] })
                    }
                    className={`h-8 cursor-pointer rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-subject ${
                      active
                        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                        : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {kp.name}
                  </button>
                )
              })}
            </div>
          </Field>

          {!builtinBase && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="来源">
                <SegmentedControl<QuestionSource>
                  ariaLabel="来源"
                  options={[
                    { value: 'user', label: '手动录入' },
                    { value: 'exam', label: '真题' },
                  ]}
                  value={(draft.source as QuestionSource) === 'exam' ? 'exam' : 'user'}
                  onChange={(value) => set({ source: value, year: value === 'exam' ? draft.year ?? new Date().getFullYear() : null })}
                />
              </Field>
              {draft.source === 'exam' && (
                <Field label="真题年份">
                  <input
                    aria-label="真题年份"
                    type="number"
                    min={1990}
                    max={2100}
                    value={String(draft.year ?? '')}
                    onChange={(e) => set({ year: e.target.value === '' ? null : Number(e.target.value) })}
                    className={inputClass}
                  />
                </Field>
              )}
            </div>
          )}

          <Field label="题干" hint="支持 Markdown 和 LaTeX 公式（$...$），代码用三个反引号">
            <textarea aria-label="题干" rows={7} value={String(draft.stem ?? '')} onChange={(e) => set({ stem: e.target.value })} className={`${inputClass} resize-y font-mono text-[13px] leading-relaxed`} />
          </Field>

          {type === 'single_choice' && (
            <>
              <Field label="选项">
                <div className="space-y-2">
                  {options.map((option, index) => (
                    <div key={option.key} className="flex items-start gap-2">
                      <span className="mt-2 flex size-6 shrink-0 items-center justify-center rounded-full border border-zinc-300 text-xs font-semibold text-zinc-600 dark:border-zinc-600 dark:text-zinc-300">
                        {option.key}
                      </span>
                      <textarea
                        aria-label={`选项 ${option.key}`}
                        rows={2}
                        value={option.text}
                        onChange={(e) => {
                          const next = [...options]
                          next[index] = { ...option, text: e.target.value }
                          set({ options: next })
                        }}
                        className={`${inputClass} resize-y`}
                      />
                    </div>
                  ))}
                </div>
              </Field>
              <Field label="正确答案">
                <select aria-label="正确答案" value={String(draft.answer ?? '')} onChange={(e) => set({ answer: e.target.value })} className={`${inputClass} w-32`}>
                  {options.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.key}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}

          {type === 'comprehensive' && (
            <Field label="小问" hint={`总分 ${subTotal} 分（各小问分值之和）`}>
              <div className="space-y-3">
                {(draft.subQuestions as SubQuestion[]).map((sub, index, list) => (
                  <SubQuestionEditor
                    key={index}
                    sub={sub}
                    index={index}
                    canRemove={list.length > 1}
                    onChange={(next) => {
                      const rest = [...(draft.subQuestions as SubQuestion[])]
                      rest[index] = next
                      set({ subQuestions: rest })
                    }}
                    onRemove={() => set({ subQuestions: (draft.subQuestions as SubQuestion[]).filter((_, i) => i !== index) })}
                  />
                ))}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    set({
                      subQuestions: [
                        ...(draft.subQuestions as SubQuestion[]),
                        { label: `（${(draft.subQuestions as SubQuestion[]).length + 1}）`, stem: '', score: 5, answer: '', rubric: [] },
                      ],
                    })
                  }
                >
                  <Plus className="size-4" aria-hidden="true" />
                  添加小问
                </Button>
              </div>
            </Field>
          )}

          <Field label="解析" hint="写清推导过程，以及其他选项为什么错">
            <textarea aria-label="解析" rows={6} value={String(draft.analysis ?? '')} onChange={(e) => set({ analysis: e.target.value })} className={`${inputClass} resize-y font-mono text-[13px] leading-relaxed`} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="标签" hint="用逗号分隔，便于搜索">
              <input
                aria-label="标签"
                value={(Array.isArray(draft.tags) ? (draft.tags as string[]).join(', ') : '')}
                onChange={(e) => set({ tags: e.target.value.split(/[,，]/).map((t) => t.trim()).filter(Boolean) })}
                className={inputClass}
              />
            </Field>
            <div>
              <label className={`${labelClass} flex items-center gap-2`}>
                <input type="checkbox" checked={Boolean(draft.verified)} onChange={(e) => set({ verified: e.target.checked })} className="size-4 accent-blue-600" />
                我已核对过答案和解析
              </label>
              <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">不勾选时题目会带上"待校验"标记</p>
            </div>
          </div>
        </div>

        {showErrors && errors.length > 0 && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <p className="font-semibold">还有 {errors.length} 处需要修改：</p>
            <ul className="mt-2 list-disc space-y-0.5 pl-5">
              {errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        )}
        {saveError && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            {saveError}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? '保存中…' : builtinBase ? '保存修改' : initial ? '保存' : '加入题库'}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            取消
          </Button>
        </div>
      </div>

      {/* 实时预览 */}
      <aside className="xl:sticky xl:top-8 xl:max-h-[calc(100dvh-4rem)] xl:self-start xl:overflow-y-auto">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900" data-subject={String(draft.subject ?? 'DS')}>
          <p className="mb-3 text-xs font-semibold text-zinc-500 dark:text-zinc-400">实时预览</p>
          {preview.type === 'single_choice' ? (
            <SinglePreview question={preview as SingleChoiceQuestion} />
          ) : (
            <ComprehensivePreview question={preview as ComprehensiveQuestion} />
          )}
        </div>
      </aside>
    </div>
  )
}

function SinglePreview({ question }: { question: SingleChoiceQuestion }) {
  return (
    <>
      <QuestionMeta question={question} />
      <Markdown className="mt-3">{question.stem || '（题干）'}</Markdown>
      <ol className="mt-3 space-y-2">
        {question.options.map((option) => (
          <li
            key={option.key}
            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
              option.key === question.answer ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40' : 'border-zinc-200 dark:border-zinc-800'
            }`}
          >
            <span className="font-semibold text-zinc-500 dark:text-zinc-400">{option.key}.</span>
            <Markdown className="min-w-0 flex-1 prose-p:my-0">{option.text || '（选项）'}</Markdown>
          </li>
        ))}
      </ol>
      <Markdown className="mt-3 border-t border-zinc-200 pt-3 text-sm prose-p:my-1 dark:border-zinc-800">{question.analysis || '（解析）'}</Markdown>
    </>
  )
}

function ComprehensivePreview({ question }: { question: ComprehensiveQuestion }) {
  return (
    <>
      <QuestionMeta question={question} />
      <Markdown className="mt-3">{question.stem || '（题干）'}</Markdown>
      <ol className="mt-3 space-y-2">
        {question.subQuestions.map((sub, index) => (
          <li key={`${sub.label}-${index}`} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {sub.label} <span className="text-xs font-normal text-zinc-500">{sub.score} 分</span>
            </p>
            <Markdown className="mt-1 prose-p:my-1 prose-pre:my-2">{sub.stem || '（小问题干）'}</Markdown>
            <Markdown className="mt-2 text-sm border-t border-dashed border-zinc-200 pt-2 prose-p:my-1 prose-pre:my-2 dark:border-zinc-700">
              {sub.answer || '（参考答案）'}
            </Markdown>
          </li>
        ))}
      </ol>
      <Markdown className="mt-3 border-t border-zinc-200 pt-3 text-sm prose-p:my-1 dark:border-zinc-800">{question.analysis || '（整体解析）'}</Markdown>
    </>
  )
}
