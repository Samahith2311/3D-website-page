import { Color, Group, Matrix4, Mesh, Quaternion, SphereGeometry, Vector3, type BufferGeometry } from 'three'
import { director } from '../core/director'
import { smooth } from '../core/path'
import { END_S, LOAD_START } from '../core/stations'
import { enamel, metal, stock } from '../finish/materials'
import { wheel } from '../forge/gears'
import { circle, slab } from '../forge/outline'
import { wrap } from '../forge/sphere'
import { plate, put, sweep, turn, weld, type Pt } from '../forge/solid'
import type { Chapter, Plan } from './chapter'
import { fit, fitMany } from './fit'
import { place } from './layout'
import { anchor, stand, unworn } from './planet'

/** Fathom: a sea of thirty-one enamel discs. Each is lifted by its own cam on one shaft, a little after its neighbour. */

const R = place('fathom').radius
const TAU = Math.PI * 2
const DISCS = 31
const MIDDLE = (DISCS - 1) / 2
const STEP = (2 * R * 0.965) / (DISCS - 1)
/** How far each cam sits off centre, and how much later each disc rises than the one before it. */
const THROW = 0.2
const LAG = (TAU * 1.35) / DISCS
const parts: Record<string, BufferGeometry> = {}

/** Radius of a slice through the globe, by disc number. */
const slice = (i: number) => Math.sqrt(R * R - ((i - MIDDLE) * STEP) ** 2)

