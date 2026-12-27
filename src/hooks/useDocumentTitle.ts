import { useEffect } from 'react'

/** 设置页面标题：有 title 时为"xxx · 408 学习平台"，否则只用站点名 */
export function useDocumentTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} · 408 学习平台` : '408 学习平台'
  }, [title])
}
