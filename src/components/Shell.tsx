import { NavLink, Outlet, Link } from 'react-router'
import { useSettings } from '../stores/settingsStore'

const NAV: [string, string, string][] = [
  ['/studio/dashboard', 'Dashboard', '◧'],
  ['/studio', 'Estúdio', '●'],
  ['/studio/course', 'Curso', '❒'],
  ['/studio/course/modules', 'Módulos', '☰'],
  ['/studio/course/progress', 'Progresso', '▤'],
  ['/studio/library', 'Gravações', '▶'],
  ['/studio/editor', 'Editor', '✂'],
  ['/studio/teleprompter', 'Teleprompter', '¶'],
  ['/studio/assets', 'Materiais', '▣'],
  ['/studio/references', 'Referências', '§'],
  ['/studio/settings', 'Configurações', '⚙'],
]

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/studio/dashboard" className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D7B77C]/50 bg-gradient-to-br from-[#23354B] to-[#0B1422] text-sm font-bold tracking-tight text-[#D7B77C]">MF</span>
      {!compact && <span className="leading-tight"><span className="block text-[13px] font-semibold tracking-[0.2em] text-[#D7B77C]">MASTERY FACE</span><span className="block text-[10px] tracking-wider text-slate-400 uppercase">Virtual Teaching Studio</span></span>}
    </Link>
  )
}

export default function Shell() {
  const s = useSettings((x) => x.settings)
  return (
    <div className="flex h-full min-h-0 bg-[#0B1422] text-[#F3F4F6]">
      <nav className="scroll-thin flex w-56 shrink-0 flex-col gap-1 overflow-y-auto border-r border-white/[0.06] bg-[#0B1422] p-3 max-md:w-14" aria-label="Navegação do estúdio">
        <div className="mb-4 px-1 max-md:hidden"><Logo /></div>
        <div className="mb-4 hidden md:hidden max-md:block"><Logo compact /></div>
        {NAV.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/studio' || to === '/studio/course'} className={({ isActive }) => `flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm ${isActive ? 'bg-[#23354B] text-[#D7B77C]' : 'text-slate-300 hover:bg-white/5'}`}>
            <span className="w-4 text-center text-xs opacity-80" aria-hidden>{icon}</span><span className="max-md:hidden">{label}</span>
          </NavLink>
        ))}
        <a href={import.meta.env.BASE_URL} className="mt-2 flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-slate-400 hover:bg-white/5"><span className="w-4 text-center text-xs" aria-hidden>◎</span><span className="max-md:hidden">Atlas original</span></a>
        <div className="mt-auto px-1 pt-4 text-[10px] leading-relaxed text-slate-500 max-md:hidden">
          <div className="text-slate-400">{s.professorName}</div>
          <div>{s.credentials}</div>
          <div className="mt-2">Modelos 3D: Z-Anatomy / BodyParts3D, CC BY-SA 4.0. Dados armazenados somente neste navegador.</div>
        </div>
      </nav>
      <main className="scroll-thin min-w-0 flex-1 overflow-y-auto"><Outlet /></main>
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-3 border-b border-white/[0.06] px-6 pt-6 pb-4">
      <div className="mr-auto min-w-0"><h1 className="text-xl font-semibold text-[#F3F4F6]">{title}</h1>{subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}
