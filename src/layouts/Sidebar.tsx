import { Link, NavLink } from 'react-router'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { NAV_ITEMS } from '../app/nav'
import { useSettings } from '../db/settings'
import { useUiStore } from '../store/ui'
import { daysUntil } from '../lib/countdown'
import { cn } from '../lib/cn'
import { SearchBox } from '../components/common/SearchBox'
import { ThemeToggle } from '../components/common/ThemeToggle'

export const SIDEBAR_WIDTH_EXPANDED = 'lg:pl-64'
export const SIDEBAR_WIDTH_COLLAPSED = 'lg:pl-[68px]'

function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link
      to="/"
      aria-label="408 学习平台首页"
      className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white hover:bg-blue-700"
    >
      {collapsed ? '4' : '408'}
    </Link>
  )
}

/** 桌面端左侧栏（可用右下角按钮收起为只显示图标） */
export function Sidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const examDate = useSettings().examDate
  const days = daysUntil(examDate)

  return (
    <aside
      aria-label="主导航"
      className={cn(
        'fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-zinc-200 bg-white transition-[width] duration-200 lg:flex dark:border-zinc-800 dark:bg-zinc-900',
        collapsed ? 'w-[68px]' : 'w-64',
      )}
    >
      <div
        className={cn(
          'flex h-14 shrink-0 items-center border-b border-zinc-200 dark:border-zinc-800',
          collapsed ? 'justify-center' : 'gap-2.5 px-4',
        )}
      >
        <Logo collapsed={collapsed} />
        {!collapsed && <span className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">408 学习平台</span>}
      </div>

      {!collapsed && (
        <div className="border-b border-zinc-200 px-3 py-3 dark:border-zinc-800">
          <SearchBox compact />
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-2 py-3">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.to === '/'}
                title={collapsed ? item.label : undefined}
                aria-label={item.label}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-subject',
                    isActive
                      ? 'bg-white font-medium text-zinc-900 ring-1 ring-zinc-200 dark:bg-zinc-950 dark:text-white dark:ring-zinc-700'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100',
                    collapsed && 'justify-center px-0',
                  )
                }
              >
                <item.icon className="size-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                {!collapsed && item.milestone && (
                  <span className="rounded bg-zinc-100 px-1.5 py-px text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    {item.milestone}
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="shrink-0 space-y-1 border-t border-zinc-200 p-2 dark:border-zinc-800">
        {!collapsed && Number.isFinite(days) && (
          <p className="px-2.5 pb-1 text-xs text-zinc-500 dark:text-zinc-400">
            距考试 <span className="font-semibold text-zinc-800 dark:text-zinc-200">{days}</span> 天
          </p>
        )}
        <ThemeToggle collapsed={collapsed} />
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
          title={collapsed ? '展开侧边栏' : '收起侧边栏'}
          className={cn(
            'flex h-9 w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-subject dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100',
            collapsed && 'justify-center px-0',
          )}
        >
          {collapsed ? <PanelLeftOpen className="size-[18px]" aria-hidden="true" /> : <PanelLeftClose className="size-[18px]" aria-hidden="true" />}
          {!collapsed && '收起侧边栏'}
        </button>
      </div>
    </aside>
  )
}
