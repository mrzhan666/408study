import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Layers, Search } from 'lucide-react'
import { content } from '../../data/content'
import { cheatEntries } from '../../data/memorize'
import { SUBJECTS, subjectName } from '../../data/subjects'
import type { SubjectCode } from '../../data/types'
import { searchItems } from '../../lib/search'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useStudyTimer } from '../../hooks/useStudyTimer'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Badge } from '../../components/ui/Badge'
import { Markdown } from '../../components/md/Markdown'
import { KpChips } from '../../components/question/QuestionView'
import { FilterChip } from '../../components/practice/FilterChip'
import { cn } from '../../lib/cn'

/** 速查表：按科目 / 章浏览与搜索公式、结论、易错点 */
export default function CheatsheetPage() {
  useDocumentTitle('速查与背诵')
  useStudyTimer(true)
  const [subject, setSubject] = useState<SubjectCode | ''>('')
  const [query, setQuery] = useState('')

  const shown = useMemo(() => {
    const scoped = subject ? cheatEntries.filter((e) => e.subject === subject) : [...cheatEntries]
    if (query.trim() === '') return scoped
    const hits = searchItems(
      scoped.map((e) => ({ entry: e, title: e.title, text: e.body, keywords: `${e.tags.join(' ')} ${subjectName(e.subject)}` })),
      query,
      Number.MAX_SAFE_INTEGER,
    )
    return hits.map((h) => h.item.entry)
  }, [subject, query])

  // 按章分组
  const groups = useMemo(() => {
    const byChapter = new Map<string, typeof shown>()
    for (const entry of shown) {
      const key = entry.chapterId ?? 'general'
      const list = byChapter.get(key) ?? []
      list.push(entry)
      byChapter.set(key, list)
    }
    return [...byChapter.entries()]
  }, [shown])

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">速查表</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">高频公式、结论与易错点，随时查阅。共 {cheatEntries.length} 条。</p>
        </div>
        <Link to="/flashcards" className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-subject dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white">
          <Layers className="size-4" aria-hidden="true" />
          去背诵卡片
        </Link>
      </header>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索公式、结论、标签…"
          aria-label="搜索速查表"
          className="h-10 w-full rounded-lg border border-zinc-300 bg-white pl-9 pr-3 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        />
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="科目">
        <FilterChip active={subject === ''} onClick={() => setSubject('')}>
          全部
        </FilterChip>
        {SUBJECTS.map((s) => (
          <FilterChip key={s.code} active={subject === s.code} onClick={() => setSubject(s.code)}>
            {s.name}
          </FilterChip>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={Search} title="没有匹配的条目" description="换个关键词，或选择其它科目试试。" />
      ) : (
        <div className="space-y-6">
          {groups.map(([chapterId, entries]) => (
            <section key={chapterId} aria-label={chapterId === 'general' ? '通用' : content.chapterById.get(chapterId)?.name}>
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
                {chapterId === 'general' ? '通用结论' : content.chapterById.get(chapterId)?.name ?? chapterId}
                <span className="tabular-nums font-normal">· {entries.length} 条</span>
              </h2>
              <div className="grid gap-3 lg:grid-cols-2">
                {entries.map((entry) => (
                  <Card key={entry.id} data-subject={entry.subject} className={cn('p-4 sm:p-5')}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="subject">{subjectName(entry.subject)}</Badge>
                      {entry.tags.map((tag) => (
                        <Badge key={tag} tone={tag === '易错点' ? 'red' : tag === '高频' ? 'orange' : 'zinc'}>
                          {tag}
                        </Badge>
                      ))}
                    </div>
                    <h3 className="mt-2 font-semibold text-zinc-900 dark:text-zinc-100">{entry.title}</h3>
                    <Markdown className="mt-2 text-sm prose-p:my-1 prose-ul:my-1">{entry.body}</Markdown>
                    {entry.knowledgePointIds.length > 0 && <KpChips ids={entry.knowledgePointIds} className="mt-3" />}
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
