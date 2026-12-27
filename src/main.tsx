import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import { applySpaRedirect } from './hooks/useScrollToTop'
import './styles/index.css'

// 还原 GitHub Pages 404 回退留下的真实路径，必须在路由挂载之前执行
applySpaRedirect()

const root = document.getElementById('root')
if (!root) throw new Error('找不到 #root 挂载点')

createRoot(root).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
