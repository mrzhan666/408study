// 构建后处理：GitHub Pages 对未命中的路径返回仓库根目录的 404.html，
// 这里让它与 index.html 相同，配合 index.html 里的回退脚本实现前端路由的深链接访问。
import { copyFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const dist = join(process.cwd(), 'dist')
const indexPath = join(dist, 'index.html')

if (!existsSync(indexPath)) {
  console.error('[postbuild] 未找到 dist/index.html，请先执行 vite build')
  process.exit(1)
}

copyFileSync(indexPath, join(dist, '404.html'))
console.log('[postbuild] 已生成 dist/404.html（用于 GitHub Pages 的前端路由回退）')
