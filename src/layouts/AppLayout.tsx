import { Suspense } from 'react'
import { Outlet } from 'react-router'
import { Sidebar, SIDEBAR_WIDTH_COLLAPSED, SIDEBAR_WIDTH_EXPANDED } from './Sidebar'
import { BottomTabBar, MobileTopBar } from './BottomTabBar'
import { ErrorBoundary } from '../components/ui/ErrorBoundary'
import { PageLoading } from '../components/ui/Spinner'
import { useEnsureReviewSchedules } from '../db/reviews'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useScrollToTop } from '../hooks/useScrollToTop'
import { useTheme } from '../hooks/useTheme'
import { useUiStore } from '../store/ui'
import { cn } from '../lib/cn'

/** 全站布局：桌面端左侧栏 + 内容区；手机端顶部栏 + 内容区 + 底部标签栏 */
export default function AppLayout() {
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed)
  // 主题在布局层统一应用一次
  useTheme()
  useScrollToTop()
  useEnsureReviewSchedules()

  return (
    <div className="min-h-dvh">
      {isDesktop ? <Sidebar /> : <MobileTopBar />}
      <main
        className={cn(
          'mx-auto w-full max-w-7xl px-4 pt-5 pb-24 sm:px-6 lg:px-6 lg:pt-8 lg:pb-12',
          !isDesktop ? '' : sidebarCollapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED,
        )}
      >
        <ErrorBoundary>
          {/* 懒加载的页面在这里挂起：只切换内容区，侧边栏保持不动 */}
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      {!isDesktop && <BottomTabBar />}
    </div>
  )
}
