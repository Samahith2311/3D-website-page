import { Vector3 } from 'three'
import { APPROACH, beside, centre, CORE, FRONT, FRONT_LOOK, HEART_TURN, outward, place } from '../world/layout'
import { Track, type TrackKey } from './path'
import type { PlanetId, StopId } from './store'

/**
 * The camera path. One step of `s` is about one screen of scroll, and more where the camera turns fast (see pace.ts).
 * Negative values are the loading core and the flight out of it.
 *
 * Each key stores: position, look target, vertical field of view, roll, lens shift for wide and tall screens,
 * focus distance, depth that stays sharp, and blur strength.
 *
 * Lens shift slides the picture without turning the camera, so a subject can sit beside its caption
 * without changing perspective.
 */
export const POSE = { p: 0, l: 3, fov: 6, roll: 7, wide: 8, tall: 10, focus: 12, sharp: 13, blur: 14, size: 15 } as const

type P2 = readonly [number, number]

interface Shot {
  p: Vector3
  l: Vector3
  fov: number
  roll?: number
  wide?: P2
  tall?: P2
  focus?: number
  sharp?: number
  blur?: number
  flow?: number
}

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z)

function key(s: number, k: Shot): TrackKey {
  const focus = k.focus ?? k.p.distanceTo(k.l)
  const wide = k.wide ?? [0, 0]
  const tall = k.tall ?? [0, 0]
  return {
    s,
    flow: k.flow ?? 1,
    v: [k.p.x, k.p.y, k.p.z, k.l.x, k.l.y, k.l.z, k.fov, k.roll ?? 0, wide[0], wide[1], tall[0], tall[1], focus, k.sharp ?? focus * 0.5, k.blur ?? 1],
  }
}

const onLine = (d: number) => CORE.clone().addScaledVector(APPROACH, d)
const right = v3(0, 1, 0).cross(APPROACH).normalize()
const heart = (x: number, y: number, z: number) => v3(x, y, z).applyAxisAngle(v3(0, 1, 0), HEART_TURN)

interface Visit {
  s: number
  distance: number
  /** Swing and lift on arrival and on leaving. */
  arrive: P2
  leave: P2
  fov: number
  /** Raises the view, for planets that carry something tall. */
  rise?: number
}

/** How each planet is approached. Rime is seen against the lamp, because ice glass wants light behind it. */
const VISITS: Record<PlanetId, Visit> = {
  cinder: { s: 7.7, distance: 13, arrive: [32, 12], leave: [54, 8], fov: 38, rise: 1 },
  rime: { s: 9.3, distance: 13.4, arrive: [34, 9], leave: [58, 13], fov: 38 },
  fathom: { s: 10.9, distance: 16.6, arrive: [-18, 15], leave: [-42, 9], fov: 38 },
  carillon: { s: 12.5, distance: 21, arrive: [-14, 17], leave: [-40, 11], fov: 37 },
  remnant: { s: 14.1, distance: 17.6, arrive: [-36, 9], leave: [-12, 13], fov: 38 },
}
const STAY = 0.5

/** Middle of the visitor's stay at a planet, in degrees of swing. A planet turns its best side this way. */
export const facing = (id: PlanetId) => (VISITS[id].arrive[0] + VISITS[id].leave[0]) / 2

function visit(id: PlanetId): TrackKey[] {
  const v = VISITS[id]
  const pl = place(id)
  const c = centre(pl).add(v3(0, v.rise ?? 0, 0))
  const common = { l: c, fov: v.fov, wide: [0.32, 0.02] as P2, tall: [0, 0.3] as P2, sharp: pl.radius * 2.4, blur: 2.6 }
  return [
    key(v.s, { ...common, p: beside(pl, v.distance, ...v.arrive), flow: 0.7 }),
    key(v.s + STAY, { ...common, p: beside(pl, v.distance * 0.97, ...v.leave), flow: 0.7 }),
  ]
}

export const LOAD_START = -3
export const LOAD_END = -2.4
export const HEART_S = 17.1
export const END_S = 20.6

