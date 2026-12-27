/**
 * AI 答疑助手的本机配置（M7 预留）。
 *
 * 这一版只保存配置，不接入任何模型、不发起任何网络请求。
 * API Key 与地址只存在本机 localStorage，绝不写进备份、也不会被同步出去。
 * 真正接入需要用户确认后再实现（见 lib/ai/provider.ts 的 AiProvider 接口）。
 */

const STORAGE_KEY = 'k408.aiConfig'

export interface AiConfig {
  provider: string
  /** 接口地址（OpenAI 兼容），默认官方 */
  baseUrl: string
  apiKey: string
  model: string
}

const DEFAULTS: AiConfig = {
  provider: 'openai-compatible',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
}

export function loadAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULTS }
    const value = JSON.parse(raw) as Partial<AiConfig>
    return {
      provider: typeof value.provider === 'string' ? value.provider : DEFAULTS.provider,
      baseUrl: typeof value.baseUrl === 'string' && value.baseUrl !== '' ? value.baseUrl : DEFAULTS.baseUrl,
      apiKey: typeof value.apiKey === 'string' ? value.apiKey : '',
      model: typeof value.model === 'string' && value.model !== '' ? value.model : DEFAULTS.model,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveAiConfig(patch: Partial<AiConfig>): AiConfig {
  const next = { ...loadAiConfig(), ...patch }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // 存储被禁用时忽略
  }
  return next
}

export function clearAiConfig(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 忽略
  }
}

/** 是否已经填好可用的配置（仅用于界面提示，不代表功能已启用） */
export function aiConfigReady(config: AiConfig): boolean {
  return config.apiKey.trim() !== '' && config.model.trim() !== '' && config.baseUrl.trim() !== ''
}
