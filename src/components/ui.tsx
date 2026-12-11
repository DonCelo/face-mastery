import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { LessonStatus } from '../types/course'
import { STATUS_COLOR, STATUS_LABEL } from '../types/course'

type Variant = 'primary' | 'gold' | 'ghost' | 'danger' | 'rec'
const VARIANT: Record<Variant, string> = {
  primary: 'bg-[#23354B] text-[#F3F4F6] hover:bg-[#2d4461] border border-white/10',
  gold: 'bg-[#D7B77C] text-[#0B1422] hover:bg-[#e3c78f] font-semibold',
  ghost: 'bg-transparent text-slate-200 hover:bg-white/10 border border-white/10',
  danger: 'bg-red-900/70 text-red-50 hover:bg-red-800 border border-red-400/30',
  rec: 'bg-red-600 text-white hover:bg-red-500 font-semibold',
}
export function Button({ variant = 'primary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button {...p} className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${VARIANT[variant]} ${className}`} />
}

export function Card({ children, className = '', title, actions }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode }) {
  return (
    <section className={`rounded-2xl border border-white/[0.07] bg-[#142338]/80 p-4 shadow-xl shadow-black/20 ${className}`}>
      {(title || actions) && <header className="mb-3 flex items-center gap-2">{title && <h2 className="mr-auto text-sm font-semibold tracking-wide text-[#D7B77C] uppercase">{title}</h2>}{actions}</header>}
      {children}
    </section>
  )
}

export function StatusBadge({ status }: { status: LessonStatus }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2 py-0.5 text-[11px] whitespace-nowrap text-slate-200" data-status={status}><span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[status] }} />{STATUS_LABEL[status]}</span>
}

export function Progress({ value, className = '' }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(1, value))
  return <div className={`h-1.5 overflow-hidden rounded-full bg-white/10 ${className}`} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-gradient-to-r from-[#b8955a] to-[#D7B77C]" style={{ width: `${v * 100}%` }} /></div>
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return <div className="rounded-xl border border-white/[0.06] bg-[#0B1422]/60 px-3 py-2.5"><div className="text-[11px] tracking-wider text-slate-400 uppercase">{label}</div><div className="mt-0.5 text-2xl font-semibold text-[#F3F4F6] tabular-nums">{value}</div>{hint && <div className="text-[11px] text-slate-500">{hint}</div>}</div>
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return <label className="flex flex-col gap-1 text-sm"><span className="text-[12px] text-slate-400">{label}</span>{children}{hint && <span className="text-[11px] text-slate-500">{hint}</span>}</label>
}
export const inputCls = 'rounded-lg border border-white/10 bg-[#0B1422] px-2.5 py-1.5 text-sm text-slate-100 outline-none focus:border-[#D7B77C]/60'

export function Pending({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-amber-300/30 bg-amber-300/[0.04] p-3 text-[13px] text-amber-100/80"><span className="mr-1 font-semibold text-amber-200">Pendente:</span>{children}</div>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-400">{children}</div>
}
