import type { Pt } from '../forge/solid'
import { take, typeUrl } from './ahead'

/** A cut typeface: outlines and metrics written by tools/cut-type.mjs. */
interface FaceFile {
  name: string
  upm: number
  ascender: number
  descender: number
  cap: number
  x: number
  glyphs: Record<string, [advance: number, outline: string]>
  kern: Record<string, number>
}

/** One solid region of a letter with the holes inside it, in em units. */
export interface Region {
  outer: Pt[]
  holes: Pt[][]
}

export interface Face {
  id: FaceId
  /** Cap height, x height, ascender and descender in em units. */
  cap: number
  x: number
  ascender: number
  descender: number
  advance(ch: string): number
  kern(a: string, b: string): number
  regions(ch: string, tolerance: number): Region[]
}

export type FaceId = 'burin' | 'router'

const cut = new Map<FaceId, Face>()

/** Bona Nova Bold is `burin`, National Park is `router`. */
export function face(id: FaceId): Face {
  const f = cut.get(id)
  if (!f) throw new Error(`Typeface "${id}" was used before it was loaded`)
  return f
}

/** Downloads and parses a typeface, reporting real bytes received. */
export async function loadFace(id: FaceId, onBytes?: (fraction: number) => void): Promise<Face> {
  const res = await take(typeUrl(id))
  if (!res.ok || !res.body) throw new Error(`Typeface ${id}: HTTP ${res.status}`)
  const total = Number(res.headers.get('content-length')) || 0
  const compressed = res.headers.has('content-encoding')
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let got = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    got += value.byteLength
    // Content-Length counts compressed bytes, so a fraction is only honest without compression.
    if (total && !compressed) onBytes?.(Math.min(1, got / total))
  }
  const file = JSON.parse(await new Blob(chunks as BlobPart[]).text()) as FaceFile
  const f = build(id, file)
  cut.set(id, f)
  onBytes?.(1)
  return f
}

function build(id: FaceId, file: FaceFile): Face {
  const k = 1 / file.upm
  const cache = new Map<string, Region[]>()
  return {
    id,
    cap: file.cap * k,
    x: file.x * k,
    ascender: file.ascender * k,
    descender: file.descender * k,
    advance: (ch) => (file.glyphs[ch] ?? file.glyphs['?'])[0] * k,
    kern: (a, b) => (file.kern[a + b] ?? 0) * k,
    regions(ch, tolerance) {
      const key = `${ch}|${tolerance}`
      let r = cache.get(key)
      if (!r) {
        const glyph = file.glyphs[ch] ?? file.glyphs['?']
        r = sort(flatten(glyph[1], k, tolerance))
        cache.set(key, r)
      }
      return r
    },
  }
}

/** Turns an outline string into closed polylines, splitting curves until they are within tolerance. */
function flatten(d: string, k: number, tolerance: number): Pt[][] {
  const loops: Pt[][] = []
  let loop: Pt[] = []
  let px = 0
  let py = 0
  const re = /([MLQCZ])([^MLQCZ]*)/g
  for (let m = re.exec(d); m; m = re.exec(d)) {
    const v = m[2] ? m[2].trim().split(/\s+/).map((s) => Number(s) * k) : []
    switch (m[1]) {
      case 'M':
        if (loop.length > 2) loops.push(loop)
        loop = [[v[0], v[1]]]
        break
      case 'L':
        loop.push([v[0], v[1]])
        break
      case 'Q': {
        const [cx, cy, x, y] = v
        const bend = Math.hypot(px - 2 * cx + x, py - 2 * cy + y) / 4
        const n = Math.max(1, Math.ceil(Math.sqrt(bend / tolerance)))
        for (let i = 1; i <= n; i++) {
          const t = i / n
          const u = 1 - t
          loop.push([u * u * px + 2 * u * t * cx + t * t * x, u * u * py + 2 * u * t * cy + t * t * y])
        }
        break
      }
      case 'C': {
        const [ax, ay, bx, by, x, y] = v
        const bend = Math.max(Math.hypot(px - 2 * ax + bx, py - 2 * ay + by), Math.hypot(ax - 2 * bx + x, ay - 2 * by + y)) * 0.75
        const n = Math.max(1, Math.ceil(Math.sqrt(bend / tolerance)))
        for (let i = 1; i <= n; i++) {
          const t = i / n
          const u = 1 - t
          const a = u * u * u
          const b = 3 * u * u * t
          const c = 3 * u * t * t
          const e = t * t * t
          loop.push([a * px + b * ax + c * bx + e * x, a * py + b * ay + c * by + e * y])
        }
        break
      }
      default:
        if (loop.length > 2) loops.push(loop)
        loop = []
    }
    if (v.length) {
      px = v[v.length - 2]
      py = v[v.length - 1]
    }
  }
  if (loop.length > 2) loops.push(loop)
  return loops.map(tidy).filter((l) => l.length > 2)
}

/** Drops repeated points, including a closing point equal to the first. */
function tidy(loop: Pt[]): Pt[] {
  const out: Pt[] = []
  for (const p of loop) {
    const q = out[out.length - 1]
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5) out.push(p)
  }
  while (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 1e-5) out.pop()
  return out
}

export function area(loop: readonly Pt[]): number {
  let a = 0
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) a += loop[j][0] * loop[i][1] - loop[i][0] * loop[j][1]
  return a / 2
}

function inside(p: Pt, loop: readonly Pt[]): boolean {
  let hit = false
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i]
    const b = loop[j]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}

/** The largest contour sets the solid direction; opposite contours are holes in whichever solid holds them. */
function sort(loops: Pt[][]): Region[] {
  if (!loops.length) return []
  const sized = loops.map((l) => ({ l, a: area(l) })).sort((p, q) => Math.abs(q.a) - Math.abs(p.a))
  const solid = Math.sign(sized[0].a)
  const regions: Region[] = []
  for (const { l, a } of sized) if (Math.sign(a) === solid) regions.push({ outer: l, holes: [] })
  for (const { l, a } of sized) {
    if (Math.sign(a) === solid) continue
    // The smallest solid that contains the hole owns it.
    const owner = regions.filter((r) => inside(l[0], r.outer)).pop()
    owner?.holes.push(l)
  }
  return regions
}
