import { useState } from 'react'
import { Link } from 'react-router'
import { ClipboardPaste, Eraser, FileJson } from 'lucide-react'
import { content } from '../../data/content'
import type { Question } from '../../data/types'
import { builtinQuestionById } from '../../data/questions'
import { validateQuestion, type QuestionRefContext } from '../../data/validate'
import type { QuestionBank } from '../../db/questions'
import { saveQuestionOverride, saveUserQuestion } from '../../db/questions'
import { generateQuestionId, parseImportText } from '../../lib/practice'
import { cn } from '../../lib/cn'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { QuestionMeta, stemExcerpt } from '../question/QuestionView'

const refContext: QuestionRefContext = {
  chapterSubject: (id) => content.chapterById.get(id)?.subject,
  kpSubject: (id) => content.kpById.get(id)?.subject,
}

type ItemStatus = 'new' | 'exists' | 'builtin' | 'invalid'

interface PreviewItem {
  id: string
  status: ItemStatus
  question: Question | null
  errors: string[]
  /** 编号是自动生成的 */
  autoId: boolean
}

const STATUS_META: Record<ItemStatus, { label: string; tone: 'green' | 'blue' | 'orange' | 'red' }> = {
  new: { label: '新题目', tone: 'green' },
  exists: { label: '已存在，将按下方策略处理', tone: 'blue' },
  builtin: { label: '与内置题目编号重复', tone: 'orange' },
  invalid: { label: '有错误', tone: 'red' },
}

