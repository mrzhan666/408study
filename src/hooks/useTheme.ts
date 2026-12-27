import { useCallback, useEffect } from 'react'
import { useSettings, updateSettings } from '../db/settings'
import type { ThemeMode } from '../db/schema'

/** 首屏脚本（index.html）读取主题用的键，两边必须一致 */
const STORAGE_KEY = 'k408.theme'

/** 全局主题：跟随设置里的 theme（浅色 / 深色 / 跟随系统），同步到 <html class="dark"> */
export function useTheme(): { theme: ThemeMode; setTheme: (theme: ThemeMode) => void } {
  const theme = useSettings().theme

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.classList.toggle('dark', dark)
      // 同步给首屏脚本，下次打开时在应用挂载前就能恢复正确的主题
      try {
        localStorage.setItem(STORAGE_KEY, theme)
      } catch {
        // 隐私模式下 localStorage 可能不可用，忽略即可
      }
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])

  const setTheme = useCallback((next: ThemeMode) => {
    void updateSettings({ theme: next })
  }, [])

  return { theme, setTheme }
}
