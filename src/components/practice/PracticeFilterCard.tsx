import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Shuffle } from 'lucide-react'
import { content } from '../../data/content'
import { SUBJECTS } from '../../data/subjects'
import type { Difficulty, SubjectCode } from '../../data/types'
import type { QuestionBank } from '../../db/questions'
import {
  DEFAULT_PRACTICE_FILTER,
  filterQuestions,
  type AttemptStats,
  type PracticeFilter,
  type QuestionStatus,
  type SessionOrder,
} from '../../lib/practice'
import { Button } from '../ui/Button'
import { SegmentedControl } from '../ui/SegmentedControl'
import { FilterChip } from './FilterChip'

export interface PracticeLaunch {
  filter: PracticeFilter
  order: SessionOrder
  count: number | 'all'
}

type CountOption = { value: number | 'all'; label: string }

const COUNT_OPTIONS: readonly CountOption[] = [
  { value: 10, label: '10 题' },
  { value: 20, label: '20 题' },
  { value: 50, label: '50 题' },
  { value: 'all', label: '全部' },
]

function toggleIn<T extends string>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-2 border-t border-zinc-200 py-3 first:border-t-0 sm:grid-cols-[5rem_minmax(0,1fr)] sm:gap-4 dark:border-zinc-800">
      <span className="pt-1.5 text-sm text-zinc-500 dark:text-zinc-400">{label}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

const SOURCE_OPTIONS = [
  { value: '', label: '全部来源' },
  { value: 'original', label: '原创' },
  { value: 'exam', label: '真题' },
  { value: 'user', label: '我的' },
] as const

const STATUS_OPTIONS: readonly { value: QuestionStatus | 'all'; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'fresh', label: '没做过' },
  { value: 'wrong', label: '做错过' },
  { value: 'done', label: '做过' },
  { value: 'favorite', label: '已收藏' },
]

const DIFFICULTY_GROUPS: readonly { value: '' | 'easy' | 'mid' | 'hard'; label: string; ids: readonly Difficulty[] }[] = [
  { value: '', label: '全部难度', ids: [] },
  { value: 'easy', label: '简单', ids: [1, 2] },
  { value: 'mid', label: '中等', ids: [3] },
  { value: 'hard', label: '较难', ids: [4, 5] },
]

/** 当前难度分组：以已选难度列表反推（全选或全不选都算"全部"） */
function difficultyGroupOf(difficulties: readonly number[]): '' | 'easy' | 'mid' | 'hard' {
  const group = DIFFICULTY_GROUPS.find((g) => g.ids.length > 0 && g.ids.length === difficulties.length && g.ids.every((d) => difficulties.includes(d)))
  return group?.value ?? ''
}

