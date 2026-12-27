import { Group, Matrix4, Mesh, Quaternion, SphereGeometry, Vector3, type BufferGeometry } from 'three'
import { damp, mix } from '../core/path'
import { director } from '../core/director'
import { END_S, LOAD_START } from '../core/stations'
import { metal, stock } from '../finish/materials'
import { pinion, pitch, wheel, meshed } from '../forge/gears'
import { circle, drillings, slab, window } from '../forge/outline'
import { plate, put, turn, weld, type Pose } from '../forge/solid'
import { sound } from '../sound/engine'
import type { Chapter, Plan } from './chapter'
import { fit, fitMany } from './fit'
import { place } from './layout'
import { anchor, stand } from './planet'
import { NOTES, TUNE } from './tune'

/**
 * Carillon: a music box with hoops for a body and three flat rings around it.
 * The pins on the cylinder are the tune. What you hear is what is on the brass.
 */

const R = place('carillon').radius
const TAU = Math.PI * 2
const parts: Record<string, BufferGeometry> = {}

const HOOPS = 9
const hoopY = (i: number) => ((i - (HOOPS - 1) / 2) / ((HOOPS - 1) / 2)) * R * 0.9
const DRUM = 0.86
const TRACKS = NOTES.length
const trackY = (t: number) => -1.42 + (t / (TRACKS - 1)) * 2.84
/** Where the comb touches the cylinder. Toward the visitor and a little left. */
const TOUCH = -2.05

const steps: (() => void)[] = [
  () => {
    for (let i = 0; i < HOOPS; i++) {
      const y = hoopY(i)
      const r = Math.sqrt(R * R - y * y)
      const wide = i === 0 || i === HOOPS - 1 ? 0.5 : 0.36
      parts[`hoop${i}`] = weld([
        turn([[r - wide, -0.05], [r - 0.03, -0.05], [r + 0.02, -0.02], [r + 0.02, 0.02], [r - 0.03, 0.05], [r - wide, 0.05]], { closed: true, segments: 112, chamfer: 0.012 }),
        turn([[r - wide - 0.02, -0.09], [r - wide + 0.05, -0.09], [r - wide + 0.05, 0.09], [r - wide - 0.02, 0.09]], { closed: true, segments: 112, chamfer: 0.014 }),
      ])
    }
  },
  () => {
    // Four posts carry the hoops. They bend with the globe.
    parts.stem = turn([[0, -R * 0.92], [0.075, -R * 0.92], [0.075, R * 0.92], [0, R * 0.92]], { segments: 16 })
    const cap = [[0, 0], [0.62, 0], [0.62, 0.08], [0.4, 0.16], [0.4, 0.26], [0.16, 0.34], [0.12, 0.5], [0, 0.52]] as const
    parts.cap = turn(cap, { segments: 48, chamfer: 0.016 })
  },
  () => {
    // Three rings, sawn from one sheet: slots, drilled dots and a rim of fine teeth.
    const slots = (r1: number, r2: number, count: number, bar: number) => Array.from({ length: count }, (_, i) => window({ r1, r2, count, index: i, bar, round: 0.05 }))
    parts.ring0 = plate(circle(4.42, 200), [circle(3.62, 180), ...slots(3.78, 4.12, 24, 0.2), ...drillings(72, 4.27, 0.035, 8)], { depth: 0.09, bevel: 0.022 })
    parts.ring1 = plate(circle(5.34, 220), [circle(4.54, 200), ...slots(4.98, 5.2, 48, 0.12), ...drillings(48, 4.78, 0.085, 14)], { depth: 0.09, bevel: 0.022 })
    parts.ring2 = plate(circle(5.86, 240), [circle(5.46, 220), ...drillings(96, 5.66, 0.05, 10)], { depth: 0.09, bevel: 0.022 })
  },
  () => {
    parts.drum = weld([
      turn(
        [
          [0, -1.72],
          [0.3, -1.72],
          [0.3, -1.62],
          [DRUM + 0.05, -1.62],
          [DRUM + 0.05, -1.53],
          [DRUM, -1.51],
          [DRUM, 1.51],
          [DRUM + 0.05, 1.53],
          [DRUM + 0.05, 1.62],
          [0.3, 1.62],
          [0.3, 1.72],
          [0, 1.72],
        ],
        { segments: 96, chamfer: 0.014 },
      ),
      turn([[0, -2.5], [0.09, -2.5], [0.09, 2.6], [0, 2.6]], { segments: 18 }),
    ])
    parts.pin = turn([[0, 0], [0.028, 0], [0.022, 0.1], [0, 0.105]], { segments: 8 })
    parts.great = wheel({ teeth: 60, module: 0.042, width: 0.12, bevel: 0.013, bore: 0.1, hub: 0.3, rim: 0.2, spokes: 6, bar: 0.14, cut: 'watch' })
    parts.small = weld([pinion({ teeth: 14, module: 0.042, width: 0.3, bevel: 0.013, bore: 0.05 }), turn([[0, -0.5], [0.05, -0.5], [0.05, 5.0], [0, 5.0]], { segments: 14 })])
  },
  () => {
    // Longer teeth sound lower. Each is filed thin near its root to tune it.
    for (let t = 0; t < TRACKS; t++) {
      const long = 1.32 - 0.56 * (t / (TRACKS - 1))
      parts[`tooth${t}`] = weld([
        put(plate(slab(long, 0.086, 0.01, 1), [], { depth: 0.04, bevel: 0.007 }), { p: [long / 2, 0, 0] }),
        put(plate(slab(0.12, 0.05, 0.008, 1), [], { depth: 0.05, bevel: 0.006 }), { p: [long + 0.03, 0, 0] }),
      ])
    }
    parts.bed = weld([
      plate(slab(0.62, 3.2, 0.06, 3), [...[-1.25, 0, 1.25].map((y) => circle(0.07, 16, -0.1, y))], { depth: 0.16, bevel: 0.026 }),
      ...[-1.25, 0, 1.25].map((y) => put(turn([[0, 0], [0.12, 0], [0.12, 0.06], [0.07, 0.1], [0, 0.1]], { segments: 20, chamfer: 0.012 }), { p: [-0.1, y, 0.08] })),
    ])
    // Air brake: two blades on a fast spindle.
    parts.fly = weld([
      turn([[0, 0], [0.045, 0], [0.045, 1.1], [0.09, 1.13], [0.09, 1.22], [0, 1.26]], { segments: 16, chamfer: 0.01 }),
      ...[1, -1].map((s) => put(plate(slab(0.62, 0.5, 0.06, 4), [circle(0.09, 18, 0.12 * s, 0)], { depth: 0.022, bevel: 0.006 }), { p: [s * 0.36, 0, 0.74], r: [Math.PI / 2, 0, 0] })),
    ])
  },
]

