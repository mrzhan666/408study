import type { LucideIcon } from 'lucide-react'
import {
  BookOpen,
  CalendarDays,
  ChartColumn,
  Clapperboard,
  FolderCog,
  House,
  Layers,
  LibraryBig,
  NotebookPen,
  PencilLine,
  Settings,
  Timer,
  User,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** 尚未上线的模块：标注计划在哪个里程碑交付 */
  milestone?: string
  /** 占位页上的一句话说明 */
  description?: string
}

/** 桌面端侧边栏的全部入口 */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: '首页', icon: House },
  { to: '/learn', label: '知识体系', icon: BookOpen },
  { to: '/practice', label: '刷题', icon: PencilLine },
  { to: '/questions', label: '题库', icon: LibraryBig },
  { to: '/exam', label: '真题模考', icon: Timer },
  { to: '/mistakes', label: '错题本', icon: NotebookPen },
  { to: '/stats', label: '学习数据', icon: ChartColumn },
  { to: '/plan', label: '学习计划', icon: CalendarDays },
  { to: '/cheatsheet', label: '速查与背诵', icon: Layers },
  { to: '/visual', label: '可视化', icon: Clapperboard, milestone: 'M6', description: '算法与过程的交互动画演示和小工具。' },
  { to: '/admin', label: '内容管理', icon: FolderCog },
  { to: '/settings', label: '设置', icon: Settings },
]

/** 手机端底部标签栏（五个） */
export const MOBILE_TABS: readonly NavItem[] = [
  { to: '/', label: '首页', icon: House },
  { to: '/learn', label: '学习', icon: BookOpen },
  { to: '/practice', label: '刷题', icon: PencilLine },
  { to: '/exam', label: '模考', icon: Timer },
  { to: '/me', label: '我的', icon: User },
]

/** "我的"页面里的入口 */
export const MORE_ITEMS: readonly NavItem[] = [
  { to: '/questions', label: '题库', icon: LibraryBig },
  { to: '/mistakes', label: '错题本', icon: NotebookPen },
  { to: '/stats', label: '学习数据', icon: ChartColumn },
  { to: '/plan', label: '学习计划', icon: CalendarDays },
  { to: '/cheatsheet', label: '速查与背诵', icon: Layers, milestone: 'M4' },
  { to: '/visual', label: '可视化', icon: Clapperboard, milestone: 'M6' },
  { to: '/admin', label: '内容管理', icon: FolderCog },
  { to: '/settings', label: '设置', icon: Settings },
]
