import { useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CheckCircle2, CircleAlert, Download, TriangleAlert, Upload } from 'lucide-react'
import {
  countBackupRecords,
  createBackup,
  downloadBackup,
  parseBackup,
  restoreBackup,
  SYNCED_TABLE_LABELS,
  type BackupFile,
} from '../db/backup'
import { db } from '../db/schema'
import { DEFAULT_EXAM_DATE, DEFAULT_TARGET_SCORE, updateSettings, useSettings } from '../db/settings'
import { useTheme } from '../hooks/useTheme'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { isValidIsoDate } from '../lib/time'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { SyncSection } from '../components/settings/SyncSection'
import { AiSection } from '../components/settings/AiSection'
import { cn } from '../lib/cn'

const inputClass =
  'mt-1.5 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-2 focus:outline-offset-1 focus:outline-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100'
const labelClass = 'text-sm font-medium text-zinc-700 dark:text-zinc-300'

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <div className="px-5 pt-5 pb-2">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>
        {description && <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{description}</p>}
      </div>
      <div className="px-5 pb-5">{children}</div>
    </Card>
  )
}

type Notice = { kind: 'ok' | 'error'; text: string }

function NoticeBar({ notice }: { notice: Notice | null }) {
  if (!notice) return null
  const Icon = notice.kind === 'ok' ? CheckCircle2 : CircleAlert
  return (
    <div
      role="status"
      className={cn(
        'mt-4 flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm',
        notice.kind === 'ok'
          ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
          : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-200',
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{notice.text}</span>
    </div>
  )
}

function ExamSection() {
  const settings = useSettings()
  const [dateError, setDateError] = useState(false)

  const onDateChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    if (!isValidIsoDate(value)) {
      setDateError(true)
      return
    }
    setDateError(false)
    void updateSettings({ examDate: value })
  }

  const onScoreChange = (e: ChangeEvent<HTMLInputElement>) => {
    const n = Math.round(Number(e.target.value))
    if (!Number.isFinite(n)) return
    void updateSettings({ targetScore: Math.min(150, Math.max(0, n)) })
  }

  return (
    <Section title="考试信息" description="考试日期用于首页倒计时；目标分数用于模考成绩报告中的对比。">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>考试日期</span>
          <input type="date" value={settings.examDate} onChange={onDateChange} className={inputClass} />
          {dateError && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">日期格式不正确</span>}
        </label>
        <label className="block">
          <span className={labelClass}>目标分数（满分 150）</span>
          <input type="number" min={0} max={150} step={1} value={settings.targetScore} onChange={onScoreChange} className={inputClass} />
        </label>
      </div>
      {(settings.examDate !== DEFAULT_EXAM_DATE || settings.targetScore !== DEFAULT_TARGET_SCORE) && (
        <button
          type="button"
          onClick={() => void updateSettings({ examDate: DEFAULT_EXAM_DATE, targetScore: DEFAULT_TARGET_SCORE })}
          className="mt-4 cursor-pointer text-sm text-blue-600 hover:underline dark:text-blue-400"
        >
          恢复默认（{DEFAULT_EXAM_DATE} / {DEFAULT_TARGET_SCORE} 分）
        </button>
      )}
    </Section>
  )
}

function AppearanceSection() {
  const { theme, setTheme } = useTheme()
  return (
    <Section title="外观">
      <div className="flex flex-wrap items-center gap-3">
        <span className={labelClass}>主题</span>
        <SegmentedControl
          ariaLabel="主题"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'light', label: '浅色' },
            { value: 'dark', label: '深色' },
            { value: 'system', label: '跟随系统' },
          ]}
        />
      </div>
    </Section>
  )
}

function StorageSection() {
  const counts = useLiveQuery(() =>
    Promise.all([db.kpStatus.count(), db.studySessions.count(), db.attempts.count(), db.userQuestions.count()]),
  )
  const stats = [
    { label: '有学习记录的知识点', value: counts?.[0] },
    { label: '学习天数', value: counts?.[1] },
    { label: '做题记录', value: counts?.[2] },
    { label: '我录入的题目', value: counts?.[3] },
  ]
  return (
    <Section title="存储概况" description="所有数据只保存在这台设备的浏览器（IndexedDB）里，不会上传到任何服务器。">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-zinc-100 px-3 py-2.5 dark:bg-zinc-800/60">
            <dd className="text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{s.value ?? '–'}</dd>
            <dt className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{s.label}</dt>
          </div>
        ))}
      </dl>
    </Section>
  )
}

