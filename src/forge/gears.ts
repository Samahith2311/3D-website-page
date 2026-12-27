import type { BufferGeometry } from 'three'
import { circle, drillings, window } from './outline'
import { plate, put, turn, weld, type Pt } from './solid'

const TAU = Math.PI * 2

/** Pitch radius. Two wheels mesh when their centres are the sum of their pitch radii apart. */
export const pitch = (teeth: number, module: number) => (teeth * module) / 2

export interface Teeth {
  teeth: number
  module: number
  /** `mill` is a sturdy machine tooth. `watch` has the slim pointed-arch tooth of clock wheels. */
  cut?: 'mill' | 'watch'
  /** 1 for wheels seen up close, 0 for distant ones. */
  detail?: 0 | 1
}

const CUTS = {
  // Half widths as a share of the tooth pitch, from root to tip, with height above the pitch circle in modules.
  mill: [
    [0.31, -1.2],
    [0.272, -0.95],
    [0.243, 0],
    [0.196, 0.55],
    [0.142, 0.93],
    [0.115, 1],
  ],
  watch: [
    [0.285, -1.35],
    [0.236, -1.1],
    [0.224, 0],
    [0.19, 0.55],
    [0.12, 1.0],
    [0.045, 1.22],
  ],
} as const

/** Outline of an external wheel. Tooth zero is centred on angle zero. Dirt collects in the roots. */
export function toothing(t: Teeth): Pt[] {
  const cut = CUTS[t.cut ?? 'mill']
  const steps = (t.detail ?? 1) === 1 ? cut : [cut[0], cut[2], cut[5]]
  const r = pitch(t.teeth, t.module)
  const step = TAU / t.teeth
  const out: Pt[] = []
  const at = (a: number, h: number) => {
    const rr = r + h * t.module
    const dirt = Math.max(0, Math.min(1, (0.35 - h) / 1.5))
    out.push([rr * Math.cos(a), rr * Math.sin(a), dirt])
  }
  for (let i = 0; i < t.teeth; i++) {
    const c = i * step
    for (const [w, h] of steps) at(c - w * step, h)
    for (let k = steps.length - 1; k >= 0; k--) at(c + steps[k][0] * step, steps[k][1])
  }
  return out
}

/** Outline for a ring with teeth pointing inward, used as a hole. The ring's own tooth zero is on angle zero. */
export function innerToothing(t: Teeth): Pt[] {
  const r = pitch(t.teeth, t.module)
  const step = TAU / t.teeth
  const out: Pt[] = []
  // Mirror of the external tooth about the pitch circle: the opening is widest at the pitch circle and closes outward.
  const cut = [
    [0.36, -1],
    [0.3, -0.7],
    [0.257, 0],
    [0.215, 0.7],
    [0.17, 1.2],
  ] as const
  const at = (a: number, h: number) => {
    const rr = r + h * t.module
    out.push([rr * Math.cos(a), rr * Math.sin(a), Math.max(0, Math.min(1, h * 0.8))])
  }
  for (let i = 0; i < t.teeth; i++) {
    const c = (i + 0.5) * step
    for (const [w, h] of cut) at(c - w * step, h)
    for (let k = cut.length - 1; k >= 0; k--) at(c + cut[k][0] * step, cut[k][1])
  }
  return out
}

export interface WheelSpec extends Teeth {
  width: number
  bevel: number
  /** Radius of the hole for the arbor. */
  bore: number
  /** Radius of the solid centre. */
  hub: number
  /** Solid band between the tooth roots and the openings. */
  rim: number
  spokes?: number
  /** Spoke width. */
  bar?: number
  twist?: number
  arch?: number
  /** A second row of openings, as a share of the web height. */
  tier?: number
  /** Ring of drilled holes in the rim. */
  drilled?: number
  /** Thickness of the web compared with the rim. */
  web?: number
  boss?: boolean
}

