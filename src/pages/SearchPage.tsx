import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Search, SearchX } from 'lucide-react'
import { content } from '../data/content'
import { useQuestionBank } from '../db/questions'
import { searchItems } from '../lib/search'
import { subjectName } from '../data/subjects'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { FilterChip } from '../components/practice/FilterChip'
import { QuestionMeta, stemExcerpt } from '../components/question/QuestionView'

const SUGGESTIONS = ['循环队列', '时间复杂度', '双链表', '三对角', 'DS-03']

export default function SearchPage() {
  useDocumentTitle('搜索')
  const bank = useQuestionBank()
  const [params, setParams] = useSearchParams()
  const query = (params.get('q') ?? '').trim()
  const [input, setInput] = useState(query)

  // 浏览器前进、后退或从别处带参数进来时，同步输入框
  useEffect(() => setInput(query), [query])

  const kpHits = useMemo(
    () =>
      searchItems(
        content.knowledgePoints.map((kp) => {
          const chapter = content.chapterById.get(kp.chapterId)
          return {
            kp,
            title: kp.name,
            text: `${kp.summary ?? ''} ${chapter?.name ?? ''} ${kp.id}`,
            keywords: `${kp.id} ${chapter?.id ?? ''}`,
          }
        }),
        query,
        20,
      ),
    [query],
  )

  const questionHits = useMemo(
    () =>
      bank
        ? searchItems(
            bank.questions.map((q) => ({
              q,
              title: `题目 ${q.id}`,
              text: stemExcerpt(q.stem, 400),
              keywords: `${q.id} ${q.tags.join(' ')} ${q.knowledgePointIds.map((id) => content.kpById.get(id)?.name ?? '').join(' ')} ${content.chapterById.get(q.chapterId)?.name ?? ''}`,
            })),
            query,
            30,
          )
        : [],
    [bank, query],
  )

  const onChange = (value: string) => {
    setInput(value)
    const next = new URLSearchParams(params)
    if (value.trim()) next.set('q', value.trim())
    else next.delete('q')
    setParams(next, { replace: true })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">搜索</h1>

      <div className="relative">
        <SearchIcon />
        <input
          type="search"
          autoFocus
          aria-label="搜索知识点和题目"
          value={input}
          onChange={(event) => onChange(event.target.value)}
          placeholder="输入关键词，如：循环队列、快慢指针、DS-03.2"
          className="h-12 w-full rounded-xl border border-zinc-300 bg-white pr-3 pl-10 text-base text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        />
      </div>

      {query === '' ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          <p>
            搜索范围：四门课的 124 个知识点，以及题库里的 {bank?.questions.length ?? '…'} 道题目（题干、标签、编号）。多个关键词用空格分开，例如"队列 应用"。
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-zinc-500 dark:text-zinc-400">试试：</span>
            {SUGGESTIONS.map((word) => (
              <FilterChip key={word} active={false} onClick={() => onChange(word)}>
                {word}
              </FilterChip>
            ))}
          </div>
        </div>
      ) : kpHits.length + questionHits.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-3 text-zinc-500 dark:text-zinc-400">
            <SearchX className="size-5 shrink-0" aria-hidden="true" />
            <p className="text-sm leading-relaxed">
              没有找到与"{query}"相关的内容。可以少打几个字、换一种说法，或者用知识点编号（如 DS-03.2）搜索。
            </p>
          </div>
        </div>
      ) : (
        <>
          <section aria-label="知识点">
            <h2 className="mb-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">知识点（{kpHits.length}）</h2>
            {kpHits.length === 0 ? (
              <p className="text-sm text-zinc-400 dark:text-zinc-500">没有匹配的知识点</p>
            ) : (
              <ul className="space-y-2">
                {kpHits.map(({ item: { kp, text }, snippet }) => {
                  const chapter = content.chapterById.get(kp.chapterId)
                  return (
                    <li key={kp.id}>
                      <Link
                        to={`/learn/${kp.id}`}
                        data-subject={kp.subject}
                        className="block rounded-xl border border-zinc-200 bg-white px-4 py-3 transition-colors hover:border-subject/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-subject dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-subject/60"
                      >
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">{kp.name}</span>
                          <span className="text-xs text-zinc-400">{kp.id}</span>
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            {subjectName(kp.subject)} · {chapter?.name}
                          </span>
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{snippet || kp.summary || text}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section aria-label="题目">
            <h2 className="mb-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">题目（{questionHits.length}）</h2>
            {questionHits.length === 0 ? (
              <p className="text-sm text-zinc-400 dark:text-zinc-500">没有匹配的题目</p>
            ) : (
              <ul className="space-y-2">
                {questionHits.map(({ item: { q }, snippet }) => (
                  <li key={q.id}>
                    <Link
                      to={`/questions/${encodeURIComponent(q.id)}`}
                      data-subject={q.subject}
                      className="block rounded-xl border border-zinc-200 bg-white px-4 py-3 transition-colors hover:border-subject/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-subject dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-subject/60"
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <QuestionMeta question={q} />
                        <span className="font-mono text-xs text-zinc-400">{q.id}</span>
                      </span>
                      <span className="mt-1.5 block text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{snippet}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}

function SearchIcon() {
  return <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
}
