import { useState } from 'react'
import { Link } from 'react-router'
import { ClipboardPaste, Eraser, FileJson } from 'lucide-react'
import { content } from '../../data/content'
import type { Paper, Question, QuestionType } from '../../data/types'
import { builtinQuestionById } from '../../data/questions'
import { validatePaper, validateQuestion, type QuestionRefContext } from '../../data/validate'
import type { QuestionBank } from '../../db/questions'
import { importPaperWithQuestions, saveUserPaper } from '../../db/papers'
import { buildSections, parsePaperImport, summarizePaper } from '../../lib/exam'
import { generateQuestionId } from '../../lib/practice'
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
}

interface Preview {
  paper: Paper | null
  paperErrors: string[]
  /** 随试卷导入的题目；引用题库已有题目的试卷为 null */
  items: PreviewItem[] | null
  /** 试卷 id 是自动生成的 */
  autoId: boolean
}

const STATUS_META: Record<ItemStatus, { label: string; tone: 'green' | 'blue' | 'orange' | 'red' }> = {
  new: { label: '新题目', tone: 'green' },
  exists: { label: '已存在，将覆盖', tone: 'blue' },
  builtin: { label: '与内置题目编号重复，会跳过', tone: 'orange' },
  invalid: { label: '有错误，会跳过', tone: 'red' },
}

/** 自动生成试卷 id，如 P-20261228-k3f9 */
const generatePaperId = () => `P-${generateQuestionId().slice(2)}`

/**
 * 导入试卷：粘贴"试卷 + 题目"的 JSON → 解析并逐题校验预览 → 确认后写入。
 * 题目随试卷的年份归类：填了年份的是真题（source = exam），否则按手动录入（source = user）。
 */