/** A complete clock wheel: toothed rim, thinner spoked web, raised boss. One casting. */
export function wheel(w: WheelSpec): BufferGeometry {
  const detail = w.detail ?? 1
  const root = pitch(w.teeth, w.module) - (w.cut === 'watch' ? 1.35 : 1.2) * w.module
  const inner = root - w.rim
  const parts: BufferGeometry[] = []
  const curve = Math.max(36, Math.min(128, Math.round(w.teeth * (detail ? 1.4 : 0.8))))

  const holes: Pt[][] = [circle(inner, curve)]
  if (w.drilled) holes.push(...drillings(w.drilled, root - w.rim * 0.5, w.rim * 0.2, detail ? 16 : 8, Math.PI / w.drilled))
  parts.push(plate(toothing(w), holes, { depth: w.width, bevel: w.bevel }))

  const spokes = w.spokes ?? 6
  const webDepth = w.width * (w.web ?? 0.5)
  const lap = Math.min(w.rim * 0.3, w.bevel * 2)
  const cuts: Pt[][] = [circle(w.bore, detail ? 28 : 14)]
  const bar = w.bar ?? w.rim
  const r1 = w.hub
  const r2 = inner - lap * 0.2
  const round = Math.min(bar * 0.8, (r2 - r1) * 0.22)
  if (w.tier) {
    const rm = r1 + (r2 - r1) * w.tier
    const band = bar * 0.75
    for (let i = 0; i < spokes; i++)
      cuts.push(window({ r1, r2: rm - band / 2, count: spokes, index: i, bar, round, twist: (w.twist ?? 0) * w.tier, detail: detail ? 1 : 0.5 }))
    for (let i = 0; i < spokes * 2; i++)
      cuts.push(
        window({ r1: rm + band / 2, r2, count: spokes * 2, index: i + 0.5, bar: bar * 0.7, round: round * 0.8, twist: (w.twist ?? 0) * (1 - w.tier), arch: w.arch, detail: detail ? 1 : 0.5 }),
      )
  } else {
    for (let i = 0; i < spokes; i++)
      cuts.push(window({ r1, r2, count: spokes, index: i, bar: bar * 1.15, barOuter: bar, round, twist: w.twist, arch: w.arch, detail: detail ? 1 : 0.5 }))
  }
  parts.push(plate(circle(inner + lap, curve), cuts, { depth: webDepth, bevel: w.bevel * 0.8 }))

  if (w.boss ?? true) {
    const h = w.width * 0.62
    const R = Math.min(w.hub * 0.86, w.bore + (w.hub - w.bore) * 0.8)
    parts.push(
      turn(
        [
          [w.bore, -h],
          [R * 0.8, -h],
          [R * 0.8, -h * 0.82],
          [R, -h * 0.76],
          [R, h * 0.76],
          [R * 0.8, h * 0.82],
          [R * 0.8, h],
          [w.bore, h],
        ],
        { closed: true, segments: detail ? 40 : 20, chamfer: w.bevel },
      ),
    )
  }
  return weld(parts)
}

/** A small solid pinion with its own short shoulder. */
export function pinion(t: Teeth & { width: number; bevel: number; bore: number }): BufferGeometry {
  const r = pitch(t.teeth, t.module)
  const parts = [plate(toothing({ cut: 'watch', ...t }), [circle(t.bore, 24)], { depth: t.width, bevel: t.bevel })]
  for (const side of [-1, 1])
    parts.push(
      put(
        turn(
          [
            [t.bore, 0],
            [r * 0.66, 0],
            [r * 0.66, t.width * 0.12],
            [t.bore, t.width * 0.12],
          ],
          { closed: true, segments: 32, chamfer: t.bevel * 0.7 },
        ),
        { p: [0, 0, side > 0 ? t.width / 2 : -t.width * 0.62] },
      ),
    )
  return weld(parts)
}

/**
 * Angle of wheel B so that its gaps receive the teeth of wheel A.
 * `phi` is the direction from A's centre to B's centre, in the plane both turn in.
 *
 * At the line of centres, A shows tooth phase (phi - a) Na and B shows (phi + pi - b) Nb. As the wheels
 * turn these change by opposite amounts, and a tooth must always face a gap, so their sum is pi.
 */
export function meshed(a: number, teethA: number, teethB: number, phi: number): number {
  return phi + Math.PI + ((phi - a) * teethA - Math.PI) / teethB
}

/** Same, for a small wheel running inside a toothed ring. Both turn the same way. */
export function meshedInside(ring: number, teethRing: number, teethWheel: number, phi: number): number {
  return phi - (Math.PI + (phi - ring) * teethRing) / teethWheel
}
