import { create } from 'zustand'

interface Toast { id: number; text: string; kind: 'info' | 'error' | 'success' }
const useToasts = create<{ items: Toast[] }>(() => ({ items: [] }))
let n = 0
export function toast(text: string, kind: Toast['kind'] = 'info', ms = 4500) {
  const id = ++n
  useToasts.setState((s) => ({ items: [...s.items, { id, text, kind }] }))
  setTimeout(() => useToasts.setState((s) => ({ items: s.items.filter((t) => t.id !== id) })), ms)
}
export function Toasts() {
  const items = useToasts((s) => s.items)
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[100] flex max-w-sm flex-col gap-2" role="status" aria-live="polite">
      {items.map((t) => <div key={t.id} className={`pointer-events-auto rounded-lg border px-3 py-2 text-sm shadow-xl ${t.kind === 'error' ? 'border-red-400/40 bg-red-950 text-red-50' : t.kind === 'success' ? 'border-emerald-400/30 bg-emerald-950 text-emerald-50' : 'border-white/10 bg-[#142338] text-slate-100'}`}>{t.text}</div>)}
    </div>
  )
}
