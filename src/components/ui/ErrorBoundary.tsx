import { Component, type ErrorInfo, type ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/** 错误边界：某一块内容渲染出错时只影响这一块，不至于整页白屏 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[408] 页面渲染出错', error, info.componentStack)
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <div className="mx-auto my-16 max-w-md rounded-xl border border-red-200 bg-white p-6 text-center dark:border-red-900 dark:bg-zinc-900">
        <TriangleAlert className="mx-auto mb-3 size-8 text-red-500" aria-hidden="true" />
        <p className="font-medium text-zinc-900 dark:text-zinc-100">这一块内容显示时出了问题</p>
        <p className="mt-1 break-all text-sm text-zinc-600 dark:text-zinc-400">{this.state.error.message}</p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            className="h-9 cursor-pointer rounded-lg border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            onClick={() => this.setState({ error: null })}
          >
            重试
          </button>
          <button
            type="button"
            className="h-9 cursor-pointer rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
            onClick={() => window.location.assign(import.meta.env.BASE_URL)}
          >
            回到首页
          </button>
        </div>
      </div>
    )
  }
}
