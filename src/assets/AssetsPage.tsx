import { useState } from 'react'
import { PageHeader } from '../components/Shell'
import { Card, inputCls } from '../components/ui'
import AssetList from './AssetList'
import { useCourse, useMediaLibrary } from '../hooks/data'
import type { AssetKind } from '../types/studio'

export default function AssetsPage() {
  const [assets] = useMediaLibrary()
  const { modules, lessons, numbers } = useCourse()
  const [lessonId, setLessonId] = useState('')
  const [kind, setKind] = useState<AssetKind | ''>('')
  const [q, setQ] = useState('')
  const lesson = lessons.find((l) => l.id === lessonId)
  const shown = assets.filter((a) => (!lessonId || a.lessonId === lessonId) && (!kind || a.kind === kind) && `${a.fileName} ${a.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div data-testid="assets-page">
      <PageHeader title="Materiais didáticos" subtitle="Arquivos armazenados somente neste navegador (IndexedDB). Nada é enviado à internet nem ao repositório." />
      <div className="p-6">
        <Card title={`Materiais (${shown.length})`} actions={<>
          <select aria-label="Aula" className={inputCls} value={lessonId} onChange={(e) => setLessonId(e.target.value)}><option value="">Todo o curso</option>{modules.map((m) => <optgroup key={m.id} label={`Módulo ${m.order}`}>{lessons.filter((l) => l.moduleId === m.id).map((l) => <option key={l.id} value={l.id}>Aula {String(numbers[l.id]).padStart(2, '0')} · {l.title}</option>)}</optgroup>)}</select>
          <select aria-label="Tipo" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as AssetKind | '')}><option value="">Todos os tipos</option><option value="image">Imagens</option><option value="pdf">PDF</option><option value="video">Vídeos</option><option value="audio">Áudio</option><option value="text">Texto</option></select>
          <input className={inputCls} placeholder="Pesquisar nome ou tag" value={q} onChange={(e) => setQ(e.target.value)} />
        </>}>
          <AssetList assets={shown} lessonId={lesson?.id ?? null} moduleId={lesson?.moduleId ?? null} />
        </Card>
      </div>
    </div>
  )
}
