/**
 * 全局搜索的纯函数。中文没有词的边界，这里采用"多关键词 + 子串匹配"：
 * 空格分开的每个关键词都必须命中（不区分大小写），再按命中位置打分排序。
 */

export interface Searchable {
  /** 标题，如知识点名称 */
  title: string
  /** 正文，如考点简介、题干 */
  text: string
  /** 额外的匹配字段，如 id、标签 */
  keywords?: string
}

export interface SearchHit<T> {
  item: T
  score: number
  /** 第一处命中的上下文片段 */
  snippet: string
}

export function splitQuery(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean)
}

function scoreTerm(doc: Searchable, term: string): number {
  const title = doc.title.toLowerCase()
  const text = doc.text.toLowerCase()
  const keywords = (doc.keywords ?? '').toLowerCase()
  if (title === term) return 100
  if (title.startsWith(term)) return 80
  if (title.includes(term)) return 60
  let score = text.includes(term) ? 30 : 0
  if (keywords.includes(term)) score += 20
  return score
}

/** 返回按相关度排序的命中结果；query 为空时返回空数组 */
export function searchItems<T extends Searchable>(items: readonly T[], query: string, limit = 30): SearchHit<T>[] {
  const terms = splitQuery(query)
  if (terms.length === 0) return []
  const hits: SearchHit<T>[] = []
  for (const item of items) {
    let score = 0
    let matchedAll = true
    for (const term of terms) {
      const termScore = scoreTerm(item, term)
      if (termScore === 0) {
        matchedAll = false
        break
      }
      score += termScore
    }
    if (matchedAll) hits.push({ item, score, snippet: makeSnippet(item.text, terms[0]) })
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit)
}

/** 取第一处命中位置附近的一段文字作为摘要，顺带去掉常见的 Markdown 符号 */
export function makeSnippet(text: string, term: string, radius = 30): string {
  const plain = text
    .replace(/```[\s\S]*?```/g, ' （代码略） ')
    .replace(/[`*#>|_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const index = plain.toLowerCase().indexOf(term.toLowerCase())
  if (index < 0) return plain.length > radius * 2 ? `${plain.slice(0, radius * 2)}…` : plain
  const start = Math.max(0, index - radius)
  const end = Math.min(plain.length, index + term.length + radius)
  return `${start > 0 ? '…' : ''}${plain.slice(start, end)}${end < plain.length ? '…' : ''}`
}
