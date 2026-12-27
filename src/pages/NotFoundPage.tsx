import { Link } from 'react-router'
import { Compass } from 'lucide-react'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { buttonVariants } from '../components/ui/Button'

export default function NotFoundPage() {
  useDocumentTitle('页面不存在')
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <Compass className="mx-auto mb-4 size-10 text-zinc-400" aria-hidden="true" />
      <p className="text-6xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">404</p>
      <p className="mt-3 text-zinc-600 dark:text-zinc-400">没有这个页面，地址可能有误。</p>
      <Link to="/" className={buttonVariants('primary', 'md', 'mt-6')}>
        回到首页
      </Link>
    </div>
  )
}
