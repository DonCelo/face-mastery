import { describe, expect, it } from 'vitest'
import { patchWebmHead, fixWebmDuration } from '../../src/services/webmDuration'

/** minimal MediaRecorder-like WebM head: EBML header, Segment (unknown size), Info (TimecodeScale, MuxingApp), Cluster */
function sampleHead(knownSegment = false) {
  const ebml = [0x1a, 0x45, 0xdf, 0xa3, 0x84, 0x42, 0x82, 0x81, 0x77] // EBML { DocType-ish payload }
  const seg = knownSegment ? [0x18, 0x53, 0x80, 0x67, 0x10, 0x00, 0x10, 0x00] : [0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]
  const info = [0x15, 0x49, 0xa9, 0x66, 0x8c, 0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40, 0x4d, 0x80, 0x82, 0x4d, 0x46]
  const cluster = [0x1f, 0x43, 0xb6, 0x75, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xe7, 0x81, 0x00]
  return new Uint8Array([...ebml, ...seg, ...info, ...cluster])
}
function readDuration(b: Uint8Array): number | null {
  for (let i = 0; i < b.length - 11; i++) if (b[i] === 0x44 && b[i + 1] === 0x89 && b[i + 2] === 0x88) return new DataView(b.buffer, b.byteOffset + i + 3, 8).getFloat64(0)
  return null
}

describe('WebM duration patch (header only)', () => {
  it('inserts a Duration element into Info', () => {
    const out = patchWebmHead(sampleHead(), 125_500)!
    expect(out).not.toBeNull()
    expect(readDuration(out)).toBe(125_500)
    // cluster bytes preserved at the end
    expect(Array.from(out.slice(-15, -11))).toEqual([0x1f, 0x43, 0xb6, 0x75])
  })
  it('marks a known segment size as unknown', () => {
    const out = patchWebmHead(sampleHead(true), 1000)!
    expect(Array.from(out.slice(13, 17))).toEqual([0x1f, 0xff, 0xff, 0xff])
    expect(readDuration(out)).toBe(1000)
  })
  it('updates an existing Duration in place', () => {
    const once = patchWebmHead(sampleHead(), 1000)!
    const twice = patchWebmHead(once, 2000)!
    expect(twice.length).toBe(once.length)
    expect(readDuration(twice)).toBe(2000)
  })
  it('leaves non-WebM data untouched', async () => {
    expect(patchWebmHead(new Uint8Array([1, 2, 3, 4]), 10)).toBeNull()
    const b = new Blob([new Uint8Array([1, 2, 3])], { type: 'video/mp4' })
    expect(await fixWebmDuration(b, 1000)).toBe(b)
  })
  it('patches a Blob, keeping the tail by reference', async () => {
    const head = sampleHead()
    const tail = new Uint8Array(300_000).fill(7)
    const fixed = await fixWebmDuration(new Blob([head, tail], { type: 'video/webm' }), 42_000)
    const bytes = new Uint8Array(await fixed.arrayBuffer())
    expect(readDuration(bytes)).toBe(42_000)
    expect(fixed.size).toBe(head.length + tail.length + 11 + 7) // Duration element + 8-byte Info size (was 1)
  })
})
