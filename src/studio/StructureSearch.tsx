import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useAtlas } from '../store'
import { colorFor } from '../layers'
import { searchStructures, ptName, showStructure, LAYER_PT, type StructureHit } from '../atlasSearch'

export interface StructureSearchHandle { focus: () => void }

/**
 * Type-ahead search for the studio, in Portuguese or English, accent-insensitive.
 * Enter shows the first result, Shift+Enter isolates it, arrows move, Esc closes.
 * Lives outside the composition canvas, so it never appears in the recording.
 */
export const StructureSearch = forwardRef<StructureSearchHandle, { compact?: boolean }>(function StructureSearch({ compact }, ref) {
  const meshes = useAtlas((s) => s.meshes)
  const selected = useAtlas((s) => s.selected)
  const isolated = useAtlas((s) => s.isolated)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => ({ focus: () => { input.current?.focus(); input.current?.select(); setOpen(true) } }))
  const results = useMemo(() => searchStructures(q, meshes, 10), [q, meshes])
  const current = meshes.find((m) => m.id === selected)

  const pick = (h: StructureHit, iso: boolean) => {
    showStructure(h, iso)
    setQ(''); setOpen(false); setActive(0)
    input.current?.blur() // give keyboard back to the studio shortcuts (Alt+S etc.)
  }
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); const h = results[active]; if (h) pick(h, e.shiftKey) }
    else if (e.key === 'Escape') { e.preventDefault(); setQ(''); setOpen(false); input.current?.blur() }
  }

  return (
    <div className="relative w-full" data-testid="structure-search">
      <div className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-500" aria-hidden>⌕</span>
          <input
            ref={input}
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0) }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={onKey}
            placeholder={compact ? 'Buscar estrutura…' : 'Buscar estrutura (ex.: masseter, pé de galinha)…'}
            aria-label="Buscar estrutura anatômica"
            role="combobox"
            aria-expanded={open && results.length > 0}
            aria-controls="structure-search-list"
            className="w-full rounded-lg border border-white/10 bg-[#142338] py-1.5 pr-2 pl-7 text-sm text-white placeholder-slate-500 outline-none focus:border-[#D7B77C]/60"
          />
        </div>
        {!compact && current && (
          <>
            <span className="max-w-56 truncate rounded-full bg-sky-400/15 px-2 py-0.5 text-[11px] text-sky-100 max-md:hidden" title="Estrutura em destaque" data-testid="search-current">{ptName(current.structureId)}</span>
            {isolated
              ? <button className="shrink-0 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/5" onClick={() => useAtlas.getState().showAll()}>Mostrar tudo</button>
              : <button className="shrink-0 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/5" onClick={() => showStructure({ meshIds: meshes.filter((m) => m.structureId === current.structureId).map((m) => m.id), layer: current.layer }, true)}>Isolar</button>}
            <button className="shrink-0 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-slate-400 hover:bg-white/5" onClick={() => { const s = useAtlas.getState(); s.select(null); s.showAll() }} title="Tirar o destaque">Limpar</button>
          </>
        )}
      </div>
      {open && q.trim() && (
        <div id="structure-search-list" role="listbox" className="scroll-thin absolute top-full right-0 left-0 z-40 mt-1 max-h-80 overflow-y-auto rounded-xl border border-white/10 bg-[#0F1B2B]/95 py-1 shadow-2xl backdrop-blur">
          {results.length === 0 && <div className="px-3 py-2 text-xs text-slate-400">Nada encontrado para “{q}”. Tente o nome em português, inglês ou latim.</div>}
          {results.map((h, i) => (
            <div key={h.structureId} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} className={`flex items-center gap-2 px-2 py-1 ${i === active ? 'bg-white/10' : ''}`} data-result={h.structureId}>
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => pick(h, false)} className="flex min-w-0 flex-1 items-center gap-2 text-left" title="Mostrar e destacar no 3D (Enter)">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorFor(h.structureId, h.layer) }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-100">{h.pt}</span>
                  <span className="block truncate text-[10px] text-slate-500">{h.en}{h.via ? ` · “${h.via}”` : ''}</span>
                </span>
                <span className="shrink-0 text-[10px] text-slate-500">{LAYER_PT[h.layer]}</span>
              </button>
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => pick(h, true)} className="shrink-0 rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/10" title="Mostrar só esta estrutura (Shift+Enter)">Isolar</button>
            </div>
          ))}
          {results.length > 0 && <div className="border-t border-white/5 px-3 pt-1 pb-0.5 text-[10px] text-slate-500">Enter mostra · Shift+Enter isola · Esc fecha</div>}
        </div>
      )}
    </div>
  )
})
