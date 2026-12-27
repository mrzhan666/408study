import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { resolveSpaRedirect } from '../lib/spaRedirect'

/** 路由变化时滚动到页面顶部（知识点之间的跳转由页面自己处理） */
export function useScrollToTop(enabled = true): void {
  const { pathname } = useLocation()
  useEffect(() => {
    if (enabled) window.scrollTo({ top: 0 })
  }, [pathname, enabled])
}

/**
 * 应用启动时调用一次：把 GitHub Pages 404 回退留下的 ?redirect=/xxx 还原成真实路径。
 * 必须在 <BrowserRouter> 挂载之前执行，路由才能按真实路径匹配。
 */
export function applySpaRedirect(): void {
  const target = resolveSpaRedirect(import.meta.env.BASE_URL, window.location)
  if (target) window.history.replaceState(null, '', target)
}
