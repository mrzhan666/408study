import { useKpStatusList, setKpStatus, KP_STATUS_LABELS, KP_STATUS_VALUES } from '../../db/kpStatus'
import { SegmentedControl } from '../ui/SegmentedControl'

/** 手动切换知识点的掌握状态（未开始 / 学习中 / 已掌握 / 需复习） */
export function KpStatusControl({ kpId }: { kpId: string }) {
  const statusList = useKpStatusList()
  const record = statusList?.find((r) => r.kpId === kpId)
  const value = record?.status ?? 'not_started'

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-zinc-500 dark:text-zinc-400">掌握状态</span>
      <SegmentedControl
        ariaLabel="掌握状态"
        options={KP_STATUS_VALUES.map((status) => ({ value: status, label: KP_STATUS_LABELS[status] }))}
        value={value}
        onChange={(next) => void setKpStatus(kpId, next)}
      />
      {record?.manual && <span className="text-xs text-zinc-400 dark:text-zinc-500">已手动设置</span>}
    </div>
  )
}
