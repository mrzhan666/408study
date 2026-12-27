import { Link, NavLink } from 'react-router'
import { Search } from 'lucide-react'
import { MOBILE_TABS } from '../app/nav'
import { useSettings } from '../db/settings'
import { daysUntil } from '../lib/countdown'
import { ThemeToggle } from '../components/common/ThemeToggle'
import { cn } from '../lib/cn'

/** 手机端顶部栏：站点名 + 倒计时 + 主题切换 */
export function MobileTopBar() {
  const days = daysUntil(useSettings().examDate)
  return (
    <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-zinc-200 bg-white/95 px-3 backdrop-blur lg:hidden dark:border-zinc-800 dark:bg-zinc-900/95">
      <Link to="/" aria-label="408 学习平台首页" className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-md bg-blue-600 text-[11px] font-bold text-white">408</span>
        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">408 学习平台</span>
      </Link>
      <div className="flex items-center gap-1">
        <Link
          to="/search"
          aria-label="搜索"
          className="flex size-8 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <Search className="size-[18px]" aria-hidden="true" />
        </Link>
        {Number.isFinite(days) && (
          <span className="mr-1 rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            距考试 <span className="font-semibold">{days}</span> 天
          </span>
        )}
        <ThemeToggle iconOnly />
      </div>
    </header>
  )
}

/** 手机端底部标签栏：首页 / 学习 / 刷题 / 模考 / 我的 */
export function BottomTabBar() {
  return (
    <nav aria-label="主导航" className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden dark:border-zinc-800 dark:bg-zinc-900/95">
      <ul className="grid grid-cols-5">
        {MOBILE_TABS.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.to === '/'}
              aria-label={item.label}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600',
                  isActive ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100',
                )
              }
            >
              <item.icon className="size-[22px]" aria-hidden="true" />
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
