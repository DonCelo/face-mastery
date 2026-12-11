import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, RouterProvider, Link } from 'react-router'
import Shell from './components/Shell'
import { Toasts } from './components/toast'
import { useCourseStore } from './stores/courseStore'
import { seedContent } from './services/repository'

const AtlasPage = lazy(() => import('./AtlasPage'))
const StudioPage = lazy(() => import('./studio/StudioPage'))
const DashboardPage = lazy(() => import('./dashboard/DashboardPage'))
const CoursePage = lazy(() => import('./course/CoursePage'))
const ModulesPage = lazy(() => import('./course/ModulesPage'))
const LessonPage = lazy(() => import('./course/LessonPage'))
const ProgressPage = lazy(() => import('./course/ProgressPage'))
const LibraryPage = lazy(() => import('./library/LibraryPage'))
const EditorPage = lazy(() => import('./editor/EditorPage'))
const TeleprompterPage = lazy(() => import('./studio/teleprompter/TeleprompterPage'))
const AssetsPage = lazy(() => import('./assets/AssetsPage'))
const ReferencesPage = lazy(() => import('./references/ReferencesPage'))
const SettingsPage = lazy(() => import('./settings/SettingsPage'))

/** the route table (exported for tests) */
export const ROUTE_PATHS = [
  '/', '/studio', '/studio/dashboard', '/studio/course', '/studio/course/modules', '/studio/course/modules/:moduleId', '/studio/course/lesson/:id',
  '/studio/course/progress', '/studio/library', '/studio/editor', '/studio/teleprompter', '/studio/assets', '/studio/references', '/studio/settings',
] as const

function Loading() { return <div className="flex h-full items-center justify-center text-xs tracking-widest text-slate-500 uppercase">Carregando…</div> }

/** loads the persisted curriculum and first-run content before rendering studio pages */
function Boot({ children }: { children: ReactNode }) {
  const ready = useCourseStore((s) => s.ready)
  useEffect(() => { if (!ready) void Promise.all([useCourseStore.getState().load(), seedContent()]).catch((e) => console.error('[mastery] boot failed', e)) }, [ready])
  return ready ? <>{children}</> : <Loading />
}
const S = (el: ReactNode) => <Suspense fallback={<Loading />}>{el}</Suspense>
const B = (el: ReactNode) => <Boot>{S(el)}</Boot>

function NotFound() {
  return <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#0B1422] text-slate-300"><p>Página não encontrada.</p><Link className="text-[#D7B77C] underline" to="/studio/dashboard">Ir para o dashboard</Link></div>
}

export const basename = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') || '/'

export function createRouter() {
  return createBrowserRouter([
    { path: '/', element: S(<AtlasPage />) },
    { path: '/studio', element: B(<StudioPage />) },
    { path: '/studio/teleprompter', element: B(<TeleprompterPage />) },
    {
      path: '/studio', element: <Boot><Shell /></Boot>, children: [
        { path: 'dashboard', element: S(<DashboardPage />) },
        { path: 'course', element: S(<CoursePage />) },
        { path: 'course/modules', element: S(<ModulesPage />) },
        { path: 'course/modules/:moduleId', element: S(<ModulesPage />) },
        { path: 'course/lesson/:id', element: S(<LessonPage />) },
        { path: 'course/progress', element: S(<ProgressPage />) },
        { path: 'library', element: S(<LibraryPage />) },
        { path: 'editor', element: S(<EditorPage />) },
        { path: 'assets', element: S(<AssetsPage />) },
        { path: 'references', element: S(<ReferencesPage />) },
        { path: 'settings', element: S(<SettingsPage />) },
      ],
    },
    { path: '/studio/index.html', element: <Navigate to="/studio" replace /> },
    { path: '*', element: <NotFound /> },
  ], { basename })
}

export default function AppRouter() {
  const [router] = useState(createRouter)
  return <><RouterProvider router={router} /><Toasts /></>
}
