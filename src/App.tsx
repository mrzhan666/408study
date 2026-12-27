import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import AppLayout from './layouts/AppLayout'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { PageLoading } from './components/ui/Spinner'
import { NAV_ITEMS, type NavItem } from './app/nav'

// 路由级懒加载：首屏只加载首页需要的代码，Markdown 渲染器（含 KaTeX）等用到时再加载
const HomePage = lazy(() => import('./pages/HomePage'))
const LearnPage = lazy(() => import('./pages/learn/LearnPage'))
const PracticePage = lazy(() => import('./pages/practice/PracticePage'))
const QuestionBankPage = lazy(() => import('./pages/questions/QuestionBankPage'))
const QuestionDetailPage = lazy(() => import('./pages/questions/QuestionDetailPage'))
const AdminPage = lazy(() => import('./pages/admin/AdminPage'))
const QuestionFormPage = lazy(() => import('./pages/admin/QuestionFormPage'))
const SearchPage = lazy(() => import('./pages/SearchPage'))
const ExamPage = lazy(() => import('./pages/exam/ExamPage'))
const ExamTakePage = lazy(() => import('./pages/exam/ExamTakePage'))
const ExamReportPage = lazy(() => import('./pages/exam/ExamReportPage'))
const MistakesPage = lazy(() => import('./pages/mistakes/MistakesPage'))
const ReviewPage = lazy(() => import('./pages/review/ReviewPage'))
const StatsPage = lazy(() => import('./pages/stats/StatsPage'))
const PlanPage = lazy(() => import('./pages/plan/PlanPage'))
const CheatsheetPage = lazy(() => import('./pages/memorize/CheatsheetPage'))
const FlashcardsPage = lazy(() => import('./pages/memorize/FlashcardsPage'))
const PlaceholderPage = lazy(() => import('./pages/PlaceholderPage'))
const MinePage = lazy(() => import('./pages/MinePage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

/** 尚未上线模块的占位页，文案取自导航配置 */
function placeholder(path: string): NavItem {
  const item = NAV_ITEMS.find((i) => i.to === path)
  if (!item) throw new Error(`导航配置里没有这一项：${path}`)
  return item
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="learn" element={<LearnPage />} />
        <Route path="learn/:kpId" element={<LearnPage />} />
        <Route path="practice" element={<PracticePage />} />
        <Route path="questions" element={<QuestionBankPage />} />
        <Route path="questions/:id" element={<QuestionDetailPage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="admin/new" element={<QuestionFormPage mode="new" />} />
        <Route path="admin/edit/:id" element={<QuestionFormPage mode="edit" />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="exam" element={<ExamPage />} />
        <Route path="exam/result/:examId" element={<ExamReportPage />} />
        <Route path="exam/:paperId" element={<ExamTakePage />} />
        <Route path="mistakes" element={<MistakesPage />} />
        <Route path="review" element={<ReviewPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="plan" element={<PlanPage />} />
        <Route path="cheatsheet" element={<CheatsheetPage />} />
        <Route path="flashcards" element={<FlashcardsPage />} />
        <Route path="me" element={<MinePage />} />
        <Route path="settings" element={<SettingsPage />} />

        {/* 以下模块尚未上线，先显示说明页 */}
        <Route path="visual" element={<PlaceholderPage item={placeholder('/visual')} />} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

/** 应用外壳：路由 + 全局错误边界 */
export function AppShell() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoading />}>
        <App />
      </Suspense>
    </ErrorBoundary>
  )
}