export function PaperImportPanel({ bank, onImported }: { bank: QuestionBank; onImported: () => void }) {
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const parse = () => {
    setResult(null)
    const parsed = parsePaperImport(text)
    if (parsed.error || !parsed.meta) {
      setParseError(parsed.error ?? '没有试卷信息')
      setPreview(null)
      return
    }
    setParseError(null)

    const autoId = typeof parsed.meta.id !== 'string' || parsed.meta.id.trim() === ''
    const id = autoId ? generatePaperId() : String(parsed.meta.id)
    const year = typeof parsed.meta.year === 'number' ? parsed.meta.year : null

    if (parsed.questions === null) {
      // 引用题库里已有题目：直接校验
      const { paper, errors } = validatePaper({ ...parsed.meta, id }, new Map([...bank.byId].map(([qid, q]) => [qid, { type: q.type, score: q.score }])))
      setPreview({ paper, paperErrors: errors, items: null, autoId })
      return
    }

    const items: PreviewItem[] = parsed.questions.map((raw) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { id: '', status: 'invalid', question: null, errors: ['不是题目对象'] }
      }
      const record = raw as Record<string, unknown>
      if (typeof record.id !== 'string' || record.id.trim() === '') record.id = generateQuestionId()
      // 随试卷年份归类来源
      record.source = year ? 'exam' : 'user'
      record.year = year
      const { question, errors } = validateQuestion(record, refContext)
      if (!question) return { id: String(record.id), status: 'invalid', question: null, errors }
      const status: ItemStatus = builtinQuestionById.has(question.id) ? 'builtin' : bank.byId.has(question.id) ? 'exists' : 'new'
      return { id: question.id, status, question, errors: [] }
    })
    const valid = items.flatMap((item) => (item.question ? [item.question] : []))
    const info = new Map<string, { type: QuestionType; score: number }>(valid.map((q) => [q.id, { type: q.type, score: q.score }] as const))
    const { paper, errors } = validatePaper({ ...parsed.meta, id, sections: buildSections(valid) }, info)
    setPreview({ paper, paperErrors: errors, items, autoId })
  }

  const importable = preview?.items?.filter((item) => item.question && (item.status === 'new' || item.status === 'exists')) ?? []
  const skipped = (preview?.items?.length ?? 0) - importable.length

  const confirm = async () => {
    if (!preview?.paper) return
    setBusy(true)
    try {
      if (preview.items === null) await saveUserPaper(preview.paper)
      else await importPaperWithQuestions(preview.paper, importable.flatMap((item) => (item.question ? [item.question] : [])))
      setResult(`已导入试卷"${preview.paper.name}"${preview.items ? `，写入 ${importable.length} 道题目${skipped > 0 ? `，跳过 ${skipped} 道` : ''}` : ''}。`)
      setPreview(null)
      setText('')
      onImported()
    } catch (error) {
      setResult(error instanceof Error ? `导入失败：${error.message}` : '导入失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  // 示例只用于说明格式：不写年份、题干注明"示例"，避免被当成真题
  const template = {
    paper: { id: '', name: '我的试卷（示例，请替换）', year: null, durationMinutes: 120 },
    questions: [
      {
        id: '',
        subject: 'DS',
        chapterId: 'DS-03',
        knowledgePointIds: ['DS-03.2'],
        type: 'single_choice',
        difficulty: 2,
        stem: '（示例题，请替换）题干，支持 Markdown 和 LaTeX 公式',
        options: [
          { key: 'A', text: '选项 A' },
          { key: 'B', text: '选项 B' },
          { key: 'C', text: '选项 C' },
          { key: 'D', text: '选项 D' },
        ],
        answer: 'B',
        analysis: '解析',
        score: 2,
        tags: ['循环队列'],
      },
      {
        id: '',
        subject: 'DS',
        chapterId: 'DS-03',
        knowledgePointIds: ['DS-03.2'],
        type: 'comprehensive',
        difficulty: 3,
        stem: '（示例题，请替换）综合题题干',
        subQuestions: [
          { label: '（1）', stem: '小问题干', score: 6, answer: '参考答案', rubric: ['要点一（3 分）'] },
          { label: '（2）', stem: '小问题干', score: 8, answer: '参考答案', rubric: [] },
        ],
        analysis: '整体解析',
        score: 14,
        tags: [],
      },
    ],
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="font-semibold text-zinc-900 dark:text-zinc-100">粘贴导入试卷</h2>
        <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          把试卷和题目一起粘贴进来：题目按数组顺序排列，单选题在前、综合题在后，分数和部分自动计算。
          <span className="ml-1 text-amber-700 dark:text-amber-400">真题的 paper.year 填年份，题目会自动标为该年真题；网站不会内置任何真题。</span>
        </p>
        <textarea
          aria-label="试卷 JSON"
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          placeholder='{"paper": {"id": "", "name": "…", "year": 2020, "durationMinutes": 180}, "questions": […]}'
          className="mt-3 w-full resize-y rounded-lg border border-zinc-300 bg-white p-3 font-mono text-[13px] leading-relaxed text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
        {parseError && (
          <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
            {parseError}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={parse}>解析并预览</Button>
          <Button variant="secondary" onClick={() => setText(JSON.stringify(template, null, 2))}>
            <FileJson className="size-4" aria-hidden="true" />
            填入示例
          </Button>
          <Button variant="ghost" onClick={() => { setText(''); setPreview(null); setParseError(null); setResult(null) }}>
            <Eraser className="size-4" aria-hidden="true" />
            清空
          </Button>
        </div>
      </div>

      {preview && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="flex flex-wrap items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
            <ClipboardPaste className="size-4 text-zinc-400" aria-hidden="true" />
            确认导入
            {preview.paper && (
              <span className="text-xs font-normal tabular-nums text-zinc-500 dark:text-zinc-400">
                {preview.items
                  ? `${importable.length} 题 · 满分 ${preview.paper.totalScore} 分 · 限时 ${preview.paper.durationMinutes} 分钟`
                  : `${summarizePaper(preview.paper, bank.byId).questions.length} 题 · 满分 ${preview.paper.totalScore} 分 · 限时 ${preview.paper.durationMinutes} 分钟`}
              </span>
            )}
          </h2>

          {preview.paperErrors.length > 0 && (
            <ul className="mt-3 list-disc space-y-0.5 pl-5 text-sm text-red-600 dark:text-red-400">
              {preview.paperErrors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}

          {preview.items && (
            <ul className="mt-4 max-h-[32rem] space-y-2 overflow-y-auto">
              {preview.items.map((item, index) => (
                <li key={`${item.id}-${index}`} className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs tabular-nums text-zinc-400">#{index + 1}</span>
                    <Badge tone={STATUS_META[item.status].tone}>{STATUS_META[item.status].label}</Badge>
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{item.id}</span>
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
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              disabled={busy || !preview.paper || preview.paperErrors.length > 0 || (preview.items !== null && importable.length === 0)}
              onClick={() => void confirm()}
            >
              {busy ? '导入中…' : '确认导入'}
            </Button>
            <Button variant="ghost" onClick={() => setPreview(null)}>
              返回修改
            </Button>
          </div>
        </div>
      )}

      {result && (
        <p role="status" className={cn('rounded-xl px-4 py-3 text-sm', result.startsWith('导入失败') ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400')}>
          {result}
          <Link to="/exam" className="ml-2 font-medium underline underline-offset-2">
            去模考
          </Link>
        </p>
      )}

      <details className="rounded-xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
        <summary className="cursor-pointer font-medium text-zinc-800 dark:text-zinc-200">格式说明</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <code>paper</code>：id 可留空（自动编号）、name 试卷名称、year 真题年份（不是真题填 null 或不写）、durationMinutes 限时分钟数（缺省 180）。totalScore 和 sections 不用写，按题目自动计算。
          </li>
          <li>
            <code>questions</code>：题目数组，写法与"粘贴导入题目"相同；id 可留空，source 和 year 不用写（随试卷年份归类）。
          </li>
          <li>如果试卷只引用题库里已有的题目，可以不写 questions，改写 sections: [&#123;"type": "single_choice", "questionIds": […]&#125;] 和 totalScore。</li>
        </ul>
      </details>
    </div>
  )
}
