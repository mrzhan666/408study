export interface TocItem {
  /** 锚点 id：用标题所在行号，与渲染时给标题加的 id 对应 */
  id: string
  text: string
  depth: number
  line: number
}

/** 去掉行内代码、加粗、链接等标记，只留纯文本 */
function plainText(heading: string): string {
  return heading
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[*_~]+/g, '')
    .trim()
}

/**
 * 从 Markdown 源文本提取标题（默认只取二级标题），用于生成知识点页右侧的目录。
 * 代码围栏（``` 包裹）里的行不算标题；id 用标题所在的行号（从 1 开始）。
 */
export function extractToc(markdown: string, maxDepth = 2): TocItem[] {
  const items: TocItem[] = []
  let inFence = false
  const lines = markdown.split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (!m || m[1].length > maxDepth) continue
    items.push({ id: `l${i + 1}`, text: plainText(m[2]), depth: m[1].length, line: i + 1 })
  }
  return items
}

/** 标题锚点 id 与 extractToc 保持一致 */
export function headingAnchorId(line: number | undefined): string | undefined {
  return line === undefined ? undefined : `l${line}`
}
