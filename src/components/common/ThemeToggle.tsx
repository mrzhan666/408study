import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from '../../hooks/useTheme'
import type { ThemeMode } from '../../db/schema'
import { cn } from '../../lib/cn'

const NEXT: Record<ThemeMode, ThemeMode> = { light: 'dark', dark: 'system', system: 'light' }
const LABEL: Record<ThemeMode, string> = { light: '浅色模式', dark: '深色模式', system: '跟随系统' }
const ICON = { light: Sun, dark: Moon, system: Monitor } as const

/**
 * 主题切换：点击在 浅色 → 深色 → 跟随系统 之间循环。
 * 侧栏收起时只显示图标；手机顶栏用 iconOnly。
 */
export function ThemeToggle({ collapsed = false, iconOnly = false, className }: { collapsed?: boolean; iconOnly?: boolean; className?: string }) {
  const { theme, setTheme } = useTheme()
  const Icon = ICON[theme]
  const label = `主题：${LABEL[theme]}，点击切换`

  return (
    <button
      type="button"
      onClick={() => setTheme(NEXT[theme])}
      aria-label={label}
      title={label}
      className={cn(
        'cursor-pointer text-zinc-600 transition-colors hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:text-zinc-400 dark:hover:text-zinc-100',
        iconOnly
          ? 'flex size-9 items-center justify-center rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800'
          : cn(
              'flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800',
              collapsed && 'justify-center px-0',
            ),
        className,
      )}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      {!iconOnly && !collapsed && <span className="flex-1 truncate text-left">{LABEL[theme]}</span>}
    </button>
  )
}
