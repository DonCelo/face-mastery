import type { AssetKind } from '../types/studio'

/** allowed import types (validated by MIME *and* extension; magic bytes checked for the common binary formats) */
export const ACCEPT: Record<string, AssetKind> = {
  'image/png': 'image', 'image/jpeg': 'image', 'image/webp': 'image', 'image/svg+xml': 'image',
  'application/pdf': 'pdf', 'video/mp4': 'video', 'video/webm': 'video',
  'audio/mpeg': 'audio', 'audio/wav': 'audio', 'audio/x-wav': 'audio', 'audio/webm': 'audio', 'audio/ogg': 'audio', 'audio/mp4': 'audio',
  'text/plain': 'text',
}
const EXT: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', txt: 'text/plain' }
export const ACCEPT_ATTR = Object.keys(EXT).map((e) => '.' + e).join(',')
export const MAX_ASSET_BYTES = 4 * 1024 ** 3

const MAGIC: [string, number[]][] = [
  ['image/png', [0x89, 0x50, 0x4e, 0x47]], ['image/jpeg', [0xff, 0xd8, 0xff]], ['application/pdf', [0x25, 0x50, 0x44, 0x46]],
  ['video/webm', [0x1a, 0x45, 0xdf, 0xa3]], ['audio/webm', [0x1a, 0x45, 0xdf, 0xa3]],
]

export interface Validated { ok: true; mime: string; kind: AssetKind; blob: Blob }
export interface Rejected { ok: false; reason: string }

export async function validateFile(file: File): Promise<Validated | Rejected> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const byExt = EXT[ext]
  if (!byExt) return { ok: false, reason: `Tipo de arquivo não permitido: .${ext}` }
  const mime = file.type && ACCEPT[file.type] ? file.type : byExt
  if (ACCEPT[mime] !== ACCEPT[byExt]) return { ok: false, reason: 'Extensão e tipo do arquivo não correspondem.' }
  if (file.size > MAX_ASSET_BYTES) return { ok: false, reason: 'Arquivo maior que 4 GB.' }
  if (!file.size) return { ok: false, reason: 'Arquivo vazio.' }
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  const magic = MAGIC.find(([m]) => m === mime)
  if (magic && !magic[1].every((b, i) => head[i] === b)) return { ok: false, reason: 'Conteúdo do arquivo não corresponde ao formato declarado.' }
  if (mime === 'image/webp' && String.fromCharCode(...head.slice(0, 4)) !== 'RIFF') return { ok: false, reason: 'WebP inválido.' }
  if (mime === 'image/svg+xml') {
    const clean = sanitizeSvg(await file.text())
    if (!clean) return { ok: false, reason: 'SVG inválido.' }
    return { ok: true, mime, kind: 'image', blob: new Blob([clean], { type: mime }) }
  }
  return { ok: true, mime, kind: ACCEPT[mime], blob: file }
}

/** removes scripts, event handlers, foreignObject and external references from an SVG */
export function sanitizeSvg(src: string): string | null {
  const doc = new DOMParser().parseFromString(src, 'image/svg+xml')
  const root = doc.documentElement
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) return null
  for (const tag of ['script', 'foreignObject', 'iframe', 'embed', 'object', 'use', 'animate', 'set']) for (const el of Array.from(root.getElementsByTagName(tag))) el.remove()
  const walk = (el: Element) => {
    for (const attr of Array.from(el.attributes)) {
      const n = attr.name.toLowerCase(), v = attr.value.trim().toLowerCase()
      if (n.startsWith('on')) el.removeAttribute(attr.name)
      else if ((n === 'href' || n === 'xlink:href' || n === 'src') && !v.startsWith('#') && !v.startsWith('data:image/')) el.removeAttribute(attr.name)
      else if (v.includes('javascript:')) el.removeAttribute(attr.name)
    }
    for (const c of Array.from(el.children)) walk(c)
  }
  walk(root)
  return new XMLSerializer().serializeToString(root)
}
