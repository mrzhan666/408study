import { describe, expect, it } from 'vitest'
import { fetchGistBackup, GIST_FILE_NAME, parseGistId, pushGistBackup, type GistFetch } from './gist'
import { BACKUP_FORMAT, type BackupFile } from '../db/backup'

const sample: BackupFile = { format: BACKUP_FORMAT, version: 1, exportedAt: '2027-03-01T00:00:00.000Z', tables: { kpStatus: [{ kpId: 'DS-01.1', updatedAt: 5 }] } }
const gistBody = (content: string) => ({ files: { [GIST_FILE_NAME]: { content } } })

/** 造一个假的 fetch：按 url/method 返回预设响应 */
function fakeFetch(handler: (url: string, init?: RequestInit) => { status: number; body?: unknown }): GistFetch {
  return async (url, init) => {
    const { status, body } = handler(url, init)
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as Response
  }
}

describe('parseGistId', () => {
  it('从链接或裸 id 取出 gist id', () => {
    expect(parseGistId('https://gist.github.com/mrzhan666/1a2b3c4d5e6f7a8b9c0d')).toBe('1a2b3c4d5e6f7a8b9c0d')
    expect(parseGistId('1a2b3c4d5e6f7a8b9c0d')).toBe('1a2b3c4d5e6f7a8b9c0d')
    expect(parseGistId('  https://gist.github.com/user/ABCDEF0123456789abcd  ')).toBe('ABCDEF0123456789abcd')
  })

  it('空、乱码、普通网址返回 null', () => {
    expect(parseGistId('')).toBeNull()
    expect(parseGistId('   ')).toBeNull()
    expect(parseGistId('hello')).toBeNull()
    expect(parseGistId('https://github.com/user/repo')).toBeNull()
  })
})

describe('fetchGistBackup', () => {
  it('读到合法的备份文件', async () => {
    const fetcher = fakeFetch(() => ({ status: 200, body: gistBody(JSON.stringify(sample)) }))
    expect(await fetchGistBackup({ token: 't', gistId: 'g' }, fetcher)).toEqual(sample)
  })

  it('Gist 里没有备份文件、内容不是备份时返回 null', async () => {
    expect(await fetchGistBackup({ token: 't', gistId: 'g' }, fakeFetch(() => ({ status: 200, body: { files: {} } })))).toBeNull()
    expect(await fetchGistBackup({ token: 't', gistId: 'g' }, fakeFetch(() => ({ status: 200, body: gistBody('not json') })))).toBeNull()
    expect(await fetchGistBackup({ token: 't', gistId: 'g' }, fakeFetch(() => ({ status: 200, body: gistBody('{"format":"other"}') })))).toBeNull()
  })

  it('未配置时抛错；401 / 404 给出中文提示', async () => {
    await expect(fetchGistBackup({ token: '', gistId: null }, fakeFetch(() => ({ status: 200 })))).rejects.toThrow(/还没有配置/)
    await expect(fetchGistBackup({ token: 't', gistId: 'g' }, fakeFetch(() => ({ status: 401 })))).rejects.toThrow(/Token 无效/)
    await expect(fetchGistBackup({ token: 't', gistId: 'g' }, fakeFetch(() => ({ status: 404 })))).rejects.toThrow(/找不到这个 Gist/)
  })
})

describe('pushGistBackup', () => {
  it('没有 gistId 时新建 Secret Gist 并返回 id', async () => {
    let created: unknown = null
    const fetcher = fakeFetch((url, init) => {
      if (url.endsWith('/gists') && init?.method === 'POST') {
        created = JSON.parse(String(init.body))
        return { status: 201, body: { id: 'new-gist', html_url: 'https://gist.github.com/x/new-gist' } }
      }
      return { status: 500 }
    })
    const result = await pushGistBackup({ token: 't', gistId: null }, sample, fetcher)
    expect(result).toEqual({ gistId: 'new-gist', url: 'https://gist.github.com/x/new-gist' })
    // 新建的是私有 Gist，且写入了备份内容
    const body = created as { public: boolean; files: Record<string, { content: string }> }
    expect(body.public).toBe(false)
    expect(body.files[GIST_FILE_NAME].content).toContain(BACKUP_FORMAT)
  })

  it('已有 gistId 时用 PATCH 更新', async () => {
    let method = ''
    const fetcher = fakeFetch((_url, init) => {
      method = String(init?.method)
      return { status: 200, body: { html_url: 'u' } }
    })
    const result = await pushGistBackup({ token: 't', gistId: 'old' }, sample, fetcher)
    expect(method).toBe('PATCH')
    expect(result.gistId).toBe('old')
  })

  it('没有 token 时抛错', async () => {
    await expect(pushGistBackup({ token: '', gistId: null }, sample, fakeFetch(() => ({ status: 201 })))).rejects.toThrow(/Token/)
  })
})