function assemble(): Chapter {
  const { root, near, far, pose } = stand('carillon')
  const brass = metal({ finish: 'turned', patina: 0.45, tarnish: 0.6, roughness: 0.3, scale: 0.3, grain: 0.18 })
  const sheet = metal({ color: '#d2a75c', finish: 'turned', patina: 0.35, tarnish: 0.55, roughness: 0.32, scale: 0.26, grain: 0.22 })
  const bright = metal({ color: '#d9b06a', patina: 0.1, tarnish: 0.35, roughness: 0.24, scale: 0.5 })
  const tined = metal({ color: '#a9aeb0', patina: 0, tarnish: 0.15, roughness: 0.3, finish: 'straight', scale: 0.8, edgeInk: '#d9dcdc' })

  const lie = (parent: Group, y = 0) => {
    const g = new Group()
    g.rotation.x = -Math.PI / 2
    g.position.y = y
    parent.add(g)
    return g
  }
  const body = new Group()
  body.rotation.z = 0.06
  near.add(body)
  const hoops = Array.from({ length: HOOPS }, (_, i) => {
    const g = lie(body, hoopY(i))
    fit(g, parts[`hoop${i}`], brass)
    return g
  })
  const top = lie(body, R * 0.92)
  fit(top, parts.cap, brass)
  const foot = lie(body, -R * 0.92)
  fit(foot, parts.cap, brass, { r: [Math.PI, 0, 0] })

  const tilted = new Group()
  tilted.rotation.set(0.3, 0, -0.2)
  near.add(tilted)
  const rings = [0, 1, 2].map((i) => {
    const g = lie(tilted)
    fit(g, parts[`ring${i}`], sheet)
    return g
  })

  const works = new Group()
  body.add(works)
  const cylinder = lie(works)
  fit(cylinder, parts.drum, metal({ color: '#d9b06a', patina: 0, tarnish: 0.2, roughness: 0.34, scale: 0.5, edge: 0.6 }))
  const pins: Pose[] = TUNE.map(({ step, note }) => {
    const a = step * TAU
    return { p: [Math.cos(a) * DRUM, Math.sin(a) * DRUM, trackY(note)], r: [0, Math.PI / 2, 0] }
  })
  fitMany(
    cylinder,
    parts.pin,
    tined,
    pins.map((p, i) => {
      const a = TUNE[i].step * TAU
      return new Matrix4().compose(new Vector3(...p.p!), new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(Math.cos(a), Math.sin(a), 0)), new Vector3(1, 1, 1))
    }),
    { cast: false },
  )
  const gearY = -1.95
  const great = fit(lie(works, gearY), parts.great, stock.wheel())
  const far1 = pitch(60, 0.042) + pitch(14, 0.042)
  const layAt = 2.4
  const lay = lie(works, gearY)
  lay.position.x = Math.cos(layAt) * far1
  lay.position.z = -Math.sin(layAt) * far1
  const small = fit(lay, parts.small, stock.steel(), { cast: false })

  // The comb stands beside the cylinder, tips just clear of the brass.
  const comb = new Group()
  comb.rotation.y = TOUCH + Math.PI
  works.add(comb)
  const reach = DRUM + 0.08
  const teeth = Array.from({ length: TRACKS }, (_, t) => {
    const long = 1.32 - 0.56 * (t / (TRACKS - 1)) + 0.09
    const g = new Group()
    g.position.set(-reach - long, trackY(t), 0)
    comb.add(g)
    fit(g, parts[`tooth${t}`], tined, { cast: false })
    return { g, bend: 0 }
  })
  fit(comb, parts.bed, stock.steel(), { p: [-reach - 1.42, 0, -0.05], r: [0, 0, 0] })

  const flying = lie(body, R * 0.92 + 0.5)
  const fly = fit(flying, parts.fly, bright)

  far.add(new Mesh(new SphereGeometry(R, 24, 16), stock.wheel()))
  const farRing = new Mesh(parts.ring1, sheet)
  farRing.rotation.set(-Math.PI / 2 + 0.3, 0, -0.2)
  far.add(farRing)

  const ringAt = anchor('carillon', tilted, 4.6, 0, 1.6)
  anchor('carillon', works, 0.55, 0.9, 0.66)
  anchor('carillon', comb, -reach - 0.7, 0.4, 0.05)
  anchor('carillon', body, 0.3, R + 1.1, 0)

  let turned = 0
  let phase = 0
  let last = director.crank
  let spin = 0

  return {
    root,
    seen: [[LOAD_START, END_S + 1]],
    update(dt) {
      const k = pose()
      const driven = (director.crank - last) * 0.5
      last = director.crank
      if (!near.visible) return
      // One bar takes about eight seconds, as long as the fly allows.
      phase += dt * 0.1 * k * TAU
      const now = turned + driven + dt * 0.1 * k * TAU
      const playing = k > 0.4
      for (const { step, note } of TUNE) {
        // A pin reaches the comb when the cylinder has turned it to the touching angle.
        const a = TOUCH - step * TAU
        const before = Math.floor((turned - a) / TAU)
        const after = Math.floor((now - a) / TAU)
        if (after !== before) {
          teeth[note].bend = 1
          if (playing) sound.chime(NOTES[note], 0.55 + 0.45 * Math.sin(step * 40) ** 2)
        }
      }
      turned = now
      cylinder.rotation.z = turned
      great.rotation.z = turned
      small.rotation.z = meshed(turned, 60, 14, layAt)
      for (const t of teeth) {
        t.bend = damp(t.bend, 0, 9, dt)
        t.g.rotation.y = t.bend * 0.07 * Math.cos(t.bend * 40)
      }
      const rate = Math.abs(driven / Math.max(dt, 1e-3)) * 6 + k * 13
      spin = damp(spin, rate, 1.4, dt)
      fly.rotation.z += spin * dt

      hoops.forEach((h, i) => {
        const side = i - (HOOPS - 1) / 2
        const y = hoopY(i)
        // The middle hoop drops with the lower half, so the cylinder stands free.
        h.position.y = y + k * (side > 0 ? 1.35 + side * 0.1 : -0.55 + side * 0.02 - 0.12 * Math.abs(side))
      })
      top.position.y = R * 0.92 + k * 1.75
      flying.position.y = top.position.y + 0.5
      comb.position.set(Math.cos(TOUCH) * k * 0.55, 0, -Math.sin(TOUCH) * k * 0.55)
      rings.forEach((r, i) => {
        r.position.y = k * mix(-1.15, -2.15, i / 2)
        r.rotation.z = turned * [0.12, -0.08, 0.05][i]
      })
      ringAt.position.y = -k * 1.15
    },
  }
}

export const carillon: Plan = { steps, assemble }