const steps: (() => void)[] = [
  () => {
    // Drawn at full size; each disc is scaled down to its place in the globe.
    const n = 168
    const rim: Pt[] = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU
      const swell = 0.62 * Math.sin(a * 9) + 0.38 * Math.sin(a * 14 + 1.3)
      const r = R * (1 + 0.022 * swell)
      // Ivory foam is laid along the crests.
      return [Math.cos(a) * r, Math.sin(a) * r, smooth(0.3, 0.62, swell)]
    })
    parts.disc = plate(rim, [circle(R * 0.3, 72)], { depth: 0.115, bevel: 0.024 })
    parts.cam = weld([
      turn([[0.1, -0.05], [R * 0.235, -0.05], [R * 0.235, 0.05], [0.1, 0.05]], { closed: true, segments: 64, chamfer: 0.014 }),
    ])
  },
  () => {
    parts.core = turn(
      Array.from({ length: 25 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 24) * Math.PI
        return [Math.cos(a) * 0.64 * (1 + 0.03 * (i % 6 === 0 ? 1 : 0)), Math.sin(a) * 0.64] as const
      }),
      { segments: 64 },
    )
    parts.rod = turn([[0, -R - 0.2], [0.07, -R - 0.2], [0.07, R + 0.2], [0, R + 0.2]], { segments: 18 })
    // One arm of the cradle: a bar that slides through the middle block, a post, and a bearing for the shaft.
    const reach = R + 0.42
    const path = [
      new Vector3(-1.4, -R - 0.12, 0),
      new Vector3(reach - 1.1, -R - 0.12, 0),
      ...Array.from({ length: 9 }, (_, i) => {
        const a = -Math.PI / 2 + ((i + 1) / 10) * (Math.PI / 2)
        return new Vector3(reach - 1.1 + Math.cos(a) * 1.1, -R + 0.98 + Math.sin(a) * 1.1, 0)
      }),
      new Vector3(reach, -R + 1.0, 0),
      new Vector3(reach, -0.3, 0),
    ]
    parts.arm = weld([
      sweep(path, slab(0.3, 0.2, 0.05, 2), new Vector3(0, 0, 1)),
      put(turn([[0.11, -0.19], [0.36, -0.19], [0.4, -0.1], [0.4, 0.1], [0.36, 0.19], [0.11, 0.19]], { closed: true, segments: 40, chamfer: 0.02 }), { p: [reach, 0, 0], r: [0, Math.PI / 2, 0] }),
      put(turn([[0, -2.2], [0.1, -2.2], [0.1, 0.42], [0.17, 0.44], [0.17, 0.56], [0, 0.6]], { segments: 20, chamfer: 0.016 }), { p: [reach, 0, 0], r: [0, Math.PI / 2, 0] }),
    ])
    parts.block = weld([
      plate(slab(1.5, 0.62, 0.12, 3), [], { depth: 0.66, bevel: 0.05 }),
      put(turn([[0, -0.72], [0.34, -0.72], [0.36, -0.56], [0.22, -0.42], [0.26, -0.26], [0, -0.2]], { segments: 40, chamfer: 0.02 }), { r: [-Math.PI / 2, 0, 0] }),
      ...[-0.5, 0.5].map((x) => put(turn([[0, 0.3], [0.09, 0.3], [0.09, 0.39], [0.05, 0.42], [0, 0.42]], { segments: 6, chamfer: 0.012 }), { p: [x, 0, 0] })),
    ])
    parts.drive = wheel({ teeth: 36, module: 0.05, width: 0.12, bevel: 0.014, bore: 0.11, hub: 0.26, rim: 0.16, spokes: 5, bar: 0.12, cut: 'watch' })
  },
  () => {
    // The ship, about as long as a thumb.
    const hull: Pt[] = [
      [-0.5, 0.2],
      [-0.47, 0.02],
      [-0.38, -0.1],
      [-0.2, -0.15],
      [0.16, -0.15],
      [0.36, -0.08],
      [0.5, 0.1],
      [0.62, 0.17],
      [0.42, 0.12],
      [0.2, 0.06],
      [-0.18, 0.06],
      [-0.24, 0.16],
    ]
    const mast = (x: number, h: number) => put(turn([[0, 0], [0.016, 0], [0.009, h], [0, h]], { segments: 8 }), { p: [x, 0, 0], r: [-Math.PI / 2, 0, 0] })
    const yard = (x: number, y: number, w: number) => put(turn([[0, -w / 2], [0.009, -w / 2], [0.012, 0], [0.009, w / 2], [0, w / 2]], { segments: 6 }), { p: [x + 0.012, y, 0] })
    const LINES = [
      [0.2, 0.2, 0.42, 0.24, 1],
      [0.2, 0.47, 0.32, 0.2, 1],
      [-0.12, 0.22, 0.5, 0.28, 1],
      [-0.12, 0.54, 0.38, 0.22, 1],
      [-0.12, 0.79, 0.24, 0.14, 1],
    ] as const
    parts.hull = weld([
      plate(hull, [], { depth: 0.17, bevel: 0.05 }),
      plate([[-0.46, 0.17], [-0.42, 0.24], [0.6, 0.19], [0.4, 0.13], [0.2, 0.075], [-0.18, 0.075], [-0.25, 0.18]], [], { depth: 0.24, bevel: 0.015 }),
      mast(0.2, 0.86),
      mast(-0.12, 1.08),
      mast(-0.38, 0.62),
      put(turn([[0, 0], [0.012, 0], [0.005, 0.36], [0, 0.36]], { segments: 6 }), { p: [0.52, 0.14, 0], r: [0, 1.15, 0.32] }),
      ...LINES.map(([x, y, w, h]) => yard(x, y + h, w + 0.04)),
    ])
    const sail = (x: number, y: number, w: number, h: number) =>
      put(wrap(plate(slab(w, h, 0.012, 1), [], { depth: 0.006, bevel: 0.0015 }), 0.36, 0.05), { p: [x - 0.36 + 0.075, y + h / 2, 0], r: [0, Math.PI / 2, 0] })
    parts.sails = weld([
      ...LINES.map(([x, y, w, h]) => sail(x, y, w, h)),
      put(plate([[0, 0], [0.3, -0.42], [0.02, -0.4]], [], { depth: 0.006, bevel: 0.0015 }), { p: [0.24, 0.72, 0] }),
      put(plate([[0, 0], [-0.26, -0.3], [0.02, -0.34]], [], { depth: 0.006, bevel: 0.0015 }), { p: [-0.36, 0.58, 0] }),
    ])
  },
]

