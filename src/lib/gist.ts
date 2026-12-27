import { BACKUP_FORMAT, BACKUP_VERSION, type BackupFile } from '../db/backup'

/**
 * GitHub Gist 同步的底层封装。
 *
 * 用一个带 gist 权限的 Personal Access Token，把整份学习数据备份存进一个 Secret Gist，
 * 换设备时在新设备上填同一个 Token 和 Gist 链接即可拉取。数据始终以 JSON 文本存在 Gist 里。
 *
 * 这个模块只负责和 GitHub 打交道，不碰数据库，fetch 可注入以便测试。
 */

export const GIST_FILE_NAME = 'kaoyan-408-backup.json'
const API = 'https://api.github.com'
/** 网站标识，写进 Gist 描述里方便辨认 */
const DESCRIPTION = '408 学习平台的数据备份（自动同步，请勿手动编辑）'

export interface GistFetch {
  (input: string, init?: RequestInit): Promise<Response>
}

export interface GistConfig {
  token: string
  /** Gist 的 id；为空表示还没有创建 */
  gistId: string | null
}

function headers(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  }
}

/** 把 GitHub 的错误响应转成一句中文 */
async function describeError(response: Response): Promise<string> {
  let detail = ''
  try {
    const body = (await response.json()) as { message?: string; errors?: { message?: string }[] }
    detail = body.message ?? body.errors?.map((e) => e.message).join('；') ?? ''
  } catch {
    // 忽略解析失败
  }
  if (response.status === 401) return 'Token 无效或已过期，请检查设置里的 GitHub Token'
  if (response.status === 403) return `GitHub 拒绝了请求（403）${detail ? `：${detail}` : '，可能是 Token 权限不足或触发了速率限制'}`
  if (response.status === 404) return '找不到这个 Gist，可能已被删除，或 Token 无权访问'
  return `GitHub 返回了错误（${response.status}）${detail ? `：${detail}` : ''}`
}

/** 读取 Gist 里的备份内容；没有文件或内容不是合法备份时返回 null */
export async function fetchGistBackup(config: GistConfig, doFetch: GistFetch = fetch): Promise<BackupFile | null> {
  if (!config.token || !config.gistId) throw new Error('还没有配置 GitHub Token 和 Gist')
  const response = await doFetch(`${API}/gists/${encodeURIComponent(config.gistId)}`, { headers: headers(config.token) })
  if (!response.ok) throw new Error(await describeError(response))
  const gist = (await response.json()) as { files?: Record<string, { content?: string }> }
  const content = gist.files?.[GIST_FILE_NAME]?.content
  if (!content) return null
  try {
    const parsed = JSON.parse(content) as BackupFile
    return parsed && typeof parsed === 'object' && parsed.format === BACKUP_FORMAT ? parsed : null
  } catch {
    return null
  }
}

export interface PushResult {
  gistId: string
  url: string
}

/**
 * 把备份写入 Gist：已有 gistId 就更新，否则新建一个 Secret Gist 并返回它的 id。
 */
export async function pushGistBackup(config: GistConfig, backup: BackupFile, doFetch: GistFetch = fetch): Promise<PushResult> {
  if (!config.token) throw new Error('请先填写 GitHub Token')
  const content = JSON.stringify(backup, null, 2)
  if (config.gistId) {
    const response = await doFetch(`${API}/gists/${encodeURIComponent(config.gistId)}`, {
      method: 'PATCH',
      headers: headers(config.token),
      body: JSON.stringify({ description: DESCRIPTION, files: { [GIST_FILE_NAME]: { content } } }),
    })
    if (!response.ok) throw new Error(await describeError(response))
    return { gistId: config.gistId, url: (await response.json()).html_url ?? '' }
  }
  const response = await doFetch(`${API}/gists`, {
    method: 'POST',
    headers: headers(config.token),
    body: JSON.stringify({ description: DESCRIPTION, public: false, files: { [GIST_FILE_NAME]: { content } } }),
  })
  if (!response.ok) throw new Error(await describeError(response))
  const created = (await response.json()) as { id: string; html_url: string }
  return { gistId: created.id, url: created.html_url }
}

/** 从 Gist 链接或裸 id 里取出 gist id；识别不出时为 null */
export function parseGistId(input: string): string | null {
  const trimmed = input.trim()
  if (trimmed === '') return null
  const match = /gist\.github\.com\/[^/]+\/([0-9a-f]+)/i.exec(trimmed) ?? /^([0-9a-f]{20,})$/i.exec(trimmed)
  return match ? match[1] : null
}

/** 构造一份"空"备份用于首次创建 Gist（一般用不到，保留给测试与兜底） */
export function emptyBackup(): BackupFile {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tables: {} }
}
