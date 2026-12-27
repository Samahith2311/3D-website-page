import { BufferAttribute, BufferGeometry, Group, Matrix4, Quaternion, Vector3, type Mesh, type Object3D } from 'three'
import { director } from '../core/director'
import { clamp, mix, smooth } from '../core/path'
import { END_S, LOAD_START } from '../core/stations'
import type { PlanetId } from '../core/store'
import { enamel, metal, stock } from '../finish/materials'
import { HEX } from '../finish/palette'
import { meshed, pinion, pitch, toothing, wheel } from '../forge/gears'
import { circle, drillings, slab, window } from '../forge/outline'
import { plate, put, sweep, turn, weld, type Pose, type Pt } from '../forge/solid'
import { face } from '../type/face'
import { inscribe } from '../type/inscription'
import type { Chapter, Plan } from './chapter'
import { around, fit, fitMany, upright } from './fit'
import { BASE, PLACES } from './layout'
import { orbits, TEETH, turnOrbits } from './orbits'

/**
 * The frame of the machine: the cage of rings, the name, the column with its five arms,
 * the two plates and pillars of the base, and the weights that drive it all.
 */

const TAU = Math.PI * 2
const RAD = Math.PI / 180
/** The toothed arch is turned, so its east foot stays clear of the way into the base. */
const YAW = 0.42
/** Polar axis of the cage, tilted like the Earth's. */
const TILT = 23.5 * RAD

/** The great toothed arch. It stands on the base, so it covers 137 of the 180 teeth of a full circle. */
const MERIDIAN = { teeth: 180, module: 0.6 }
const ARCH = { first: -23, last: 113 } as const
/** A small carriage climbs the arch as the visitor travels. */
const CARRIAGE = { teeth: 16, module: 0.6 }
const STACK_M = 0.16
const ARBOR = 330

const LINK = 1.46
/** Kept clear of the camera's way in and out, along +X and -X. */
const CHAIN = [30, 150, 210, 330] as const

const arc = (r: number, from: number, to: number, n: number, y = 0) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n
    return new Vector3(Math.sin(a) * r, y, Math.cos(a) * r)
  })

/** Outline of the arch: teeth outside, a plain curve inside. */
function archOutline(): Pt[] {
  const per = 6
  const all = toothing({ ...MERIDIAN, detail: 0 })
  const out: Pt[] = []
  for (let i = ARCH.first; i <= ARCH.last; i++) {
    const k = ((i + MERIDIAN.teeth) % MERIDIAN.teeth) * per
    out.push(...all.slice(k, k + per))
  }
  const step = TAU / MERIDIAN.teeth
  for (let i = ARCH.last + 0.5; i >= ARCH.first - 0.5; i -= 0.5) out.push([Math.cos(i * step) * 51.8, Math.sin(i * step) * 51.8])
  return out
}

/** Radius of the shelf that carries the name. */
const NAME_R = 52.9
/** Each letter of the name, cast on its own axle, with its heading on the ring. */
let letters: { g: BufferGeometry; a: number }[] = []

/** The machine's own name, set around the front of the horizon ring. */
function name(): typeof letters {
  const cap = 7
  const k = cap / face('burin').cap
  const { geometry: g } = inscribe({ text: 'THE ORRERY', face: 'burin', align: 'center', depth: 0.13, bevel: 0.016, tracking: 0.07, tolerance: 0.0022, back: true })
  const p = g.getAttribute('position')
  const pivot = g.getAttribute('aPivot')
  const index = g.getIndex()!.array
  const out: typeof letters = []
  // Letters follow each other in the buffers, so each one is a plain slice.
  for (let v0 = 0, t0 = 0; v0 < p.count; ) {
    const px = pivot.getX(v0)
    let v1 = v0
    while (v1 < p.count && pivot.getX(v1) === px) v1++
    let t1 = t0
    while (t1 < index.length && index[t1] < v1) t1++
    const cut = (from: string, size: number) => new BufferAttribute((g.getAttribute(from).array as Float32Array).slice(v0 * size, v1 * size), size)
    const one = new BufferGeometry()
    one.setAttribute('position', cut('position', 3))
    one.setAttribute('normal', cut('normal', 3))
    one.setAttribute('aWear', cut('aWear', 2))
    one.setIndex(new BufferAttribute(new Uint16Array(index.slice(t0, t1).map((i) => i - v0)), 1))
    // Scaled about the axle, with the baseline on top of the shelf.
    out.push({ g: put(one, { p: [-px * k, cap + 0.71, 0], s: k }), a: (px * k) / NAME_R })
    v0 = v1
    t0 = t1
  }
  g.dispose()
  return out
}

