import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { builtinQuestionById } from '../../data/questions'
import { useQuestionBank } from '../../db/questions'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { buttonVariants } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageLoading } from '../../components/ui/Spinner'
import { QuestionForm } from '../../components/admin/QuestionForm'

/** /admin/new 新增题目；/admin/edit/:id 编辑题目 */
export default function QuestionFormPage({ mode }: { mode: 'new' | 'edit' }) {
  const { id = '' } = useParams()
  const bank = useQuestionBank()
  const navigate = useNavigate()
  useDocumentTitle(mode === 'new' ? '录入题目' : '编辑题目')

  if (!bank) return <PageLoading />

  const initial = mode === 'edit' ? (bank.byId.get(id) ?? null) : null
  // 编辑的是内置题目时，只保存改动的部分
  const builtinBase = initial && builtinQuestionById.has(initial.id) ? (builtinQuestionById.get(initial.id) ?? null) : null

  if (mode === 'edit' && !initial) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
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

  return (
    <div className="space-y-4">
      <header>
        <Link to={mode === 'new' ? '/admin' : `/questions/${encodeURIComponent(id)}`} className={buttonVariants('ghost', 'sm', '-ml-3 text-zinc-500')}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          {mode === 'new' ? '返回内容管理' : '返回题目'}
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">
          {mode === 'new' ? '录入题目' : builtinBase ? '修改内置题目' : '编辑题目'}
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          {mode === 'new' ? '录入后保存在这台设备的浏览器里，可在"内容管理 → 导出"备份。' : `题目编号 ${id}`}
        </p>
      </header>

      <QuestionForm
        key={initial?.id ?? 'new'}
        initial={initial}
        builtinBase={builtinBase}
        onSaved={(question) => navigate(`/questions/${encodeURIComponent(question.id)}`)}
        onCancel={() => navigate(-1)}
      />
    </div>
  )
}
