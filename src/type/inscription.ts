import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three'
import { plate, weld } from '../forge/solid'
import { face, type FaceId } from './face'

/** Sets lines of text as solid letters. All lengths are in em units: scale the mesh to size it. */

export interface InscriptionSpec {
  text: string
  face?: FaceId
  depth?: number
  bevel?: number
  align?: 'left' | 'center' | 'right'
  /** Longest line, in em. */
  wrap?: number
  leading?: number
  tracking?: number
  /** Largest gap between a curve and its straight segments, in em. */
  tolerance?: number
  /** Give letters a back. Needed only when they can be seen from behind. */
  back?: boolean
}

export interface Inscription {
  geometry: BufferGeometry
  width: number
  /** From the top of the capitals to the last baseline. */
  height: number
  lines: number
}

const castings = new Map<string, BufferGeometry | null>()

function letter(id: FaceId, ch: string, depth: number, bevel: number, tolerance: number, back: boolean): BufferGeometry | null {
  const key = `${id}|${ch}|${depth}|${bevel}|${tolerance}|${back}`
  let g = castings.get(key)
  if (g === undefined) {
    const regions = face(id).regions(ch, tolerance)
    g = regions.length ? weld(regions.map((r) => plate(r.outer, r.holes, { depth, bevel, side: 1, back }))) : null
    castings.set(key, g)
  }
  return g
}

export function measure(id: FaceId, text: string, tracking = 0): number {
  const f = face(id)
  let w = 0
  for (let i = 0; i < text.length; i++) {
    w += f.advance(text[i]) + tracking
    if (i < text.length - 1) w += f.kern(text[i], text[i + 1])
  }
  return Math.max(0, w - tracking)
}

function fill(id: FaceId, text: string, wrap: number, tracking: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (line && measure(id, next, tracking) > wrap) {
        lines.push(line)
        line = word
      } else line = next
    }
    lines.push(line)
  }
  return lines
}

/** Breaks lines so they come out close to equal length, without using more lines than needed. */
export function breakLines(id: FaceId, text: string, wrap: number, tracking = 0): string[] {
  const best = fill(id, text, wrap, tracking)
  if (best.length < 2 || !Number.isFinite(wrap)) return best
  let lo = wrap * 0.5
  let hi = wrap
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2
    if (fill(id, text, mid, tracking).length <= best.length) hi = mid
    else lo = mid
  }
  return fill(id, text, hi, tracking)
}

export function inscribe(spec: InscriptionSpec): Inscription {
  const id = spec.face ?? 'router'
  const f = face(id)
  const depth = spec.depth ?? 0.07
  const bevel = spec.bevel ?? 0.012
  const tracking = spec.tracking ?? 0
  const leading = spec.leading ?? 1.42
  const tolerance = spec.tolerance ?? 0.004
  const align = spec.align ?? 'left'
  const lines = breakLines(id, spec.text, spec.wrap ?? Infinity, tracking)

  interface Placed {
    g: BufferGeometry
    x: number
    y: number
    pivot: number
    order: number
  }
  const placed: Placed[] = []
  let width = 0
  const total = Math.max(1, lines.join('').length - 1)
  let n = 0
  lines.forEach((line, row) => {
    const w = measure(id, line, tracking)
    width = Math.max(width, w)
    let x = align === 'left' ? 0 : align === 'center' ? -w / 2 : -w
    const y = -f.cap - row * leading
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      const g = letter(id, ch, depth, bevel, tolerance, spec.back ?? false)
      const adv = f.advance(ch)
      if (g) placed.push({ g, x, y, pivot: x + adv / 2, order: n / total })
      n++
      x += adv + tracking + (i < line.length - 1 ? f.kern(ch, line[i + 1]) : 0)
    }
  })

  let verts = 0
  let tris = 0
  for (const { g } of placed) {
    verts += g.getAttribute('position').count
    tris += g.getIndex()!.count
  }
  const pos = new Float32Array(verts * 3)
  const nor = new Float32Array(verts * 3)
  const wear = new Float32Array(verts * 2)
  const pivot = new Float32Array(verts * 3)
  const idx = verts > 65535 ? new Uint32Array(tris) : new Uint16Array(tris)
  let v = 0
  let t = 0
  for (const { g, x, y, pivot: px, order } of placed) {
    const p = g.getAttribute('position')
    const src = p.array as Float32Array
    nor.set(g.getAttribute('normal').array as Float32Array, v * 3)
    wear.set(g.getAttribute('aWear').array as Float32Array, v * 2)
    for (let i = 0; i < p.count; i++) {
      const o = (v + i) * 3
      pos[o] = src[i * 3] + x
      pos[o + 1] = src[i * 3 + 1] + y
      pos[o + 2] = src[i * 3 + 2]
      pivot[o] = px
      pivot[o + 1] = y + f.x / 2
      pivot[o + 2] = order
    }
    const si = g.getIndex()!.array
    for (let i = 0; i < si.length; i++) idx[t + i] = si[i] + v
    t += si.length
    v += p.count
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new BufferAttribute(nor, 3))
  geometry.setAttribute('aWear', new BufferAttribute(wear, 2))
  geometry.setAttribute('aPivot', new BufferAttribute(pivot, 3))
  geometry.setIndex(new BufferAttribute(idx, 1))
  const height = f.cap + (lines.length - 1) * leading
  const left = align === 'left' ? 0 : align === 'center' ? -width / 2 : -width
  geometry.boundingSphere = new Sphere(new Vector3(left + width / 2, -height / 2, 0), Math.hypot(width, height) / 2 + 1)
  return { geometry, width, height, lines: lines.length }
}

/** Drops cached letter castings once every inscription has been set. */
export function clearCastings() {
  for (const g of castings.values()) g?.dispose()
  castings.clear()
}
