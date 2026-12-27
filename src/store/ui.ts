import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * 纯界面状态（不进 IndexedDB、不参与同步）：侧栏是否收起、知识树的展开状态、手机端目录抽屉。
 * 其中值得记住的两项持久化到 localStorage。
 */
interface UiState {
  sidebarCollapsed: boolean
  toggleSidebar: () => void
  /** 知识树节点展开状态，键为 subj:DS / chap:DS-03 */
  expanded: Record<string, boolean>
  setExpanded: (key: string, open: boolean) => void
  mobileTreeOpen: boolean
  setMobileTreeOpen: (open: boolean) => void
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      expanded: {},
      setExpanded: (key, open) => set((s) => ({ expanded: { ...s.expanded, [key]: open } })),
      mobileTreeOpen: false,
      setMobileTreeOpen: (open) => set({ mobileTreeOpen: open }),
    }),
    {
      name: 'k408.ui',
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed, expanded: s.expanded }),
    },
  ),
)
