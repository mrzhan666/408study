/**
 * AI 答疑助手的预留接口（P2，M7 再实现）。第一版不接入任何模型，也不发起任何网络请求。
 * 约定：实现本接口并注册到 aiProviders 即可接入；对话记录存 IndexedDB 的 aiThreads 表。
 */

export type AiRole = 'system' | 'user' | 'assistant'

export interface AiMessage {
  role: AiRole
  content: string
}

export interface AiStreamInput {
  /** 对话历史（按时间顺序） */
  messages: AiMessage[]
  /** 附带的上下文，例如当前知识点的讲解、题目与解析 */
  context?: string
}

export interface AiProvider {
  id: string
  name: string
  /** 流式输出：每收到一段文本就调用一次 onDelta，全部输出完后 resolve */
  stream(input: AiStreamInput, onDelta: (text: string) => void, signal?: AbortSignal): Promise<void>
}

/** 已注册的服务商（目前为空） */
export const aiProviders: AiProvider[] = []
