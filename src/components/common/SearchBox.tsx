import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Search } from 'lucide-react'

/** 搜索框：提交后跳到搜索页 */
export function SearchBox({ compact = false }: { compact?: boolean }) {
  const navigate = useNavigate()
  const [value, setValue] = useState('')

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        const query = value.trim()
        if (query) navigate(`/search?q=${encodeURIComponent(query)}`)
      }}
      className="relative"
    >
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
      <input
        type="search"
        aria-label="搜索知识点和题目"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={compact ? '搜索' : '搜索知识点、题目'}
        className={
          compact
            ? 'h-9 w-full rounded-lg border border-zinc-200 bg-zinc-100 pr-2 pl-8 text-sm text-zinc-800 placeholder:text-zinc-400 focus-visible:border-subject focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500'
            : 'h-8 w-full rounded-lg border border-zinc-300 bg-white pr-2 pl-8 text-sm text-zinc-800 focus-visible:outline-2 focus-visible:outline-subject dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100'
        }
      />
    </form>
  )
}
