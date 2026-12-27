import { useState } from 'react'
import { Bot, TriangleAlert } from 'lucide-react'
import { clearAiConfig, loadAiConfig, saveAiConfig } from '../../db/aiConfig'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { cn } from '../../lib/cn'

const inputClass =
  'mt-1.5 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-2 focus:outline-offset-1 focus:outline-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100'
const labelClass = 'text-sm font-medium text-zinc-700 dark:text-zinc-300'

/**
 * AI 答疑助手配置（M7 预留）。
 * 这一版只保存配置到本机，不接入模型、不发起任何网络请求；真正启用需另行确认。
 */
export function AiSection() {
  const [config, setConfig] = useState(loadAiConfig)
  const [notice, setNotice] = useState<string | null>(null)

  const save = () => {
    setConfig(saveAiConfig(config))
    setNotice('已保存到本机（功能尚未启用，不会发起任何请求）')
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="blue">
          <Bot className="mr-1 size-3" aria-hidden="true" />
          预留功能
        </Badge>
        <span className="text-sm text-zinc-500 dark:text-zinc-400">尚未接入任何模型，也不会向任何服务器发送数据。</span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
        这里预先放置答疑助手的接口配置。填写后仅保存在本机浏览器，供以后启用时使用。是否接入、接入哪家模型，需要确认后再实现。
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>接口地址（OpenAI 兼容）</span>
          <input value={config.baseUrl} onChange={(e) => setConfig({ ...config, baseUrl: e.target.value })} placeholder="https://api.openai.com/v1" className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>模型名称</span>
          <input value={config.model} onChange={(e) => setConfig({ ...config, model: e.target.value })} placeholder="gpt-4o-mini" className={inputClass} />
        </label>
        <label className="block sm:col-span-2">
          <span className={labelClass}>API Key</span>
          <input type="password" autoComplete="off" value={config.apiKey} onChange={(e) => setConfig({ ...config, apiKey: e.target.value })} placeholder="sk-…" className={inputClass} />
        </label>
      </div>

      <p className="mt-3 flex items-start gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
        API Key 只保存在本机浏览器，不会写进备份文件、也不会被同步。共享电脑请谨慎填写。
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={save}>保存配置</Button>
        <Button
          variant="ghost"
          onClick={() => {
            clearAiConfig()
            setConfig(loadAiConfig())
            setNotice('已清除本机的 AI 配置')
          }}
        >
          清除配置
        </Button>
      </div>

      {notice && (
        <p role="status" className={cn('mt-4 rounded-lg px-3 py-2.5 text-sm', 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200')}>
          {notice}
        </p>
      )}
    </div>
  )
}