/** 粘贴导入：粘贴 JSON → 解析并逐题预览 → 确认后写入题库 */
export function ImportPanel({ bank, onImported }: { bank: QuestionBank; onImported: () => void }) {
  const [text, setText] = useState('')
  const [items, setItems] = useState<PreviewItem[] | null>(null)
  const [overridePatches, setOverridePatches] = useState<{ baseId: string; patch: Record<string, unknown> }[]>([])
  const [policy, setPolicy] = useState<'skip' | 'overwrite'>('skip')
  const [parseError, setParseError] = useState<string | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const parse = () => {
    setResult(null)
    const parsed = parseImportText(text)
    if (parsed.error) {
      setParseError(parsed.error)
      setItems(null)
      return
    }
    setParseError(null)
    const previews: PreviewItem[] = parsed.questions.map((raw) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { id: '', status: 'invalid', question: null, errors: ['不是题目对象'], autoId: false }
      }
      const record = raw as Record<string, unknown>
      let autoId = false
      if (typeof record.id !== 'string' || record.id.trim() === '') {
        record.id = generateQuestionId()
        autoId = true
      }
      // 粘贴进来的内容都归为用户题目："原创"来源按手动录入处理
      if (record.source === 'original') record.source = 'user'
      const { question, errors } = validateQuestion(record, refContext)
      if (!question) return { id: String(record.id), status: 'invalid', question: null, errors, autoId }
      const status: ItemStatus = builtinQuestionById.has(question.id) ? 'builtin' : bank.byId.has(question.id) ? 'exists' : 'new'
      return { id: question.id, status, question, errors: [], autoId }
    })
    // 导出文件里对内置题目的修改也一起恢复（编号必须是现有的内置题目）
    const patches = parsed.overrides.flatMap((raw) => {
      if (!raw || typeof raw !== 'object') return []
      const record = raw as { baseId?: unknown; patch?: unknown }
      if (typeof record.baseId !== 'string' || !builtinQuestionById.has(record.baseId)) return []
      if (!record.patch || typeof record.patch !== 'object') return []
      return [{ baseId: record.baseId, patch: record.patch as Record<string, unknown> }]
    })
    setOverridePatches(patches)
    setItems(previews)
  }

  const importable = (item: PreviewItem) => item.question && (item.status === 'new' || (item.status === 'exists' && policy === 'overwrite'))
  const importCount = items?.filter(importable).length ?? 0
  const skipCount = items ? items.length - importCount : 0

  const confirm = async () => {
    if (!items) return
    setBusy(true)
    let written = 0
    try {
      for (const item of items) {
        if (!importable(item) || !item.question) continue
        await saveUserQuestion(item.question)
        written += 1
      }
      for (const { baseId, patch } of overridePatches) await saveQuestionOverride(baseId, patch)
      setResult(`已导入 ${written} 题${overridePatches.length > 0 ? `，恢复 ${overridePatches.length} 处对内置题目的修改` : ''}${skipCount > 0 ? `，跳过 ${skipCount} 题` : ''}。`)
      setItems(null)
      setText('')
      onImported()
    } catch (error) {
      setResult(error instanceof Error ? `导入中断：${error.message}` : '导入失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  // 示例只用于说明格式：来源写"手动录入"、不写年份，避免被当成真题导入
  const template = {
    id: '',
    subject: 'DS',
    chapterId: 'DS-03',
    knowledgePointIds: ['DS-03.2'],
    type: 'single_choice',
    difficulty: 2,
    source: 'user',
    year: null,
    stem: '（示例题，请替换）题干，支持 Markdown 和 LaTeX 公式',
    options: [
      { key: 'A', text: '选项 A' },
      { key: 'B', text: '选项 B' },
      { key: 'C', text: '选项 C' },
      { key: 'D', text: '选项 D' },
    ],
    answer: 'B',
    analysis: '解析',
    verified: true,
    tags: ['循环队列'],
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="font-semibold text-zinc-900 dark:text-zinc-100">粘贴导入题目</h2>
        <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          把题目 JSON 粘贴到下面：可以是一个题目对象、题目数组、每行一个题目的文本，或者本站"导出"得到的文件。id 可以留空，会自动编号。
          <span className="ml-1 text-amber-700 dark:text-amber-400">真题只会在你导入后出现在题库里，网站不会内置任何真题。</span>
        </p>
        <textarea
          aria-label="题目 JSON"
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          placeholder='{"id": "", "subject": "DS", "chapterId": "DS-03", ...}'
          className="mt-3 w-full resize-y rounded-lg border border-zinc-300 bg-white p-3 font-mono text-[13px] leading-relaxed text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
        {parseError && (
          <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
            {parseError}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={parse}>解析并预览</Button>
          <Button variant="secondary" onClick={() => setText(JSON.stringify([template, { ...template, type: 'comprehensive', score: 10, options: undefined, answer: undefined, subQuestions: [{ label: '（1）', stem: '小问题干', score: 4, answer: '参考答案', rubric: ['要点一（2 分）'] }, { label: '（2）', stem: '小问题干', score: 6, answer: '参考答案', rubric: [] }] }], null, 2))}>
            <FileJson className="size-4" aria-hidden="true" />
            填入示例
          </Button>
          <Button variant="ghost" onClick={() => { setText(''); setItems(null); setParseError(null); setResult(null) }}>
            <Eraser className="size-4" aria-hidden="true" />
            清空
          </Button>
        </div>
      </div>

      {items && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="flex flex-wrap items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
            <ClipboardPaste className="size-4 text-zinc-400" aria-hidden="true" />
            确认导入
            <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
              共 {items.length} 题，可导入 {importCount} 题
            </span>
          </h2>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" role="radiogroup" aria-label="已存在的题目">
            <span className="text-zinc-500 dark:text-zinc-400">编号已存在的题目：</span>
            {(['skip', 'overwrite'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={policy === value}
                onClick={() => setPolicy(value)}
                className={cn(
                  'h-8 cursor-pointer rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-subject',
                  policy === value
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800',
                )}
              >
                {value === 'skip' ? '跳过' : '覆盖'}
              </button>
            ))}
          </div>

          <ul className="mt-4 max-h-[32rem] space-y-2 overflow-y-auto">
            {items.map((item, index) => (
              <li key={`${item.id}-${index}`} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs tabular-nums text-zinc-400">#{index + 1}</span>
                  <Badge tone={STATUS_META[item.status].tone}>{STATUS_META[item.status].label}</Badge>
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    {item.id}
                    {item.autoId && <span className="ml-1 text-zinc-400">（自动编号）</span>}
                  </span>
                  {item.question && <QuestionMeta question={item.question} />}
                </div>
                {item.question ? (
                  <p className="mt-2 line-clamp-2 text-zinc-700 dark:text-zinc-300">{stemExcerpt(item.question.stem, 140)}</p>
                ) : (
                  <p className="mt-2 text-zinc-500 dark:text-zinc-400">这道题无法导入，具体原因见下方。</p>
                )}
                {item.errors.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-red-600 dark:text-red-400">
                    {item.errors.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          {overridePatches.length > 0 && (
            <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">同时恢复 {overridePatches.length} 处对内置题目的修改。</p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Button disabled={busy || (importCount === 0 && overridePatches.length === 0)} onClick={() => void confirm()}>
              {busy ? '导入中…' : `确认导入${importCount > 0 ? ` ${importCount} 题` : ''}${importCount === 0 && overridePatches.length > 0 ? '（只恢复修改）' : ''}`}
            </Button>
            <Button variant="ghost" onClick={() => setItems(null)}>
              返回修改
            </Button>
          </div>
        </div>
      )}

      {result && (
        <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
          {result}
          <Link to="/questions" className="ml-2 font-medium underline underline-offset-2">
            去题库看看
          </Link>
        </p>
      )}

      <details className="rounded-xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
        <summary className="cursor-pointer font-medium text-zinc-800 dark:text-zinc-200">格式说明</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>必填：subject（DS / CO / OS / CN）、chapterId（如 DS-03）、knowledgePointIds（知识点编号数组）、difficulty（1–5）、source、stem、analysis。</li>
          <li>单选题：options 为四个 {`{ key, text }`}，answer 填选项字母，score 为 2；综合题：subQuestions 为小问数组（label、stem、score、answer、rubric），各小问 score 之和等于总分。</li>
          <li>来源 source：真题填 exam 并尽量填 year；自己编的题填 user。</li>
          <li>verified 填 false 时，题目会显示"待校验"标记。</li>
        </ul>
      </details>
    </div>
  )
}
