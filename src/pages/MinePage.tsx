import { Link } from 'react-router'
import { ChevronRight, Target } from 'lucide-react'
import { MORE_ITEMS } from '../app/nav'
import { useSettings } from '../db/settings'
import { daysUntil, formatDateCN } from '../lib/countdown'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { Badge } from '../components/ui/Badge'
import { Card } from '../components/ui/Card'

/** 手机端"我的"：倒计时 + 其余功能入口 */
export default function MinePage() {
  useDocumentTitle('我的')
  const settings = useSettings()
  const days = daysUntil(settings.examDate)

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <section aria-label="考试倒计时" className="flex items-center gap-4 rounded-2xl bg-zinc-900 px-5 py-5 text-white">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
          <Target className="size-6" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          {Number.isNaN(days) ? (
            <p className="text-lg font-bold">尚未设置考试日期</p>
          ) : (
            <p className="text-lg font-bold tabular-nums">
              {days > 0 ? (
                <>
                  距离考试还有 <span className="text-2xl">{days}</span> 天
                </>
              ) : days === 0 ? (
                '今天考试，加油！'
              ) : (
                <>考试已结束 {-days} 天</>
              )}
            </p>
          )}
          <p className="mt-0.5 text-xs text-zinc-400">
            {formatDateCN(settings.examDate)} · 目标 {settings.targetScore} 分
          </p>
        </div>
      </section>

      <Card>
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {MORE_ITEMS.map((item) => (
            <li key={item.to}>
              <Link
                to={item.to}
                className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-600 dark:hover:bg-zinc-800"
              >
                <item.icon className="size-[18px] shrink-0 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
                <span className="flex-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">{item.label}</span>
                {item.milestone && <Badge tone="zinc">{item.milestone}</Badge>}
                <ChevronRight className="size-4 text-zinc-400" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <p className="text-center text-xs leading-relaxed text-zinc-400 dark:text-zinc-500">
        学习数据保存在这台设备的浏览器里，可在"设置"中导出备份。
      </p>
    </div>
  )
}