function BackupSection() {
  const [notice, setNotice] = useState<Notice | null>(null)
  const [pending, setPending] = useState<{ backup: BackupFile; fileName: string } | null>(null)
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const exportNow = async () => {
    try {
      downloadBackup(await createBackup())
      setNotice({ kind: 'ok', text: '已导出备份文件，请妥善保存。' })
    } catch (err) {
      setNotice({ kind: 'error', text: `导出失败：${(err as Error).message}` })
    }
  }

  const pickFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // 允许再次选择同一个文件
    if (!file) return
    try {
      setPending({ backup: parseBackup(await file.text()), fileName: file.name })
      setNotice(null)
    } catch (err) {
      setPending(null)
      setNotice({ kind: 'error', text: `无法读取：${(err as Error).message}` })
    }
  }

  const confirmImport = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const summary = await restoreBackup(pending.backup, mode)
      const written = summary.reduce((n, s) => n + s.written, 0)
      const removed = summary.reduce((n, s) => n + s.removed, 0)
      setNotice({ kind: 'ok', text: `导入完成：写入 ${written} 条记录，移除 ${removed} 条记录。` })
      setPending(null)
    } catch (err) {
      setNotice({ kind: 'error', text: `导入失败：${(err as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  const records = pending ? countBackupRecords(pending.backup) : {}

  return (
    <Section title="数据备份与恢复" description="备份文件是普通的 JSON 文本。换设备时，在旧设备导出、在新设备导入即可。">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void exportNow()}>
          <Download className="size-4" aria-hidden="true" />
          导出备份
        </Button>
        <Button variant="secondary" onClick={() => fileRef.current?.click()}>
          <Upload className="size-4" aria-hidden="true" />
          导入备份
        </Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void pickFile(e)} />
      </div>

      {pending && (
        <div className="mt-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            待导入：{pending.fileName}
            <span className="ml-2 text-xs font-normal text-zinc-500 dark:text-zinc-400">
              导出于 {new Date(pending.backup.exportedAt).toLocaleString('zh-CN')}
            </span>
          </p>
          <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-zinc-600 sm:grid-cols-3 dark:text-zinc-400">
            {Object.entries(records).map(([table, n]) => (
              <li key={table}>
                {SYNCED_TABLE_LABELS[table as keyof typeof SYNCED_TABLE_LABELS] ?? table}：<span className="tabular-nums">{n}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className={labelClass}>导入方式</span>
            <SegmentedControl
              ariaLabel="导入方式"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'merge', label: '与现有数据合并' },
                { value: 'replace', label: '清空后替换' },
              ]}
            />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            {mode === 'merge'
              ? '合并：两边的记录都保留，同一条以更新时间较新的为准，已删除的记录保持删除。'
              : '替换：先清空这台设备上的全部学习数据，再写入备份内容。此操作无法撤销。'}
          </p>

          {mode === 'replace' && (
            <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-orange-700 dark:text-orange-300">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              将删除本机现有的全部学习数据，请确认备份文件是正确的。
            </p>
          )}

          <div className="mt-4 flex gap-2">
            <Button variant={mode === 'replace' ? 'danger' : 'primary'} disabled={busy} onClick={() => void confirmImport()}>
              {busy ? '导入中…' : '确认导入'}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setPending(null)}>
              取消
            </Button>
          </div>
        </div>
      )}

      <NoticeBar notice={notice} />
    </Section>
  )
}

export default function SettingsPage() {
  useDocumentTitle('设置')
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold text-zinc-900 lg:text-3xl dark:text-zinc-50">设置</h1>
      <ExamSection />
      <AppearanceSection />
      <StorageSection />
      <BackupSection />
      <Section title="多设备同步（GitHub Gist）" description="把数据同步到一个私密 Gist，在手机和电脑之间保持一致。">
        <SyncSection />
      </Section>
      <Section title="AI 答疑助手（预留）" description="提前放置接口配置，功能尚未启用。">
        <AiSection />
      </Section>
    </div>
  )
}
