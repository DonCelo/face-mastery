import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import Studio, { Teleprompter } from './Studio'
const params = new URLSearchParams(window.location.search)
const studio = /\/studio\/?$/.test(window.location.pathname) || params.get('studio') === '1'
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {params.has('teleprompter') ? <Teleprompter /> : studio ? <Studio /> : <><App /><a href="?studio=1" className="fixed bottom-7 right-4 z-40 rounded-lg border border-amber-300/40 bg-slate-900 px-3 py-2 text-xs text-amber-200">Teaching Studio</a></>}
  </StrictMode>,
)
