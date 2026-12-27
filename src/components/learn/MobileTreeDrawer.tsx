import { useEffect } from 'react'
import { X } from 'lucide-react'
import { useUiStore } from '../../store/ui'
import { KnowledgeTree } from './KnowledgeTree'

/** 手机端的全屏目录抽屉：点遮罩、关闭按钮、Esc 或选中知识点后关闭 */
export function MobileTreeDrawer({ selectedKpId }: { selectedKpId: string | null }) {
  const open = useUiStore((s) => s.mobileTreeOpen)
  const setOpen = useUiStore((s) => s.setMobileTreeOpen)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    // 打开期间禁止背景页面滚动
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previous
    }
  }, [open, setOpen])

  if (!open) return null

  return (
    <div role="dialog" aria-modal="true" aria-label="知识体系目录" className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0 bg-zinc-950/50" onClick={() => setOpen(false)} aria-hidden="true" />
      <div className="absolute inset-y-0 left-0 w-[86%] max-w-sm overflow-y-auto bg-white p-3 shadow-xl dark:bg-zinc-900">
        <div className="mb-3 flex items-center justify-between px-2">
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">知识体系</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="关闭目录"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <KnowledgeTree selectedKpId={selectedKpId} onNavigate={() => setOpen(false)} />
      </div>
    </div>
  )
}
