import type { LucideIcon } from 'lucide-react'
import {
  BookOpen,
  CalendarDays,
  ChartColumn,
  Clapperboard,
  FolderCog,
  House,
  Layers,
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
  { to: '/practice', label: '刷题', icon: PencilLine, milestone: 'M2', description: '按科目、章节、知识点刷题，即时判分并显示解析，支持键盘操作。' },
  { to: '/exam', label: '真题模考', icon: Timer, milestone: 'M3', description: '180 分钟限时模考，自动判分并生成成绩报告。真题由你在内容管理中导入。' },
  { to: '/mistakes', label: '错题本', icon: NotebookPen, milestone: 'M3', description: '错题自动收录，按 1 / 3 / 7 / 15 / 30 天的间隔安排复习。' },
  { to: '/stats', label: '学习数据', icon: ChartColumn, milestone: 'M4', description: '做题量、正确率、四科掌握度、趋势与热力图。' },
  { to: '/plan', label: '学习计划', icon: CalendarDays, milestone: 'M4', description: '基础 / 强化 / 冲刺三阶段，每周任务与今日打卡。' },
  { to: '/cheatsheet', label: '速查与背诵', icon: Layers, milestone: 'M4', description: '公式与结论速查表，以及可翻转的背诵卡片。' },
  { to: '/visual', label: '可视化', icon: Clapperboard, milestone: 'M6', description: '算法与过程的交互动画演示和小工具。' },
  { to: '/admin', label: '内容管理', icon: FolderCog, milestone: 'M2', description: '题目录入、粘贴导入、导出，以及内容修改说明。' },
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
  { to: '/mistakes', label: '错题本', icon: NotebookPen, milestone: 'M3' },
  { to: '/stats', label: '学习数据', icon: ChartColumn, milestone: 'M4' },
  { to: '/plan', label: '学习计划', icon: CalendarDays, milestone: 'M4' },
  { to: '/cheatsheet', label: '速查与背诵', icon: Layers, milestone: 'M4' },
  { to: '/visual', label: '可视化', icon: Clapperboard, milestone: 'M6' },
  { to: '/admin', label: '内容管理', icon: FolderCog, milestone: 'M2' },
  { to: '/settings', label: '设置', icon: Settings },
]
