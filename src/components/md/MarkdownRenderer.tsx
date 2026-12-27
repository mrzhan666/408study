import {
  Children,
  isValidElement,
  useState,
  type ComponentProps,
  type ComponentPropsWithoutRef,
  type ReactElement,
} from 'react'
import ReactMarkdown, { type Components, type ExtraProps } from 'react-markdown'
import { Link } from 'react-router'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeHighlight from 'rehype-highlight'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import armasm from 'highlight.js/lib/languages/armasm'
import x86asm from 'highlight.js/lib/languages/x86asm'
import plaintext from 'highlight.js/lib/languages/plaintext'
import { Check, Copy } from 'lucide-react'
import { getKp, kpPath } from '../../data/content'
import { headingAnchorId } from '../../lib/markdown'
import { cn } from '../../lib/cn'
import 'katex/dist/katex.min.css'

/**
 * Markdown 渲染器：GFM（表格、任务列表、删除线）、LaTeX 公式（$行内$ 与 $$块级$$）、代码高亮。
 * 内容里链接到其他知识点用 kp://<知识点id>，例如 [链表](kp://DS-02.3)。
 */

// 只注册 408 会用到的几种语言，避免把全部语法打进包里
type RemarkPlugins = NonNullable<ComponentProps<typeof ReactMarkdown>['remarkPlugins']>
type RehypePlugins = NonNullable<ComponentProps<typeof ReactMarkdown>['rehypePlugins']>

const remarkPlugins: RemarkPlugins = [remarkGfm, remarkMath]
const rehypePlugins: RehypePlugins = [
  // 公式写错时不抛错整页崩溃，而是把公式用红色显示出来
  [rehypeKatex, { throwOnError: false, errorColor: '#f87171' }],
  [rehypeHighlight, { languages: { c, cpp, armasm, x86asm, plaintext } }],
]

const LANGUAGE_LABELS: Record<string, string> = {
  c: 'C',
  cpp: 'C++',
  armasm: 'ARM 汇编',
  x86asm: 'x86 汇编',
  plaintext: '文本',
  text: '文本',
  bash: 'Shell',
  json: 'JSON',
}

type HastElement = NonNullable<ExtraProps['node']>
type HastChild = HastElement['children'][number]

/** 取出 hast 节点下的全部纯文本（用于"复制代码"） */
function textOf(node: HastElement | HastChild): string {
  if (node.type === 'text') return node.value
  return 'children' in node ? node.children.map(textOf).join('') : ''
}

const linkClass =
  'font-medium text-subject-strong underline decoration-subject/40 underline-offset-4 hover:decoration-subject focus-visible:outline-2 focus-visible:outline-subject'

function MarkdownLink({ href, children, node, ...rest }: ComponentPropsWithoutRef<'a'> & ExtraProps) {
  if (href?.startsWith('kp://')) {
    const id = href.slice('kp://'.length)
    const kp = getKp(id)
    // 链接文字为空时自动显示知识点名称
    const hasText = Children.count(children) > 0
    return (
      <Link to={kpPath(id)} className={linkClass}>
        {hasText ? children : (kp?.name ?? id)}
      </Link>
    )
  }
  if (href?.startsWith('/')) {
    return (
      <Link to={href} className={linkClass} {...rest}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass} {...rest}>
      {children}
    </a>
  )
}

export function CodeBlock({ node, children, className, ...rest }: ComponentPropsWithoutRef<'pre'> & ExtraProps) {
  const [copied, setCopied] = useState(false)
  const codeElement = Children.toArray(children).find(isValidElement) as
    | ReactElement<ComponentPropsWithoutRef<'code'>>
    | undefined
  const language = /language-([\w+-]+)/.exec(codeElement?.props.className ?? '')?.[1] ?? ''
  const text = node ? textOf(node) : ''

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // 剪贴板不可用（如非安全上下文）时静默失败
    }
  }

  return (
    <div className="group relative my-5 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 not-prose">
      <div className="flex items-center justify-between border-b border-zinc-800 py-1 pr-1.5 pl-3.5 text-xs text-zinc-400">
        <span>{LANGUAGE_LABELS[language] ?? (language || '文本')}</span>
        <button
          type="button"
          onClick={copy}
          aria-label="复制代码"
          className="inline-flex h-6 cursor-pointer items-center gap-1 rounded px-1.5 text-xs text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-400"
        >
          {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre {...rest} className={cn('overflow-x-auto px-4 py-3 font-mono text-[13px] leading-[1.7] text-zinc-100', className)}>
        {children}
      </pre>
    </div>
  )
}

// 表格外包一层可横向滚动的容器，手机上宽表格不会撑破页面
function ScrollTable({ node, children, ...rest }: ComponentPropsWithoutRef<'table'> & ExtraProps) {
  return (
    <div className="my-5 w-full overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
      <table {...rest}>{children}</table>
    </div>
  )
}

// 标题的 id 用它所在的行号，与 lib/markdown.ts 的 extractToc 对应，供目录锚点跳转
function withAnchor(tag: 'h2' | 'h3' | 'h4') {
  return function MarkdownHeading({ node, children, ...rest }: ComponentPropsWithoutRef<'h2'> & ExtraProps) {
    const Tag = tag
    return (
      <Tag id={headingAnchorId(node?.position?.start.line)} {...rest}>
        {children}
      </Tag>
    )
  }
}

const components: Components = {
  a: MarkdownLink,
  pre: CodeBlock,
  table: ScrollTable,
  h2: withAnchor('h2'),
  h3: withAnchor('h3'),
  h4: withAnchor('h4'),
}

export function MarkdownRenderer({ children }: { children: string }) {
  return (
    <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins} components={components}>
      {children}
    </ReactMarkdown>
  )
}
