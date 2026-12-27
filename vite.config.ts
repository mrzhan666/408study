import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  // 部署在子路径时（例如 GitHub Pages 的 https://<用户名>.github.io/<仓库名>/），
  // 通过环境变量 BASE_PATH 指定，值为 /<仓库名>/；本地默认为 /
  const base = process.env.BASE_PATH || env.BASE_PATH || '/'

  return {
    base,
    plugins: [react(), tailwindcss()],
    build: {
      // 知识点讲解（Markdown）按知识点拆成独立文件按需加载，单个包可能略大于默认告警阈值
      chunkSizeWarningLimit: 900,
    },
  }
})
