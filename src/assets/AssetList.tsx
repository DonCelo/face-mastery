import { useState } from 'react'
import type { AssetKind, AssetMeta } from '../types/studio'
import { deleteAsset, getAssetBlob, saveAsset, updateAsset } from '../services/repository'
import { validateFile, ACCEPT_ATTR } from '../services/fileValidation'
import { downloadBlob } from '../services/recordingStorage'
import { formatBytes } from '../services/db'
import { emit } from '../services/bus'
import { toast } from '../components/toast'
import { Empty } from '../components/ui'
import { useObjectUrl } from '../hooks/data'

const KIND_LABEL: Record<AssetKind, string> = { image: 'Imagem', pdf: 'PDF', video: 'Vídeo', audio: 'Áudio', text: 'Texto' }

export async function importFiles(files: FileList | File[], target: { lessonId: string | null; moduleId: string | null; clinical?: boolean; tags?: string[] }) {
  let ok = 0
  for (const f of Array.from(files)) {
    const v = await validateFile(f)
    if (!v.ok) { toast(`${f.name}: ${v.reason}`, 'error', 7000); continue }
    await saveAsset({ lessonId: target.lessonId, moduleId: target.moduleId, fileName: f.name, mimeType: v.mime, kind: v.kind, size: v.blob.size, tags: target.tags ?? [], clinical: !!target.clinical }, v.blob)
    ok++
  }
  if (ok) { emit('assets'); toast(`${ok} arquivo(s) importado(s) localmente.`, 'success') }
}

function Preview({ a }: { a: AssetMeta }) {
  const [blob, setBlob] = useState<Blob | undefined>()
  const url = useObjectUrl(blob)
  if (!blob) return <button className="text-xs text-[#D7B77C] underline" onClick={() => void getAssetBlob(a).then(setBlob)}>Visualizar</button>
  if (!url) return null
  if (a.kind === 'image') return <img src={url} alt={a.fileName} className="max-h-48 rounded" />
  if (a.kind === 'video') return <video src={url} controls className="max-h-56 rounded" />
  if (a.kind === 'audio') return <audio src={url} controls />
  if (a.kind === 'pdf') return <a className="text-xs underline" href={url} target="_blank" rel="noreferrer">Abrir PDF em nova aba</a>
  return <span className="text-xs text-slate-400">Pré-visualização indisponível</span>
}

/** asset table with import (drag & drop), clinical flag, tags, preview, export, delete-with-confirmation */
export default function AssetList({ assets, lessonId, moduleId, kinds, clinicalDefault = false }: { assets: AssetMeta[]; lessonId: string | null; moduleId: string | null; kinds?: AssetKind[]; clinicalDefault?: boolean }) {
  const [over, setOver] = useState(false)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [authorized, setAuthorized] = useState(false)
  const list = kinds ? assets.filter((a) => kinds.includes(a.kind)) : assets
  const doImport = (files: FileList | null) => {
    if (!files?.length) return
    if (clinicalDefault && !authorized) { toast('Confirme a autorização documentada do paciente antes de importar material clínico.', 'error'); return }
    void importFiles(files, { lessonId, moduleId, clinical: clinicalDefault })
  }
  return (
    <div className="flex flex-col gap-3">
      {clinicalDefault && <label className="flex items-start gap-2 rounded-lg border border-amber-300/30 bg-amber-300/[0.05] p-2 text-xs text-amber-100"><input type="checkbox" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} className="mt-0.5" />Confirmo que possuo autorização documentada (LGPD) para uso educacional destas imagens, sem dados identificáveis desnecessários. Os arquivos permanecem somente neste computador.</label>}
      <label onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); doImport(e.dataTransfer.files) }}
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed px-4 py-5 text-center text-sm ${over ? 'border-[#D7B77C] bg-[#D7B77C]/5' : 'border-white/15 hover:bg-white/[0.03]'}`}>
        <span>Arraste arquivos aqui ou clique para importar</span>
        <span className="text-[11px] text-slate-500">PNG, JPEG, WebP, SVG (sanitizado), PDF, MP4, WebM, áudio, TXT · armazenamento local, nenhum upload</span>
        <input type="file" multiple accept={ACCEPT_ATTR} className="hidden" onChange={(e) => { doImport(e.target.files); e.target.value = '' }} />
      </label>
      {!list.length ? <Empty>Nenhum material.</Empty> : (
        <ul className="flex flex-col gap-2">
          {list.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-white/[0.06] bg-[#0B1422]/50 p-2 text-sm">
              <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300">{KIND_LABEL[a.kind]}</span>
              <span className="min-w-0 flex-1 truncate" title={a.fileName}>{a.clinical && <span title="Material clínico" className="mr-1 text-amber-300">⚕</span>}{a.fileName}</span>
              <span className="text-xs text-slate-500">{formatBytes(a.size)} · {new Date(a.createdAt).toLocaleDateString('pt-BR')}</span>
              <input aria-label="Tags" className="w-40 rounded border border-white/10 bg-transparent px-1.5 py-0.5 text-xs" placeholder="tags, separadas por vírgula" defaultValue={a.tags.join(', ')} onBlur={(e) => { void updateAsset(a.id, { tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) }).then(() => emit('assets')) }} />
              <button className="text-xs text-slate-300 underline" onClick={() => void getAssetBlob(a).then((b) => b && downloadBlob(b, a.fileName))}>Exportar</button>
              {confirm === a.id ? <button className="rounded bg-red-800 px-2 py-0.5 text-xs" onClick={() => void deleteAsset(a.id).then(() => { emit('assets'); setConfirm(null) })}>Confirmar exclusão</button> : <button className="text-xs text-red-300" onClick={() => setConfirm(a.id)}>Excluir</button>}
              <div className="w-full"><Preview a={a} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
