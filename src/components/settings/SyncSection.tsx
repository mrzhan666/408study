import { useState } from 'react'
import { CloudDownload, CloudUpload, RefreshCw, TriangleAlert } from 'lucide-react'
import { clearSyncConfig, loadSyncConfig, normalizeGistInput, pullFromGist, pushToGist, saveSyncConfig, syncGist } from '../../db/sync'
import { formatDateTime } from '../../lib/time'
import { Button } from '../ui/Button'
import { cn } from '../../lib/cn'

const inputClass =
  'mt-1.5 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-2 focus:outline-offset-1 focus:outline-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100'
const labelClass = 'text-sm font-medium text-zinc-700 dark:text-zinc-300'

type Notice = { kind: 'ok' | 'error'; text: string }

/**
 * 多设备同步（GitHub Gist）。
 * Token 与 Gist 只存在本机浏览器，不会写进备份，也不会被同步到 Gist 里。
 */
export function SyncSection() {
  const [config, setConfig] = useState(loadSyncConfig)
  const [token, setToken] = useState(config.token)
  const [gistInput, setGistInput] = useState(config.gistId ?? '')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState<'push' | 'pull' | 'sync' | null>(null)

  const saveFields = () => {
    const gistId = gistInput.trim() === '' ? null : normalizeGistInput(gistInput)
    const next = saveSyncConfig({ token: token.trim(), gistId })
    setConfig(next)
    return next
  }

  const run = async (kind: 'push' | 'pull' | 'sync') => {
    const current = saveFields()
    if (!current.token) {
      setNotice({ kind: 'error', text: '请先填写 GitHub Token。' })
      return
    }
    if (kind !== 'push' && !current.gistId) {
      setNotice({ kind: 'error', text: '请先填写 Gist 链接或 id（首次上传会自动创建）。' })
      return
    }
    setBusy(kind)
    setNotice(null)
    try {
      if (kind === 'pull') {
        const { summary, empty } = await pullFromGist(current)
        if (empty) {
          setNotice({ kind: 'error', text: 'Gist 里还没有备份文件，无法恢复。' })
        } else {
          const written = summary.reduce((n, s) => n + s.written, 0)
          const removed = summary.reduce((n, s) => n + s.removed, 0)
          setNotice({ kind: 'ok', text: `已从 Gist 恢复并合并：写入 ${written} 条，移除 ${removed} 条。` })
        }
        setConfig(loadSyncConfig())
        return
      }
      const outcome = kind === 'push' ? await pushToGist(current) : await syncGist(current)
      setConfig(loadSyncConfig())
      setNotice({
        kind: 'ok',
        text:
          kind === 'push'
            ? `已上传到 Gist${outcome.remoteFound ? '（已先合并远端数据）' : ''}。`
            : `同步完成${outcome.remoteFound ? '（已合并远端数据）' : '（首次创建 Gist）'}。`,
      })
    } catch (err) {
      setNotice({ kind: 'error', text: `同步失败：${(err as Error).message}` })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        用一个带 <code className="rounded bg-zinc-100 px-1 text-xs dark:bg-zinc-800">gist</code> 权限的 GitHub Personal Access Token，把学习数据同步到一个
        <b>私密 Gist</b>。换设备时在新设备上填同样的 Token 和 Gist 链接，点"从 Gist 恢复"即可。Token 和链接只保存在本机浏览器，不会写进备份文件。
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>GitHub Token</span>
          <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="ghp_…" className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>
            Gist 链接或 id<span className="ml-1 text-xs font-normal text-zinc-400">（留空则首次上传时自动创建）</span>
          </span>
          <input value={gistInput} onChange={(e) => setGistInput(e.target.value)} placeholder="https://gist.github.com/…" className={inputClass} />
        </label>
      </div>

      <p className="mt-3 flex items-start gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
        Token 等同于你的 GitHub 访问权限，请只在自己的设备上填写；共享电脑用完后可点"清除本机配置"。
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" disabled={busy !== null} onClick={() => void run('sync')}>
          <RefreshCw className={cn('size-4', busy === 'sync' && 'animate-spin')} aria-hidden="true" />
          {busy === 'sync' ? '同步中…' : '双向同步'}
        </Button>
        <Button disabled={busy !== null} onClick={() => void run('push')}>
          <CloudUpload className="size-4" aria-hidden="true" />
          {busy === 'push' ? '上传中…' : '上传到 Gist'}
        </Button>
        <Button variant="secondary" disabled={busy !== null} onClick={() => void run('pull')}>
          <CloudDownload className={cn('size-4', busy === 'pull' && 'animate-pulse')} aria-hidden="true" />
          {busy === 'pull' ? '恢复中…' : '从 Gist 恢复'}
        </Button>
        <Button
          variant="ghost"
          disabled={busy !== null}
          onClick={() => {
            clearSyncConfig()
            setToken('')
            setGistInput('')
            setConfig(loadSyncConfig())
            setNotice({ kind: 'ok', text: '已清除本机的 Token 和 Gist 配置（Gist 本身不会被删除）。' })
          }}
        >
          清除本机配置
        </Button>
      </div>

      <p className="mt-3 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
        {config.gistId ? (
          <>
            当前 Gist：<span className="font-mono">{config.gistId}</span>
            {config.lastSyncedAt && <> · 上次同步 {formatDateTime(config.lastSyncedAt)}</>}
          </>
        ) : (
          '尚未关联 Gist。'
        )}
      </p>

      {notice && (
        <div
          role="status"
          className={cn(
            'mt-4 rounded-lg px-3 py-2.5 text-sm',
            notice.kind === 'ok' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-200',
          )}
        >
          {notice.text}
        </div>
      )}
    </div>
  )
}
