import { useEffect, useState } from 'react'
import { getBlob } from '../services/recordingStorage'
import { useObjectUrl } from '../hooks/data'
import { formatClock } from '../course/curriculum'
import type { RecordingMeta } from '../types/studio'

export function RecordingThumb({ rec }: { rec: RecordingMeta }) {
  const [blob, setBlob] = useState<Blob | undefined>()
  useEffect(() => { void getBlob(rec.thumbnailKey).then(setBlob) }, [rec.thumbnailKey])
  const url = useObjectUrl(blob)
  return (
    <div className="relative aspect-video overflow-hidden rounded-lg bg-black/60 ring-1 ring-white/10">
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-2xl text-slate-600">▶</div>}
      <span className="absolute right-1 bottom-1 rounded bg-black/70 px-1 text-[10px] text-white tabular-nums">{formatClock(rec.duration)}</span>
      {rec.status === 'recovered' && <span className="absolute top-1 left-1 rounded bg-amber-500/80 px-1 text-[10px] text-black">recuperada</span>}
    </div>
  )
}