export function PracticeFilterCard({
  bank,
  stats,
  favorites,
  initial,
  onLaunch,
}: {
  bank: QuestionBank
  stats: ReadonlyMap<string, AttemptStats>
  favorites: ReadonlySet<string>
  initial: PracticeFilter
  onLaunch: (launch: PracticeLaunch) => void
}) {
  const [filter, setFilter] = useState<PracticeFilter>(initial)
  const [order, setOrder] = useState<SessionOrder>('sequential')
  const [count, setCount] = useState<number | 'all'>(20)

  // 记住上次的筛选条件
  useEffect(() => {
    try {
      localStorage.setItem('k408.practiceFilter', JSON.stringify(filter))
    } catch {
      // 隐私模式等情况下写不进去，忽略
    }
  }, [filter])

  // 可选的章：选了科目就只列这些科目的章
  const chapters = useMemo(
    () => content.chapters.filter((chapter) => filter.subjects.length === 0 || filter.subjects.includes(chapter.subject)),
    [filter.subjects],
  )
  // 选定了某一章时才列出它的知识点
  const kps = useMemo(() => (filter.chapterIds.length === 1 ? (content.kpsByChapter.get(filter.chapterIds[0]) ?? []) : []), [filter.chapterIds])
  const countByKp = useMemo(() => {
    const map = new Map<string, number>()
    for (const q of bank.questions) for (const kpId of q.knowledgePointIds) map.set(kpId, (map.get(kpId) ?? 0) + 1)
    return map
  }, [bank])

  const matched = useMemo(() => filterQuestions(bank.questions, filter, stats, favorites), [bank, filter, stats, favorites])
  const wrongCount = useMemo(
    () => bank.questions.filter((q) => (stats.get(q.id)?.wrong ?? 0) > 0).length,
    [bank, stats],
  )

  const patch = (partial: Partial<PracticeFilter>) => setFilter((f) => ({ ...f, ...partial }))

  const setSubjects = (next: SubjectCode[]) => {
    // 换科目后，原来选的章可能不在范围内了，顺手清掉；章被清掉时知识点也一并清掉
    const allowed = new Set(content.chapters.filter((c) => next.includes(c.subject)).map((c) => c.id))
    setFilter((f) => {
      const chapterIds = f.chapterIds.filter((id) => allowed.has(id))
      return { ...f, subjects: next, chapterIds, knowledgePointIds: chapterIds.length === 1 ? f.knowledgePointIds : [] }
    })
  }

  const selectChapter = (chapterId: string) => patch({ chapterIds: chapterId ? [chapterId] : [], knowledgePointIds: [] })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => onLaunch({ filter: { ...filter, status: 'all' }, order: 'random', count: 20 })}>
          <Shuffle className="size-4" aria-hidden="true" />
          随机 20 题
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={wrongCount === 0}
          title={wrongCount === 0 ? '还没有做错的题' : undefined}
          onClick={() => onLaunch({ filter: { ...DEFAULT_PRACTICE_FILTER, subjects: [...filter.subjects], status: 'wrong' }, order: 'sequential', count: 'all' })}
        >
          重做错题{wrongCount > 0 ? `（${wrongCount}）` : ''}
        </Button>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white px-5 py-4 dark:border-zinc-800 dark:bg-zinc-900">
        <Row label="科目">
          {SUBJECTS.map((subject) => (
            <FilterChip key={subject.code} active={filter.subjects.includes(subject.code)} onClick={() => setSubjects(toggleIn(filter.subjects, subject.code))}>
              {subject.name}
            </FilterChip>
          ))}
        </Row>

        <Row label="章">
          <select
            aria-label="章"
            value={filter.chapterIds[0] ?? ''}
            onChange={(e) => selectChapter(e.target.value)}
            className="h-8 cursor-pointer rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-800 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="">全部章</option>
            {chapters.map((chapter) => (
              <option key={chapter.id} value={chapter.id}>
                {chapter.name}
              </option>
            ))}
          </select>
        </Row>

        {kps.length > 0 && (
          <Row label="知识点">
            <FilterChip active={filter.knowledgePointIds.length === 0} onClick={() => patch({ knowledgePointIds: [] })}>
              全部
            </FilterChip>
            {kps.map((kp) => (
              <FilterChip
                key={kp.id}
                active={filter.knowledgePointIds.includes(kp.id)}
                onClick={() => patch({ knowledgePointIds: toggleIn(filter.knowledgePointIds, kp.id) })}
              >
                {kp.name}
                <span className="text-xs font-normal opacity-60">{countByKp.get(kp.id) ?? 0}</span>
              </FilterChip>
            ))}
          </Row>
        )}

        <Row label="题型">
          <SegmentedControl
            ariaLabel="题型"
            options={[
              { value: 'all', label: '全部' },
              { value: 'single_choice', label: '单选题' },
              { value: 'comprehensive', label: '综合题' },
            ]}
            value={filter.types.length === 1 ? filter.types[0] : 'all'}
            onChange={(value) => patch({ types: value === 'all' ? [] : [value] })}
          />
        </Row>

        <Row label="来源">
          <SegmentedControl
            ariaLabel="来源"
            options={SOURCE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            value={filter.sources.length === 1 ? filter.sources[0] : ''}
            onChange={(value) => patch({ sources: value === '' ? [] : [value] })}
          />
        </Row>

        <Row label="难度">
          <SegmentedControl
            ariaLabel="难度"
            options={DIFFICULTY_GROUPS.map((g) => ({ value: g.value, label: g.label }))}
            value={difficultyGroupOf(filter.difficulties)}
            onChange={(value) => patch({ difficulties: [...(DIFFICULTY_GROUPS.find((g) => g.value === value)?.ids ?? [])] })}
          />
        </Row>

        <Row label="做题情况">
          <SegmentedControl
            ariaLabel="做题情况"
            options={STATUS_OPTIONS}
            value={filter.status}
            onChange={(value) => patch({ status: value })}
          />
        </Row>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-zinc-100 px-5 py-3 dark:bg-zinc-800">
        <p className="text-sm text-zinc-700 tabular-nums dark:text-zinc-300" aria-live="polite">
          符合条件的有 <span className="font-semibold text-zinc-900 dark:text-zinc-50">{matched.length}</span> 道题
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            ariaLabel="题量"
            options={COUNT_OPTIONS.map((o) => ({ value: String(o.value), label: o.label }))}
            value={String(count)}
            onChange={(value) => setCount(value === 'all' ? 'all' : Number(value))}
          />
          <SegmentedControl
            ariaLabel="出题顺序"
            options={[
              { value: 'sequential', label: '顺序' },
              { value: 'random', label: '随机' },
            ]}
            value={order}
            onChange={setOrder}
          />
          <Button className="ml-1" disabled={matched.length === 0} onClick={() => onLaunch({ filter, order, count })}>
            开始练习
          </Button>
        </div>
      </div>
    </div>
  )
}
