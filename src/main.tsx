import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import AppRouter from './routes'

// legacy query-string entry points from the first studio prototype
const params = new URLSearchParams(window.location.search)
const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
if (params.get('studio') === '1') window.history.replaceState(null, '', `${base}/studio`)
if (params.has('teleprompter')) window.history.replaceState(null, '', `${base}/studio/teleprompter?window=1`)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppRouter />
  </StrictMode>,
)