export const path = new Track([
  key(LOAD_START, { p: onLine(12.2).addScaledVector(right, -9.6).add(v3(0, -2.6, 0)), l: CORE, fov: 36, sharp: 5, blur: 1.6 }),
  key(LOAD_END, { p: onLine(11.6), l: CORE.clone().add(v3(0, -0.25, 0)), fov: 38, sharp: 5, blur: 1.6, flow: 0.3 }),
  // Slowly down the bore, exactly on its axis, then one swing around the machine to the front.
  key(-1.75, { p: onLine(1.9), l: onLine(-40), fov: 44, focus: 50, sharp: 60, blur: 1.4 }),
  key(-1.35, { p: onLine(-3.2), l: v3(0, 0, 0), fov: 48, sharp: 130, blur: 0.8, flow: 0.12 }),
  key(-0.6, { p: outward(-30).multiplyScalar(150).setY(2), l: v3(0, 1, 0), fov: 48, sharp: 130, blur: 0.6 }),
  key(0, { p: FRONT, l: FRONT_LOOK, fov: 45, wide: [-0.12, -0.07], tall: [0, 0.16], sharp: 130, blur: 0.6, flow: 0.2 }),

  // Arrival: one sweep over the right shoulder, down to the open side of the base.
  key(1.35, { p: v3(82, 37, 90), l: v3(6, -1, 0), fov: 44, wide: [0.2, 0], tall: [0, 0.14], sharp: 90, blur: 1, flow: 0.75 }),
  key(2.35, { p: v3(86, -8, 27), l: v3(0, -27, 0), fov: 44, sharp: 50, blur: 1.2 }),

  // Gear Cathedral.
  key(3.0, { p: v3(58, -31, 23), l: v3(6, -33, 1), fov: 47, sharp: 40, blur: 1.2 }),
  key(3.75, { p: v3(44, -41.6, -0.6), l: v3(0, -37.2, 0), fov: 50, wide: [0.16, 0], tall: [0, 0.18], focus: 36, sharp: 36, blur: 1.4, flow: 0.35 }),
  key(4.45, { p: v3(18, -38.2, 0.2), l: v3(-20, -36.4, 0), fov: 54, focus: 24, sharp: 24, blur: 1.6 }),
  key(5.1, { p: v3(3, -41, 0.5), l: v3(-20, -38.6, 0), fov: 54, wide: [0.2, 0], tall: [0, 0.2], focus: 24, sharp: 20, blur: 1.8, flow: 0.4 }),
  key(5.8, { p: v3(-19.4, -39, 0), l: v3(-44, -34.5, -2), fov: 52, sharp: 24, blur: 1.6 }),

  // Around the mirror to the outside, for one look at the whole way of the light: lamp, mirror, window. Then in, over the mirror.
  key(6.2, { p: v3(-37, -33, 11), l: v3(-57, -29.5, -8), fov: 50, wide: [0.24, 0], tall: [0.8, 0.3], focus: 26, sharp: 30, blur: 1.2, flow: 0.8 }),
  key(6.5, { p: v3(-63, -27, 33), l: v3(-60, -27.5, 0), fov: 50, focus: 36, sharp: 60, blur: 1 }),
  key(6.85, { p: v3(-95, -12, 27), l: v3(-37, -21, -2), fov: 48, tall: [0, 0.22], focus: 70, sharp: 110, blur: 0.7, flow: 0.5 }),
  key(7.3, { p: v3(-52, -6, 15.5), l: v3(-18, -2.5, -5), fov: 43, sharp: 34, blur: 1.3 }),

  ...visit('cinder'),
  ...visit('rime'),
  ...visit('fathom'),
  ...visit('carillon'),
  ...visit('remnant'),

  // Back to the centre, turning toward the lamp all the way, and inside it.
  key(15.15, { p: outward(57).multiplyScalar(37).add(v3(0, 8, 0)), l: v3(10, 1, 13), fov: 40, focus: 30, sharp: 30, blur: 1.4 }),
  key(15.7, { p: outward(38).multiplyScalar(24).add(v3(0, 4.5, 0)), l: v3(0, 0.4, 0), fov: 40, sharp: 14, blur: 1.6 }),
  key(16.45, { p: heart(0, 1.4, 11), l: v3(0, 0.2, 0), fov: 46, focus: 8, sharp: 8, blur: 1.6 }),
  key(HEART_S, { p: heart(0, 0.75, 4.75), l: heart(0, -0.25, 0), fov: 56, wide: [0.18, 0], tall: [0, 0.06], focus: 3.8, sharp: 3.4, blur: 1.8, flow: 0.2 }),

  // Unlocked by the lever: out through the opened lamp, back to the front, and up.
  key(18.0, { p: heart(0, 9.5, 17), l: v3(0, 3, 0), fov: 54, sharp: 24, blur: 1 }),
  key(19.2, { p: v3(15, 34, 92), l: v3(0, 10, 0), fov: 50, sharp: 700, blur: 0.5 }),
  key(END_S, { p: v3(0, 42, 186), l: v3(0, 31, 0), fov: 50, wide: [0.22, 0], tall: [0, 0.28], sharp: 900, blur: 0.3, flow: 0 }),
])

export interface Stop {
  id: StopId
  s: number
  /** Shown on the astrolabe and read out by screen readers. */
  name: string
}

export const STOPS: readonly Stop[] = [
  { id: 'arrival', s: 0, name: 'Arrival' },
  { id: 'cathedral', s: 3.75, name: 'Gear Cathedral' },
  { id: 'cinder', s: VISITS.cinder.s + STAY / 2, name: 'Cinder' },
  { id: 'rime', s: VISITS.rime.s + STAY / 2, name: 'Rime' },
  { id: 'fathom', s: VISITS.fathom.s + STAY / 2, name: 'Fathom' },
  { id: 'carillon', s: VISITS.carillon.s + STAY / 2, name: 'Carillon' },
  { id: 'remnant', s: VISITS.remnant.s + STAY / 2, name: 'Remnant' },
  { id: 'heart', s: HEART_S, name: 'The Heart' },
]

export const stop = (id: StopId) => STOPS.find((x) => x.id === id)!

/** Places to stand still when motion is reduced. */
export const RESTS: readonly number[] = [0, 1.35, 3.75, 5.1, 6.85, ...STOPS.slice(2, 7).map((x) => x.s), HEART_S, END_S]

/** The chapter that owns a scroll position. */
export function stopAt(s: number): StopId {
  let best = STOPS[0]
  for (const x of STOPS) {
    const lead = x.id === 'cathedral' ? 1.2 : x.id === 'cinder' ? 1.2 : x.id === 'heart' ? 1.3 : 0.85
    if (s >= x.s - lead) best = x
  }
  return best.id
}

/** Range of scroll in which a planet can be opened. */
export const stay = (id: PlanetId): P2 => [VISITS[id].s - 0.35, VISITS[id].s + STAY + 0.35]
