import { createBackup, restoreBackup, type BackupFile, type RestoreSummary } from './backup'
import { fetchGistBackup, parseGistId, pushGistBackup, type GistConfig, type GistFetch } from '../lib/gist'

/**
 * 多设备同步：把整份学习数据同步到一个 GitHub Secret Gist。
 *
 * - Token 和 Gist id 存在本机 localStorage，绝不写进备份，也就不会被同步到 Gist 里；
 * - 拉取用"合并"方式（新者胜 + 墓碑），不会覆盖本机较新的记录；
 * - 推送前会先拉取并合并，避免把别的设备更新的记录盖掉。
 */

const STORAGE_KEY = 'k408.gistSync'

export interface SyncConfig extends GistConfig {
  lastSyncedAt: number | null
}

const EMPTY: SyncConfig = { token: '', gistId: null, lastSyncedAt: null }

export function loadSyncConfig(): SyncConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return EMPTY
    const value = JSON.parse(raw) as Partial<SyncConfig>
    return {
      token: typeof value.token === 'string' ? value.token : '',
      gistId: typeof value.gistId === 'string' && value.gistId !== '' ? value.gistId : null,
      lastSyncedAt: typeof value.lastSyncedAt === 'number' ? value.lastSyncedAt : null,
    }
  } catch {
    return EMPTY
  }
}

export function saveSyncConfig(patch: Partial<SyncConfig>): SyncConfig {
  const next = { ...loadSyncConfig(), ...patch }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // 存储被禁用时忽略，本次同步仍可手动进行
  }
  return next
}

export function clearSyncConfig(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 忽略
  }
}

export interface SyncOutcome {
  gistId: string
  url: string
  /** 推送前是否从 Gist 拉取并合并了远端数据 */
  remoteFound: boolean
}

/** 上传本机数据。已有 Gist 则先拉取合并再推送，避免盖掉别的设备。 */
export async function pushToGist(config: SyncConfig, doFetch?: GistFetch): Promise<SyncOutcome> {
  let base: BackupFile = await createBackup()
  let remoteFound = false
  if (config.gistId) {
    const remote = await fetchGistBackup(config, doFetch)
    if (remote) {
      remoteFound = true
      await restoreBackup(remote, 'merge')
      base = await createBackup()
    }
  }
  const { gistId, url } = await pushGistBackup(config, base, doFetch)
  saveSyncConfig({ gistId, lastSyncedAt: Date.now() })
  return { gistId, url, remoteFound }
}

/** 从 Gist 拉取并与本机合并。返回写入 / 移除的记录数。 */
export async function pullFromGist(config: SyncConfig, doFetch?: GistFetch): Promise<{ summary: RestoreSummary[]; empty: boolean }> {
  const remote = await fetchGistBackup(config, doFetch)
  if (!remote) return { summary: [], empty: true }
  const summary = await restoreBackup(remote, 'merge')
  saveSyncConfig({ lastSyncedAt: Date.now() })
  return { summary, empty: false }
}

/** 双向同步：先拉取合并，再把合并后的结果推回去 */
export async function syncGist(config: SyncConfig, doFetch?: GistFetch): Promise<SyncOutcome> {
  if (!config.gistId) return pushToGist(config, doFetch)
  const remote = await fetchGistBackup(config, doFetch)
  let remoteFound = false
  if (remote) {
    remoteFound = true
    await restoreBackup(remote, 'merge')
  }
  const merged = await createBackup()
  const { gistId, url } = await pushGistBackup(config, merged, doFetch)
  saveSyncConfig({ gistId, lastSyncedAt: Date.now() })
  return { gistId, url, remoteFound }
}

/** 校验用户粘贴的 Gist 链接 / id，返回规范化的 id */
export function normalizeGistInput(input: string): string | null {
  return parseGistId(input)
}