/** One arm seen from the side: a tapered beam with lightening slots. Root at x = 0, tip at x = length. */
function beam(length: number): BufferGeometry {
  const top = (x: number) => 0.62 - 0.26 * (x / length)
  const low = (x: number) => -1.15 + 0.78 * Math.pow(x / length, 0.7)
  const n = 14
  const outer: Pt[] = []
  for (let i = 0; i <= n; i++) outer.push([1.1 + ((length - 0.6 - 1.1) * i) / n, low(1.1 + ((length - 1.7) * i) / n)])
  for (let i = n; i >= 0; i--) outer.push([1.1 + ((length - 1.7) * i) / n, top(1.1 + ((length - 1.7) * i) / n)])
  const holes: Pt[][] = []
  for (let x = 6.4; x < length - 3; ) {
    const w = 2.5 - 0.9 * (x / length)
    const cx = x + w / 2
    const mid = (top(cx) + low(cx)) / 2
    const h = (top(cx) - low(cx)) * 0.46
    holes.push(slab(w, h, h * 0.49, 5).map(([a, b]) => [a + cx, b + mid] as const))
    x += w + 0.62
  }
  return plate(outer, holes, { depth: 0.5, bevel: 0.07 })
}

/** The post at the end of an arm, from the elbow up to the seat under the planet. */
function post(height: number): BufferGeometry {
  const h = height
  return weld([
    turn(
      [
        [0, -1.1],
        [0.62, -1.1],
        [0.98, -0.72],
        [0.98, 0.62],
        [0.74, 0.86],
        [0.5, 0.92],
        [0.5, 1.2],
        [0.3, 1.36],
        [0.22, h * 0.5],
        [0.3, h - 1.5],
        [0.52, h - 1.32],
        [0.52, h - 1.06],
        [0.3, h - 0.92],
        [0.34, h - 0.6],
        [0.62, h - 0.3],
        [0.98, h - 0.02],
        [0.86, h + 0.02],
        [0, h - 0.2],
      ],
      { segments: 40, chamfer: 0.05 },
    ),
  ])
}

const parts: Record<string, BufferGeometry> = {}

