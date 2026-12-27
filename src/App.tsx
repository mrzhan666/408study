import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import AppLayout from './layouts/AppLayout'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { PageLoading } from './components/ui/Spinner'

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
const VisualPage = lazy(() => import('./pages/visual/VisualPage'))
const MinePage = lazy(() => import('./pages/MinePage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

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
        <Route path="visual" element={<VisualPage />} />
        <Route path="me" element={<MinePage />} />
        <Route path="settings" element={<SettingsPage />} />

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
