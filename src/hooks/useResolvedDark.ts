import { useSettings } from '../db/settings'
import { useMediaQuery } from './useMediaQuery'

/** 当前是否处于深色：结合设置里的主题与系统的深浅色偏好，和 useTheme 的判定保持一致 */
export function useResolvedDark(): boolean {
  const theme = useSettings().theme
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')
  return theme === 'dark' || (theme === 'system' && prefersDark)
}