const steps: (() => void)[] = [
  () => {
    parts.horizon = turn(
      [
        [47.3, -0.45],
        [47.9, -0.95],
        [50.9, -0.95],
        [51.5, -0.45],
        [51.5, 0.36],
        [51.14, 0.72],
        [50.55, 0.72],
        [50.55, 0.36],
        [48.55, 0.36],
        [48.55, 0.72],
        [47.66, 0.72],
        [47.3, 0.36],
      ],
      { closed: true, segments: 288, chamfer: 0.09 },
    )
    parts.dial = plate(circle(50.5, 240), [circle(48.6, 240)], { depth: 0.24, bevel: 0.03, back: false })
    parts.tick = plate(slab(0.72, 0.09, 0.02, 1), [], { depth: 0.05, back: false })
  },
  () => {
    const roman = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
    const k = 1.02 / face('burin').cap
    parts.hours = weld(
      roman.map((text, i) => {
        const g = inscribe({ text, face: 'burin', align: 'center', depth: 0.09, bevel: 0.008, tolerance: 0.006 }).geometry
        put(g, { s: k })
        const a = -(i / 12) * TAU + Math.PI / 2
        // Heads point outward, so the hours are read from the lamp.
        return put(put(g, { p: [0, 49.55 + 0.51, 0.15] }), { r: [0, 0, a - Math.PI / 2] })
      }),
    )
  },
  () => (letters = name()),
  () => {
    const box: Pt[] = slab(1.7, 0.42, 0.08, 1) as Pt[]
    const rod = circle(0.11, 8)
    const up = new Vector3(0, 1, 0)
    parts.shelf = weld([
      sweep(arc(52.9, -44 * RAD, 44 * RAD, 72, 0.5), box, up),
      sweep(arc(52.15, -44 * RAD, 44 * RAD, 72, 4.3), rod, up),
      ...[-44, -33, -22, -11, 0, 11, 22, 33, 44].map((d) =>
        put(turn([[0, 0], [0.16, 0], [0.16, 4.2], [0.26, 4.3], [0.26, 4.5], [0, 4.7]], { segments: 10 }), {
          p: [Math.sin(d * RAD) * 52.15, 0.6, Math.cos(d * RAD) * 52.15],
          r: [-Math.PI / 2, 0, 0],
        }),
      ),
    ])
  },
  () => {
    const holes = Array.from({ length: 67 }, (_, i) => {
      const a = ((ARCH.first + 3 + i * 2) * TAU) / MERIDIAN.teeth
      return circle(0.2, 8, Math.cos(a) * 52.55, Math.sin(a) * 52.55)
    })
    parts.meridian = plate(archOutline(), holes, { depth: 1.15, bevel: 0.1 })
    // Feet that hold the arch to the pillars beside it.
    parts.foot = weld([
      plate(slab(4.2, 3.4, 0.5, 4), [], { depth: 2.3, bevel: 0.14 }),
      put(plate(slab(6.6, 1.3, 0.3, 3), [slab(3.4, 0.5, 0.24, 3)], { depth: 1.1, bevel: 0.1 }), { p: [-4.4, 0, 0] }),
      ...[-1.3, 1.3].flatMap((x) => [-1, 1].map((y) => put(turn([[0, -1.35], [0.34, -1.35], [0.34, 1.35], [0, 1.35]], { segments: 6, chamfer: 0.06 }), { p: [x, y, 0] }))),
    ])
  },
  () => {
    parts.colure = turn(
      [
        [49.9, -0.38],
        [51.3, -0.38],
        [51.3, 0.38],
        [49.9, 0.38],
      ],
      { closed: true, segments: 120, chamfer: 0.1, sweep: Math.PI },
    )
    parts.clamp = plate(slab(3.4, 2.6, 0.4, 4), [], { depth: 1.7, bevel: 0.14 })
    parts.tropic = turn(
      [
        [41.6, -0.24],
        [42.4, -0.24],
        [42.4, 0.24],
        [41.6, 0.24],
      ],
      { closed: true, segments: 180, chamfer: 0.08 },
    )
    parts.edge = turn(
      [
        [45.1, -0.28],
        [45.9, -0.28],
        [45.9, 0.28],
        [45.1, 0.28],
      ],
      { closed: true, segments: 200, chamfer: 0.08 },
    )
    parts.picket = put(turn([[0, -2.2], [0.09, -2.2], [0.09, -0.5], [0.2, -0.18], [0.2, 0.18], [0.09, 0.5], [0.09, 2.2], [0, 2.2]], { segments: 8 }), {})
    parts.medal = turn(
      [
        [0, -0.2],
        [1.72, -0.2],
        [1.95, -0.06],
        [1.95, 0.24],
        [1.72, 0.34],
        [1.56, 0.34],
        [1.52, 0.22],
        [0, 0.24],
      ],
      { segments: 40, chamfer: 0.04 },
    )
    parts.medalEnamel = turn([[0, 0], [1.5, 0], [1.44, 0.05], [0, 0.11]], { segments: 40 })
  },
  () => {
    parts.rider = pinion({ ...CARRIAGE, width: 1.9, bevel: 0.08, bore: 0.7 })
    parts.riderPlate = plate(
      Array.from({ length: 40 }, (_, i): Pt => {
        const a = (i / 40) * TAU
        return [Math.cos(a) * 3.4, Math.sin(a) * 3.4 * (Math.sin(a) < 0 ? 1.95 : 1)]
      }),
      [circle(0.8, 20), circle(0.5, 14, -1.5, -4.4), circle(0.5, 14, 1.5, -4.4)],
      { depth: 0.4, bevel: 0.08 },
    )
    parts.rollers = weld([-1.5, 1.5].map((x) => put(turn([[0, -1.7], [0.46, -1.7], [0.46, 1.7], [0, 1.7]], { segments: 20, chamfer: 0.08 }), { p: [x, -4.4, 0] })))
    // The crown carries the whole cage.
    const shield: Pt[] = []
    for (let i = 0; i <= 24; i++) {
      const a = -0.5 + ((Math.PI + 1) * i) / 24
      shield.push([Math.cos(a) * 5.6, Math.sin(a) * 5.6])
    }
    shield.push([-3.4, -8.2], [3.4, -8.2])
    parts.cheek = plate(shield, [circle(0.9, 24), ...drillings(6, 3.5, 0.72, 20, 0.52)], { depth: 0.55, bevel: 0.09 })
    parts.crownPin = turn([[0, -2.6], [0.68, -2.6], [0.68, 2.6], [0, 2.6]], { segments: 24, chamfer: 0.12 })
  },
  () => {
    parts.column = turn(
      [
        [0, -14.4],
        [5, -14.4],
        [5, -13.5],
        [4.2, -13.2],
        [3.1, -13.0],
        [2.5, -12.7],
        [1.25, -12.6],
        [1.25, -7],
        [1.7, -6.9],
        [2.4, -6.6],
        [2.9, -6.1],
        [2.6, -5.95],
        [0, -6.2],
      ],
      { segments: 64, chamfer: 0.08 },
    )
    parts.arbor = turn([[0, -13.9], [1.2, -13.9], [1.2, -13.4], [0.42, -13.2], [0.42, -6.8], [0.62, -6.7], [0.62, -6.45], [0.3, -6.3], [0, -6.3]], { segments: 28, chamfer: 0.05 })
  },
  ...PLACES.map((pl) => () => {
    const [w, p] = TEETH[pl.id]
    parts[`stack-${pl.id}`] = wheel({ teeth: w, module: STACK_M, width: 0.46, bevel: 0.035, bore: 1.3, hub: 1.9, rim: 0.5, spokes: 6, bar: 0.4, web: 0.55, boss: true })
    parts[`pin-${pl.id}`] = pinion({ teeth: p, module: STACK_M, width: 0.52, bevel: 0.03, bore: 0.4 })
    parts[`beam-${pl.id}`] = weld([
      beam(pl.orbit),
      put(turn([[1.36, -0.62], [2.3, -0.62], [2.3, 0.62], [1.36, 0.62]], { closed: true, segments: 40, chamfer: 0.08 }), { r: [-Math.PI / 2, 0, 0] }),
      // Counterweight behind the column.
      put(plate(slab(4.6, 0.5, 0.1, 2), [], { depth: 0.42, bevel: 0.05 }), { p: [-3.9, 0, 0] }),
      put(turn([[0, -0.72], [0.5, -0.66], [1.15, -0.2], [1.25, 0], [1.15, 0.2], [0.5, 0.66], [0, 0.72]], { segments: 32 }), { p: [-6.5, 0, 0], r: [-Math.PI / 2, 0, 0] }),
    ])
    parts[`post-${pl.id}`] = post(-pl.arm - pl.radius - 0.35)
  }),
  () => {
    const arches = Array.from({ length: 12 }, (_, i) => window({ r1: 10, r2: 29.6, count: 12, index: i, bar: 2.1, round: 1.1, arch: 0.42 }))
    const eyes = Array.from({ length: 12 }, (_, i) => {
      const a = ((i + 0.5) / 12) * TAU
      return circle(1.15, 24, Math.cos(a) * 28.9, Math.sin(a) * 28.9)
    })
    parts.topPlate = plate(circle(BASE.r, 200), [circle(5.4, 48), ...arches, ...eyes], { depth: 1.2, bevel: 0.13 })
  },
  () => {
    parts.cornice = turn(
      [
        [31.4, -0.9],
        [33.2, -0.9],
        [34.6, -0.2],
        [34.9, 0.35],
        [34.9, 0.9],
        [34.3, 1.15],
        [31.4, 1.15],
      ],
      { closed: true, segments: 200, chamfer: 0.12 },
    )
    parts.bottomPlate = plate(circle(BASE.r, 200), [...drillings(24, 31, 0.8, 18), ...drillings(12, 24, 2.6, 32, 0.26)], { depth: 1.3, bevel: 0.14 })
    parts.bowl = turn(
      [
        [0, -29],
        [0.7, -28.7],
        [1.2, -27.6],
        [0.8, -26.4],
        [1.6, -25.8],
        [2.6, -24],
        [2.1, -22.2],
        [3.4, -21.4],
        [3.8, -20.4],
        [3.2, -19.4],
        [6, -17.4],
        [11.5, -14],
        [17.6, -9.4],
        [22.8, -4.6],
        [25.2, -2.1],
        [26.6, -1.8],
        [26.6, -0.6],
        [28.4, -0.4],
        [28.4, 0],
        [0, 0],
      ],
      { segments: 128, chamfer: 0.12 },
    )
  },
  () => {
    const H = BASE.top - BASE.floor - 1.3
    parts.shaft = turn([[0, 2.4], [0.86, 2.4], [0.98, H * 0.34], [0.78, H - 3], [0, H - 3]], { segments: 28 })
    const foot: (readonly [number, number])[] = [
      [0, 0],
      [1.9, 0],
      [1.9, 0.6],
      [1.5, 0.95],
      [1.5, 1.35],
      [1.72, 1.7],
      [1.5, 2.05],
      [1.05, 2.3],
      [1.05, 2.7],
      [0, 2.7],
    ]
    const head = foot.map(([r, z]) => [r * 0.94, H - z * 1.15] as const).reverse()
    parts.capital = weld([turn(foot, { segments: 32, chamfer: 0.06 }), turn(head, { segments: 32, chamfer: 0.06 })])
    parts.collar = turn([[0.9, -0.35], [1.22, -0.2], [1.22, 0.2], [0.9, 0.35]], { closed: true, segments: 28, chamfer: 0.05 })
    parts.gallery = turn([[32.6, -0.4], [33.6, -0.4], [33.6, 0.4], [32.6, 0.4]], { closed: true, segments: 180, chamfer: 0.1 })
    parts.screw = weld([
      turn([[0, 0], [0.42, 0], [0.42, 0.2], [0.3, 0.32], [0, 0.34]], { segments: 18, chamfer: 0.03 }),
      put(plate(slab(0.62, 0.1, 0.02, 1), [], { depth: 0.04, dirt: 1 }), { p: [0, 0, 0.35] }),
    ])
  },
  () => {
    // Cradle arms rise from the base and hold the horizon ring.
    const a = new Vector3(33, -14.6, 0)
    const b = new Vector3(45, -17.2, 0)
    const c = new Vector3(45.5, -7, 0)
    const d = new Vector3(48.9, -1, 0)
    const path = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24
      const u = 1 - t
      return new Vector3()
        .addScaledVector(a, u * u * u)
        .addScaledVector(b, 3 * u * u * t)
        .addScaledVector(c, 3 * u * t * t)
        .addScaledVector(d, t * t * t)
    })
    parts.cradle = weld([
      sweep(path, slab(0.8, 1.9, 0.2, 2), new Vector3(0, 0, 1).cross(new Vector3(1, 0, 0)), (t) => 1.15 - 0.5 * t),
      put(turn([[0, -0.7], [0.95, -0.7], [0.95, 0.7], [0, 0.7]], { segments: 32, chamfer: 0.12 }), { p: [38.6, -15.55, 0] }),
      put(turn([[0, -0.62], [0.7, -0.62], [0.7, 0.62], [0, 0.62]], { segments: 28, chamfer: 0.1 }), { p: [45, -8.6, 0] }),
    ])
  },
  () => {
    const n = 26
    const half = 0.52
    const loop = Array.from({ length: n + 1 }, (_, i) => {
      const t = (i / n) * TAU
      return new Vector3(Math.cos(t) * 0.46, Math.sin(t) * 0.5 + Math.sign(Math.sin(t)) * half * Math.min(1, Math.abs(Math.sin(t)) * 3), 0)
    })
    parts.link = sweep(loop, circle(0.17, 8), new Vector3(0, 0, 1))
    parts.weight = turn(
      [
        [0, -8],
        [0.5, -7.8],
        [0.8, -7.2],
        [0.5, -6.7],
        [2.2, -6.5],
        [2.6, -6.1],
        [2.6, -4.4],
        [2.48, -4.3],
        [2.48, 4.3],
        [2.6, 4.4],
        [2.6, 6.1],
        [2.2, 6.6],
        [1, 7.1],
        [0.78, 7.6],
        [0.78, 11],
        [0.5, 11.3],
        [0, 11.3],
      ],
      { segments: 48, chamfer: 0.08 },
    )
    parts.drumBox = weld([
      plate(slab(4.6, 6.4, 1.2, 6), [circle(1.1, 24)], { depth: 0.5, bevel: 0.09, z: 1.25 }),
      plate(slab(4.6, 6.4, 1.2, 6), [circle(1.1, 24)], { depth: 0.5, bevel: 0.09, z: -1.25 }),
      turn([[0, -1.9], [1.05, -1.9], [1.05, 1.9], [0, 1.9]], { segments: 28, chamfer: 0.1 }),
      turn([[0, -0.95], [2, -0.95], [1.5, -0.3], [1.5, 0.3], [2, 0.95], [0, 0.95]], { segments: 40, chamfer: 0.05 }),
    ])
  },
]

