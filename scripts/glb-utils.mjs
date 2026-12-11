// Reads the JSON chunk of a binary glTF (GLB) file without decoding geometry.
import { readFileSync } from 'node:fs'

export function readGlbJson(path) {
  const buf = readFileSync(path)
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path}: not a GLB file (bad magic)`)
  const version = buf.readUInt32LE(4)
  const jsonLen = buf.readUInt32LE(12)
  const jsonType = buf.readUInt32LE(16)
  if (jsonType !== 0x4e4f534a) throw new Error(`${path}: first chunk is not JSON`)
  return { version, json: JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) }
}

/** anatomical nodes: those with extras.anatomyId (markers excluded) */
export function anatomyNodes(json) {
  return (json.nodes ?? []).map((n) => n.extras ?? {}).filter((e) => e.anatomyId)
}