function assemble(): Chapter {
  const { root, near, far, pose } = stand('fathom')
  const sea = enamel({ color: '#ffffff', deep: '#f0e4cb', rim: 1, mottle: 0.35, scale: 0.34, roughness: 0.24, clearcoat: 1, crackle: 0 })
  const brass = metal({ patina: 0.5, tarnish: 0.6, roughness: 0.32, scale: 0.34 })
  const bright = metal({ patina: 0.1, tarnish: 0.3, roughness: 0.26, scale: 0.6 })

  const globe = new Group()
  globe.rotation.set(0.06, -0.5, 0.05)
  near.add(globe)
  const side = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)
  const blank = Array.from({ length: DISCS }, () => new Matrix4())
  const discs = fitMany(globe, parts.disc, sea, blank)
  // Fired in a graded set: deep water at both ends, shallows in the middle.
  const abyss = new Color('#0b3440')
  const shoal = new Color('#4f9e8d')
  const ink = new Color()
  for (let i = 0; i < DISCS; i++) discs.setColorAt(i, ink.copy(abyss).lerp(shoal, Math.pow(1 - Math.abs(i - MIDDLE) / MIDDLE, 0.85)))
  const cams = fitMany(globe, parts.cam, bright, blank, { cast: false })
  const shaft = new Group()
  globe.add(shaft)
  fit(shaft, parts.core, stock.wheel(), { r: [0, Math.PI / 2, 0] })
  fit(shaft, parts.rod, stock.steel(), { r: [0, Math.PI / 2, 0], cast: false })
  fit(globe, parts.block, brass, { p: [0, -R - 0.12, 0] })
  const arms = [1, -1].map((s) => {
    const g = new Group()
    globe.add(g)
    fit(g, parts.arm, brass, { r: [0, s > 0 ? 0 : Math.PI, 0] })
    const w = fit(g, parts.drive, stock.wheel(), { p: [s * (R + 0.82), 0, 0], r: [0, (s * Math.PI) / 2, 0] })
    return { g, w, s }
  })

  const ship = new Group()
  globe.add(ship)
  ship.scale.setScalar(1.25)
  fit(ship, parts.hull, bright, { cast: false })
  fit(ship, parts.sails, enamel({ rim: 0, scale: 0.9, mottle: 0.3, clearcoat: 0.2, roughness: 0.6 }), { cast: false })

  far.add(new Mesh(unworn(new SphereGeometry(R, 28, 18)), enamel({ color: '#3f8a7b', rim: 0, mottle: 0.35, scale: 0.34, roughness: 0.24, clearcoat: 1 })))

  const leftDisc = anchor('fathom', globe, -2, 1.9, 0.4)
  const shaftEnd = anchor('fathom', globe, R + 0.8, 0.1, 0.1)
  anchor('fathom', ship, 0.1, 0.62, 0)
  anchor('fathom', shaft, 0, -0.3, 0.5)

  const m = new Matrix4()
  const q = new Quaternion()
  const own = new Quaternion()
  const p = new Vector3()
  const s = new Vector3()
  const Z = new Vector3(0, 0, 1)
  let phase = 0
  let drawn = NaN

  return {
    root,
    seen: [[LOAD_START, END_S + 1]],
    update(dt) {
      const k = pose()
      if (!near.visible) return
      // Opened, it runs by itself. Otherwise the visitor drives it.
      phase += dt * k * 1.5
      const turned = director.crank * 1.3 + phase
      const stamp = turned + k * 1000
      if (stamp === drawn) return
      drawn = stamp
      const spread = 1 + 0.36 * k
      const gap = 1.15 * k
      const lift = (i: number) => THROW * Math.sin(turned - i * LAG)
      const across = (i: number) => (i - MIDDLE) * STEP * spread + (i > MIDDLE ? gap : -gap)
      globe.rotation.y = -0.5 + 0.34 * k
      for (let i = 0; i < DISCS; i++) {
        const r = slice(i) / R
        own.setFromAxisAngle(Z, i * 0.105)
        q.copy(side).multiply(own)
        m.compose(p.set(across(i), lift(i), 0), q, s.set(r, r, 1))
        discs.setMatrixAt(i, m)
        q.copy(side)
        m.compose(p.set(across(i), lift(i), THROW * 0.5 * Math.cos(turned - i * LAG)), q, s.set(r, r, 1))
        cams.setMatrixAt(i, m)
      }
      discs.instanceMatrix.needsUpdate = true
      cams.instanceMatrix.needsUpdate = true
      shaft.rotation.x = turned
      const slide = (DISCS - 1) / 2 * STEP * 0.36 * k + gap
      for (const a of arms) {
        a.g.position.x = a.s * slide
        a.w.rotation.z = a.s * turned
      }
      leftDisc.position.x = across(6)
      shaftEnd.position.x = R + 0.6 + slide
      // The ship sits on the middle disc and leans with the slope of the swell.
      ship.position.set(across(MIDDLE), R + 0.2 + lift(MIDDLE), 0)
      ship.rotation.z = Math.atan2(lift(MIDDLE + 1) - lift(MIDDLE - 1), 2 * STEP) * 0.45
    },
  }
}

export const fathom: Plan = { steps, assemble }