function assemble(): Chapter {
  const root = new Group()
  const steel = stock.steel()
  const black = stock.black()
  const lathe = stock.lathe()
  const bar = stock.bar()
  const ringBrass = metal({ patina: 0.62, tarnish: 0.7, roughness: 0.36, scale: 0.06, edge: 0.9 })
  const plateBrass = metal({ finish: 'perlage', patina: 0.5, tarnish: 0.65, roughness: 0.4, spot: 0.9, grain: 0.035, anisotropy: 0.24, scale: 0.06 })
  const plateSteel = metal({ color: '#26282a', finish: 'perlage', patina: 0.05, tarnish: 0.3, roughness: 0.42, spot: 1, grain: 0.06, anisotropy: 0.4, scale: 0.06, edgeInk: '#8d816a' })
  const inkSteel = metal({ color: '#15161a', patina: 0, tarnish: 0, edge: 0, roughness: 0.6 })
  const face = enamel({ rim: 0, crackle: 0.6, mottle: 0.3, scale: 0.12 })
  const lettering = enamel({ rim: 1, glow: 0.2, scale: 0.22, mottle: 0.16, crackle: 0.25 })
  const green = enamel({ color: HEX.verdigris, rim: 0, mottle: 0.5, crackle: 0.5, scale: 0.5 })

  // Cage
  const horizon = upright(root)
  fit(horizon, parts.horizon, ringBrass)
  const dial = new Group()
  dial.position.z = 0.42
  horizon.add(dial)
  fit(dial, parts.dial, face, { cast: false })
  fit(dial, parts.hours, inkSteel, { cast: false })
  fitMany(
    dial,
    parts.tick,
    inkSteel,
    Array.from({ length: 360 }, (_, i): Pose => {
      const a = (i / 360) * TAU
      const long = i % 5 === 0
      const r = long ? 48.98 : 48.84
      return { p: [Math.cos(a) * r, Math.sin(a) * r, 0.14], r: [0, 0, a], s: [long ? 1 : 0.6, long ? 1.6 : 1, 1] }
    }),
    { cast: false },
  )
  const axles = letters.map(({ g, a }) => {
    const mesh = fit(root, g, lettering, { p: [Math.sin(a) * NAME_R, 0, Math.cos(a) * NAME_R], r: [0, a, 0] })
    return { mesh, a, x: mesh.position.x, z: mesh.position.z }
  })
  fit(root, parts.shelf, lathe)

  const vertical = new Group()
  vertical.rotation.y = YAW
  root.add(vertical)
  fit(vertical, parts.meridian, ringBrass)
  const end = ((ARCH.first + 1.4) * TAU) / MERIDIAN.teeth
  for (const side of [1, -1])
    fit(vertical, parts.foot, black, { p: [side * Math.cos(end) * 52.7, Math.sin(end) * 52.7, 0], r: [0, side > 0 ? 0 : Math.PI, 0] })
  fit(vertical, parts.colure, ringBrass, { r: [0, Math.PI / 2, 0] })
  for (const side of [1, -1]) fit(vertical, parts.clamp, black, { p: [0, 0.2, side * 50.4], r: [0, Math.PI / 2, 0] })
  const crownAt = pitch(MERIDIAN.teeth, MERIDIAN.module) + 5
  const crown = new Group()
  crown.position.y = crownAt
  vertical.add(crown)
  fit(crown, parts.cheek, black, { p: [0, 0, 1.75] })
  fit(crown, parts.cheek, black, { p: [0, 0, -1.75] })
  fit(crown, parts.crownPin, lathe)

  const carriage = new Group()
  vertical.add(carriage)
  const rider = new Group()
  carriage.add(rider)
  rider.position.y = pitch(MERIDIAN.teeth, MERIDIAN.module) + pitch(CARRIAGE.teeth, CARRIAGE.module)
  const riderWheel = fit(rider, parts.rider, stock.wheel())
  for (const side of [1, -1]) fit(rider, parts.riderPlate, black, { p: [0, 0, side * 1.45] })
  fit(rider, parts.rollers, lathe, { p: [0, -3.9, 0] })

  const axis = new Vector3(Math.sin(TILT), Math.cos(TILT), 0)
  const polar = new Group()
  polar.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), axis)
  vertical.add(polar)
  // Only the northern tropic: the southern one would run through the base.
  fit(polar, parts.tropic, ringBrass, { p: [0, 0, Math.sqrt(50 * 50 - 42 * 42)] })

  const ecliptic = new Group()
  ecliptic.rotation.set(-Math.PI / 2 + 0.36, 0.22, 0)
  root.add(ecliptic)
  const band = new Group()
  ecliptic.add(band)
  for (const side of [-1, 1]) fit(band, parts.edge, ringBrass, { p: [0, 0, side * 2.2] })
  const spots = Array.from({ length: 144 }, (_, i) => i).filter((i) => i % 12 !== 0)
  fitMany(
    band,
    parts.picket,
    lathe,
    spots.map((i): Pose => ({ p: [Math.cos((i / 144) * TAU) * 45.5, Math.sin((i / 144) * TAU) * 45.5, 0] })),
    { cast: false },
  )
  // Twelve medallions that face outward along the radius.
  const medals = (r: number) =>
    Array.from({ length: 12 }, (_, i) => {
      const out = new Vector3(Math.cos((i / 12) * TAU), Math.sin((i / 12) * TAU), 0)
      const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), out)
      return new Matrix4().compose(out.clone().multiplyScalar(r), q, new Vector3(1, 1, 1))
    })
  fitMany(band, parts.medal, lathe, medals(45.45))
  fitMany(band, parts.medalEnamel, green, medals(45.68), { cast: false })

  // Column, wheels and arms
  const standing = upright(root)
  fit(standing, parts.column, lathe)
  const arbor = upright(root)
  const D = (96 * STACK_M) / 2
  arbor.position.set(Math.sin(ARBOR * RAD) * D, 0, Math.cos(ARBOR * RAD) * D)
  fit(arbor, parts.arbor, steel)
  const arms: { id: PlanetId; turnable: Object3D; wheel: Mesh; pin: Mesh; base: number }[] = []
  for (const pl of PLACES) {
    const g = new Group()
    g.position.y = pl.arm
    root.add(g)
    const base = pl.azimuth * RAD - Math.PI / 2
    const flat = upright(g)
    const w = fit(flat, parts[`stack-${pl.id}`], stock.wheel(), { p: [0, 0, 0.95] })
    const arm = new Group()
    g.add(arm)
    fit(arm, parts[`beam-${pl.id}`], bar)
    fit(arm, parts[`post-${pl.id}`], lathe, { p: [pl.orbit, 0, 0], r: [-Math.PI / 2, 0, 0] })
    const pin = fit(arbor, parts[`pin-${pl.id}`], stock.wheel(), { p: [0, 0, pl.arm + 0.95] })
    arms.push({ id: pl.id, turnable: arm, wheel: w, pin, base })
  }

  // Base
  const deck = upright(root, BASE.top - 0.6)
  fit(deck, parts.topPlate, plateBrass)
  fit(deck, parts.cornice, black, { p: [0, 0, -1.76] })
  fitMany(
    deck,
    parts.screw,
    stock.blued(),
    Array.from({ length: 24 }, (_, i): Pose => ({ p: [Math.cos(((i + 0.5) / 24) * TAU) * 32.4, Math.sin(((i + 0.5) / 24) * TAU) * 32.4, 0.6], r: [0, 0, i * 1.7] })),
    { cast: false },
  )
  const ground = upright(root, BASE.floor + 0.65)
  fit(ground, parts.bottomPlate, plateSteel)
  fit(ground, parts.cornice, black, { p: [0, 0, -1.8] })
  fit(ground, parts.bowl, ringBrass, { p: [0, 0, -2.6] })
  const pillars = around(10, 31, BASE.floor + 1.3, 18).map((p): Pose => ({ p: p.p, r: [-Math.PI / 2, 0, 0] }))
  fitMany(root, parts.shaft, steel, pillars)
  fitMany(root, parts.capital, lathe, pillars)
  fitMany(root, parts.collar, lathe, pillars.map((p): Pose => ({ ...p, p: [p.p![0], p.p![1] + 13, p.p![2]] })))
  fit(upright(root, -45), parts.gallery, lathe)
  fitMany(root, parts.cradle, bar, around(6, 0, 0, 36))

  // Weights and chains
  const links: Pose[] = []
  const count = 36
  for (const d of CHAIN) {
    const x = Math.sin(d * RAD) * 37.4
    const z = Math.cos(d * RAD) * 37.4
    for (let i = 0; i < count; i++) links.push({ p: [x, -16.5 - i * LINK, z], r: [0, d * RAD + (i % 2) * (Math.PI / 2), 0] })
    fit(root, parts.drumBox, black, { p: [x, -15.4, z], r: [0, d * RAD + Math.PI / 2, 0] })
  }
  const above: Pose[] = Array.from({ length: 70 }, (_, i) => ({ p: [0, crownAt + 6.4 + i * LINK * 1.8, 0], r: [0, YAW + (i % 2) * (Math.PI / 2), 0], s: 1.8 }))
  const chain = fitMany(root, parts.link, steel, links)
  fitMany(root, parts.link, steel, above, { cast: false })
  const weights = fitMany(
    root,
    parts.weight,
    lathe,
    CHAIN.map((d): Pose => ({ p: [Math.sin(d * RAD) * 37.4, 0, Math.cos(d * RAD) * 37.4], r: [-Math.PI / 2, 0, 0] })),
  )

  return {
    root,
    seen: [[LOAD_START, END_S + 1]],
    update(dt) {
      turnOrbits(dt)
      const c = director.crank
      dial.rotation.z = -c * 0.06
      // The name faces the front. For a visitor who has gone behind it, the letters stand edge-on instead of reading backwards.
      const s = director.s
      axles.forEach(({ mesh, a, x, z }, i) => {
        const late = i * 0.035
        const shown = smooth(-1.25 + late, -0.55 + late, s) * (1 - smooth(1.7 + late, 2.3 + late, s)) + smooth(18.55 + late, 19.25 + late, s)
        const sight = Math.atan2(z - director.pose[2], -(x - director.pose[0]))
        // A letter looks the same from either edge, so take the nearer quarter turn.
        const edge = a + Math.PI * (((((sight - a) / Math.PI + 0.5) % 1) + 1) % 1) - Math.PI / 2
        mesh.rotation.y = mix(edge, a, shown)
      })
      band.rotation.z = c * 0.05
      // The carriage starts low on the left and reaches the right foot at the end of the path.
      const along = clamp((director.s + 0.4) / (END_S + 0.4))
      const lean = 1.25 - along * 2.5
      carriage.rotation.z = lean
      riderWheel.rotation.z = meshed(-lean, MERIDIAN.teeth, CARRIAGE.teeth, Math.PI / 2)
      for (const a of arms) {
        const turned = a.base + orbits[a.id]
        a.turnable.rotation.y = turned
        // In the flat group, rotation about local Z equals rotation about world Y.
        a.wheel.rotation.z = turned
        const [nw, np] = TEETH[a.id]
        a.pin.rotation.z = meshed(a.wheel.rotation.z, nw, np, ARBOR * RAD - Math.PI / 2)
      }
      const fall = c * 0.22
      const slack = ((fall % (2 * LINK)) + 2 * LINK) % (2 * LINK)
      chain.position.y = -slack
      weights.position.y = -73.5 - Math.max(-9, Math.min(14, fall))
    },
  }
}

export const frame: Plan = { steps, assemble }
