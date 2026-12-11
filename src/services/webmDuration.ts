/**
 * MediaRecorder writes WebM files without a Duration element, so players show "Infinity" and seeking is poor.
 * This patches only the file header (first HEAD_BYTES), so even multi-gigabyte recordings are fixed without
 * loading the whole file into memory: the rest of the Blob is re-used by reference.
 */
const HEAD_BYTES = 256 * 1024
const ID = { EBML: 0x1a45dfa3, Segment: 0x18538067, Info: 0x1549a966, Duration: 0x4489, TimecodeScale: 0x2ad7b1, SeekHead: 0x114d9b74, Cluster: 0x1f43b675 }

interface Vint { value: number; length: number; unknown: boolean }
function readId(b: Uint8Array, p: number): Vint | null {
  const first = b[p]
  if (first === undefined) return null
  let len = 1
  while (len <= 4 && !(first & (0x80 >> (len - 1)))) len++
  if (len > 4 || p + len > b.length) return null
  let v = 0
  for (let i = 0; i < len; i++) v = v * 256 + b[p + i]
  return { value: v, length: len, unknown: false }
}
function readSize(b: Uint8Array, p: number): Vint | null {
  const first = b[p]
  if (first === undefined) return null
  let len = 1
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++
  if (len > 8 || p + len > b.length) return null
  let v = first & (0xff >> len)
  let allOnes = v === 0xff >> len
  for (let i = 1; i < len; i++) { v = v * 256 + b[p + i]; if (b[p + i] !== 0xff) allOnes = false }
  return { value: v, length: len, unknown: allOnes }
}
function readUint(b: Uint8Array, p: number, n: number) { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[p + i]; return v }

/** 8-byte EBML size vint */
function size8(n: number): Uint8Array {
  const out = new Uint8Array(8)
  out[0] = 0x01
  let v = n
  for (let i = 7; i >= 1; i--) { out[i] = v % 256; v = Math.floor(v / 256) }
  return out
}

/** returns a new head buffer with the duration set, or null if the structure is not the simple MediaRecorder layout */
export function patchWebmHead(head: Uint8Array, durationMs: number): Uint8Array | null {
  let p = 0
  const ebml = readId(head, p)
  if (!ebml || ebml.value !== ID.EBML) return null
  p += ebml.length
  const ebmlSize = readSize(head, p)
  if (!ebmlSize) return null
  p += ebmlSize.length + ebmlSize.value
  const seg = readId(head, p)
  if (!seg || seg.value !== ID.Segment) return null
  p += seg.length
  const segSizePos = p
  const segSize = readSize(head, p)
  if (!segSize) return null
  p += segSize.length
  while (p < head.length) {
    const id = readId(head, p)
    if (!id) return null
    const sz = readSize(head, p + id.length)
    if (!sz || sz.unknown) return null
    const dataStart = p + id.length + sz.length
    const end = dataStart + sz.value
    if (id.value === ID.SeekHead) return null // offsets would shift; not produced by Chromium's MediaRecorder
    if (id.value === ID.Cluster) return null
    if (id.value === ID.Info) {
      if (end > head.length) return null
      let scale = 1_000_000
      let q = dataStart
      let durPos = -1, durLen = 0
      while (q < end) {
        const cid = readId(head, q); if (!cid) return null
        const cs = readSize(head, q + cid.length); if (!cs) return null
        const cd = q + cid.length + cs.length
        if (cid.value === ID.TimecodeScale) scale = readUint(head, cd, cs.value)
        if (cid.value === ID.Duration) { durPos = cd; durLen = cs.value }
        q = cd + cs.value
      }
      const value = durationMs / (scale / 1_000_000)
      const out = head.slice()
      // segment size becomes "unknown" so the inserted bytes keep the file valid
      if (!segSize.unknown) { out[segSizePos] = (0xff >> (segSize.length - 1)) & 0xff | (0x80 >> (segSize.length - 1)); for (let i = 1; i < segSize.length; i++) out[segSizePos + i] = 0xff }
      if (durPos >= 0) {
        const dv = new DataView(out.buffer, out.byteOffset + durPos, durLen)
        if (durLen === 8) dv.setFloat64(0, value); else if (durLen === 4) dv.setFloat32(0, value); else return null
        return out
      }
      const durEl = new Uint8Array(11)
      durEl.set([0x44, 0x89, 0x88])
      new DataView(durEl.buffer).setFloat64(3, value)
      const children = out.subarray(dataStart, end)
      const infoId = out.subarray(p, p + id.length)
      const newSize = size8(children.length + durEl.length)
      const res = new Uint8Array(p + infoId.length + newSize.length + children.length + durEl.length + (out.length - end))
      let w = 0
      res.set(out.subarray(0, p), w); w += p
      res.set(infoId, w); w += infoId.length
      res.set(newSize, w); w += newSize.length
      res.set(children, w); w += children.length
      res.set(durEl, w); w += durEl.length
      res.set(out.subarray(end), w)
      return res
    }
    p = end
  }
  return null
}

export async function fixWebmDuration(blob: Blob, durationMs: number): Promise<Blob> {
  if (!blob.type.includes('webm') || !(durationMs > 0)) return blob
  const headLen = Math.min(HEAD_BYTES, blob.size)
  const head = new Uint8Array(await blob.slice(0, headLen).arrayBuffer())
  const patched = patchWebmHead(head, durationMs)
  if (!patched) return blob
  return new Blob([patched as BlobPart, blob.slice(headLen)], { type: blob.type })
}
