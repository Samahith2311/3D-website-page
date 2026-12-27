import type { Pt } from './solid'

/** Flat outlines that plates and sweeps are cut from. */

const TAU = Math.PI * 2

export function circle(r: number, n = 48, cx = 0, cy = 0, dirt = 0): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU
    return [cx + r * Math.cos(a), cy + r * Math.sin(a), dirt] as const
  })
}

/** Rectangle with rounded corners, centred on the origin. */
export function slab(w: number, h: number, r: number, corner = 4): Pt[] {
  const x = w / 2 - r
  const y = h / 2 - r
  const out: Pt[] = []
  for (const [cx, cy, a0] of [
    [x, y, 0],
    [-x, y, 1],
    [-x, -y, 2],
    [x, -y, 3],
  ] as const) {
    for (let i = 0; i <= corner; i++) {
      const a = (a0 + i / corner) * (Math.PI / 2)
      out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
    }
  }
  return out
}

/** Rectangle with its corners cut at 45 degrees. */
export function clipped(w: number, h: number, c: number): Pt[] {
  const x = w / 2
  const y = h / 2
  return [
    [x, -y + c],
    [x, y - c],
    [x - c, y],
    [-x + c, y],
    [-x, y - c],
    [-x, -y + c],
    [-x + c, -y],
    [x - c, -y],
  ]
}

export interface WindowSpec {
  /** Inner and outer radius of the opening. */
  r1: number
  r2: number
  /** Number of openings around the wheel, and which one this is. */
  count: number
  index: number
  /** Width of the bar left between openings, at the inner and outer radius. */
  bar: number
  barOuter?: number
  /** Corner radius. */
  round: number
  /** Total twist in radians from inner to outer radius. Gives curved spokes. */
  twist?: number
  /** 0 is a plain window. 1 closes the outer end to a pointed arch. */
  arch?: number
  detail?: number
}

/** One opening between two spokes, with rounded corners. */
export function window(w: WindowSpec): Pt[] {
  const detail = w.detail ?? 1
  const twist = w.twist ?? 0
  const arch = w.arch ?? 0
  const pitch = TAU / w.count
  const mid = pitch * w.index
  const at = (u: number, v: number): Pt => {
    const r = w.r1 + (w.r2 - w.r1) * v
    const bar = w.bar + ((w.barOuter ?? w.bar) - w.bar) * v
    let half = pitch / 2 - Math.asin(Math.min(0.99, bar / 2 / r))
    if (arch > 0 && v > 1 - arch) {
      const k = (v - (1 - arch)) / arch
      half *= Math.max(0, 1 - Math.pow(k, 1.8))
    }
    const a = mid + half * (u * 2 - 1) + twist * Math.pow(v, 1.3)
    return [r * Math.cos(a), r * Math.sin(a), 0]
  }
  const width1 = Math.max(1e-3, w.r1 * pitch - w.bar)
  const width2 = Math.max(1e-3, w.r2 * pitch - (w.barOuter ?? w.bar))
  const height = w.r2 - w.r1
  const ru1 = Math.min(0.48, w.round / width1)
  const ru2 = Math.min(0.48, w.round / width2)
  const rv = Math.min(0.48, w.round / height)
  const out: Pt[] = []
  const corner = Math.max(2, Math.round(5 * detail))
  const inner = Math.max(1, Math.round(((width1 / w.r1) * 12 + 1) * detail))
  const outer = Math.max(1, Math.round(((width2 / w.r2) * 16 + 2) * detail))
  const side = Math.max(1, Math.round((Math.abs(twist) * 10 + (arch > 0 ? 10 : 1)) * detail))
  const quarter = (cu: number, cv: number, ru: number, a0: number) => {
    for (let i = 0; i <= corner; i++) {
      const a = (a0 + i / corner) * (Math.PI / 2)
      out.push(at(cu + ru * Math.cos(a), cv + rv * Math.sin(a)))
    }
  }
  // Counter-clockwise in (u, v): bottom right, right side, top right, top, top left, left side, bottom left, bottom.
  quarter(1 - ru1, rv, ru1, 3)
  const top = arch > 0 ? 1 : 1 - rv
  for (let i = 1; i < side; i++) out.push(at(1, rv + (top - rv) * (i / side)))
  if (arch > 0) out.push(at(0.5, 1))
  else {
    quarter(1 - ru2, 1 - rv, ru2, 0)
    for (let i = 1; i < outer; i++) out.push(at(1 - ru2 - (1 - 2 * ru2) * (i / outer), 1))
    quarter(ru2, 1 - rv, ru2, 1)
  }
  for (let i = side - 1; i >= 1; i--) out.push(at(0, rv + (top - rv) * (i / side)))
  quarter(ru1, rv, ru1, 2)
  for (let i = 1; i < inner; i++) out.push(at(ru1 + (1 - 2 * ru1) * (i / inner), 0))
  return out
}

/** A ring of plain round holes. */
export function drillings(count: number, at: number, r: number, n = 14, phase = 0): Pt[][] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * TAU + phase
    return circle(r, n, at * Math.cos(a), at * Math.sin(a))
  })
}

/** A pierced figure with rounded lobes: 3 for a trefoil, 4 for a quatrefoil. */
export function foil(lobes: number, r: number, cx: number, cy: number, turn = 0, n = 7): Pt[] {
  const out: Pt[] = []
  const d = r * 0.52
  const lobe = r - d
  const half = Math.PI / lobes
  // Half-angle, seen from a lobe centre, at which neighbouring lobes meet.
  const reach = Math.PI - Math.acos(Math.min(1, (d * Math.sin(half)) / lobe)) - (Math.PI / 2 - half)
  for (let k = 0; k < lobes; k++) {
    const a = turn + (k / lobes) * TAU
    const x = cx + d * Math.cos(a)
    const y = cy + d * Math.sin(a)
    for (let i = 0; i <= n; i++) {
      const b = a - reach + (2 * reach * i) / n
      out.push([x + lobe * Math.cos(b), y + lobe * Math.sin(b)])
    }
  }
  return out
}

/** The tightest smooth outline around several round bosses, the way a clockmaker saws a bridge. */
export function bridge(bosses: readonly (readonly [x: number, y: number, r: number])[], n = 40): Pt[] {
  const pts = bosses.flatMap(([x, y, r]) => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * TAU), y + r * Math.sin((i / n) * TAU)] as [number, number]))
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const turn = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: [number, number][]) => {
    const out: [number, number][] = []
    for (const p of list) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 1e-9) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  return [...half(pts), ...half([...pts].reverse())]
}
