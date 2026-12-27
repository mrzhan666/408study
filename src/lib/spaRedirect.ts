export interface RedirectSource {
  search: string
}

/**
 * GitHub Pages 不支持把任意路径都指向 index.html。直接打开 /<仓库>/learn/xxx 时服务器会返回 404.html，
 * index.html 里的脚本把原路径存进 ?redirect= 并跳回应用根路径，这里把它还原成真实路径。
 * 返回应写回地址栏的相对 URL（已带上部署前缀）；不需要还原时返回 null。
 */
export function resolveSpaRedirect(base: string, location: RedirectSource): string | null {
  if (!location.search) return null
  const redirect = new URLSearchParams(location.search).get('redirect')
  if (!redirect) return null
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  return normalizedBase + redirect.replace(/^\/+/, '')
}
