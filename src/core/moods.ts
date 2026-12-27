import { Color, Vector3 } from 'three'
import { along, APPROACH, centre, CORE, CORE_TURN, HEART_TURN, MIRROR, outward, place } from '../world/layout'
import { END_S, HEART_S, LOAD_START } from './stations'

/**
 * Lighting states along the path. The number of lights never changes, only their values,
 * so moving between chapters never recompiles a shader.
 */
export interface Mood {
  /** Lamp brightness at the centre of the machine. */
  lamp: number
  /** The one shadow-casting light: strength, position, target, cone half-angle, colour. */
  key: number
  kx: number
  ky: number
  kz: number
  tx: number
  ty: number
  tz: number
  cone: number
  r: number
  g: number
  b: number
  /** Cold bounce from the dark side. */
  rim: number
  rx: number
  ry: number
  rz: number
  /** The small light the visitor carries. */
  loupe: number
  /** Studio reflections: strength and turn in radians. */
  env: number
  turn: number
  /** Darkness that swallows distance, glowing air around the lamp, visible shafts from the key light. */
  fog: number
  haze: number
  shaft: number
  /** Radius the shafts start with: 0 from a point, 8.8 from the whole face of the mirror. */
  mouth: number
  gain: number
}

const WARM = new Color('#ffc487')
const LAMP = new Color('#ffb060')
const PALE = new Color('#ffe6c8')

const at = (p: Vector3, t: Vector3, c: Color) => ({ kx: p.x, ky: p.y, kz: p.z, tx: t.x, ty: t.y, tz: t.z, r: c.r, g: c.g, b: c.b })
const from = (v: Vector3) => ({ rx: v.x, ry: v.y, rz: v.z })
const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z)

const left = new Vector3().crossVectors(APPROACH, v3(0, 1, 0)).normalize()
const coreKey = CORE.clone().addScaledVector(APPROACH, 9).addScaledVector(left, 7).add(v3(0, 9, 0))
const coreRim = v3(0, 0.5, 0).addScaledVector(left, 0.6).sub(APPROACH)

interface State {
  /** Held between these scroll positions. */
  hold: readonly [number, number]
  v: Mood
}

/** The key light for a planet: from the lamp side, lifted, or from behind for glass. */
function onPlanet(id: 'cinder' | 'rime' | 'fathom' | 'carillon' | 'remnant', k: { swing: number; lift: number; far: number; c: Color }): Pick<Mood, 'kx' | 'ky' | 'kz' | 'tx' | 'ty' | 'tz' | 'r' | 'g' | 'b'> {
  const p = place(id)
  const c = centre(p)
  const dir = along(p.azimuth).multiplyScalar(Math.cos(k.swing)).addScaledVector(outward(p.azimuth), Math.sin(k.swing))
  return at(c.clone().addScaledVector(dir, k.far).add(v3(0, k.lift, 0)), c, k.c)
}

const base: Mood = {
  lamp: 1,
  key: 0,
  ...at(v3(-90, 90, 120), v3(0, 0, 0), WARM),
  cone: 0.5,
  rim: 0.5,
  ...from(v3(1, 0.4, -1)),
  loupe: 0.5,
  env: 0.5,
  turn: 0,
  fog: 0.0018,
  haze: 1,
  shaft: 0,
  mouth: 0,
  gain: 1,
}

const cathedral: Mood = { ...base, lamp: 0.8, key: 6, ...at(MIRROR, v3(12, -46, 0), LAMP), cone: 0.42, rim: 0.5, ...from(v3(0.8, 0.7, 0.5)), env: 0.66, turn: 1.9, loupe: 3.2, fog: 0.006, haze: 0.2, shaft: 0.24 }

const STATES: readonly State[] = [
  {
    hold: [LOAD_START, -1.72],
    v: { ...base, key: 5.2, ...at(coreKey, CORE, PALE), cone: 0.42, rim: 1.6, ...from(coreRim), loupe: 0.8, env: 1.7, turn: 0.4 + CORE_TURN, fog: 0.0024, haze: 0.8, gain: 1 },
  },
  {
    hold: [-1.1, 1.5],
    v: { ...base, lamp: 1.35, key: 4.8, ...at(v3(-105, 100, 130), v3(0, -8, 0), WARM), cone: 0.42, rim: 2, ...from(v3(0.9, 0.35, -1)), env: 1.25, turn: 0.2, loupe: 0, haze: 1.25 },
  },
  {
    hold: [2.15, 2.35],
    v: { ...base, key: 1.3, ...at(v3(110, 60, 90), v3(0, -30, 0), WARM), cone: 0.42, rim: 0.7, ...from(v3(-1, 0.2, -0.6)), env: 0.8, turn: 1.2, loupe: 0.4, haze: 0.5, shaft: 0.015 },
  },
  {
    // Beams reach out between the wheels before the visitor is inside.
    hold: [2.62, 2.7],
    v: { ...cathedral, key: 5, rim: 0.9, env: 0.8, loupe: 2, fog: 0.004, haze: 0.3, shaft: 0.26 },
  },
  {
    hold: [3.0, 4.4],
    v: cathedral,
  },
  {
    // Standing in the beam itself: thinner air, so the rose window stays readable.
    hold: [5.0, 5.75],
    v: { ...cathedral, key: 4.5, env: 0.66, shaft: 0.1, loupe: 2.4 },
  },
  {
    // In front of the mirror the air clears, or nothing could be seen in it.
    hold: [6.05, 6.25],
    v: { ...cathedral, lamp: 1.2, key: 4.5, rim: 0.7, ...from(v3(-0.4, 0.4, 0.6)), env: 0.6, turn: 2.4, loupe: 0.8, fog: 0.0018, haze: 0.8, shaft: 0.015 },
  },
  {
    // From outside, with the whole face of the mirror throwing light at the window.
    hold: [6.55, 6.95],
    v: { ...cathedral, lamp: 1.3, key: 6, rim: 1.1, ...from(v3(-0.5, 0.5, 0.9)), env: 0.75, turn: 2.6, loupe: 0.6, fog: 0.0018, haze: 0.9, shaft: 0.3, mouth: 8.8 },
  },
  {
    hold: [7.5, 8.35],
    v: { ...base, key: 1.5, ...onPlanet('cinder', { swing: -0.3, lift: 12, far: 26, c: PALE }), cone: 0.2, rim: 0.8, ...from(v3(-0.7, 0.4, -0.9)), env: 0.45, turn: 3, loupe: 0.6, haze: 0.8 },
  },
  {
    hold: [9.1, 9.95],
    v: { ...base, key: 3, ...onPlanet('rime', { swing: -2.2, lift: 14, far: 30, c: PALE }), cone: 0.2, rim: 1.1, ...from(v3(0.8, 0.5, -0.5)), env: 0.8, turn: 3.7, loupe: 0.5, haze: 0.8 },
  },
  {
    hold: [10.7, 11.55],
    v: { ...base, key: 3, ...onPlanet('fathom', { swing: -1.1, lift: 16, far: 30, c: PALE }), cone: 0.22, rim: 0.9, ...from(v3(1, 0.3, 0.4)), env: 0.75, turn: 4.4, loupe: 0.5, haze: 0.6, shaft: 0.16 },
  },
  {
    hold: [12.1, 13.1],
    v: { ...base, key: 3.2, ...onPlanet('carillon', { swing: -0.9, lift: 20, far: 34, c: WARM }), cone: 0.26, rim: 0.8, ...from(v3(0.4, 0.3, 1)), env: 0.65, turn: 5.1, loupe: 0.5, haze: 0.5, shaft: 0.16 },
  },
  {
    // Lit early, so the way there is not a walk in the dark.
    hold: [13.5, 14.75],
    v: { ...base, key: 3.4, ...onPlanet('remnant', { swing: 0.9, lift: 16, far: 32, c: PALE }), cone: 0.22, rim: 0.9, ...from(v3(-0.5, 0.2, 1)), env: 0.5, turn: 5.7, loupe: 0.7, haze: 0.6, shaft: 0.08 },
  },
  {
    hold: [16.4, HEART_S + 0.1],
    v: { ...base, lamp: 0.045, key: 2.2, ...at(v3(3, 13, 9).applyAxisAngle(v3(0, 1, 0), HEART_TURN), v3(0, -1.6, 0), WARM), cone: 0.55, rim: 0.4, ...from(v3(0.2, 1, 0.3)), env: 0.55, turn: 6.3, loupe: 0.9, haze: 0.1, gain: 1 },
  },
  {
    // The lamp opens around the visitor. Thin air, so the leaves and the movement stay readable.
    hold: [17.75, 18.15],
    v: { ...base, lamp: 0.5, key: 1.6, ...at(v3(40, 70, 60), v3(0, 0, 0), WARM), cone: 0.3, rim: 0.8, ...from(v3(-0.6, 0.5, -0.8)), env: 0.62, turn: 6.4, loupe: 0.5, haze: 0.55 },
  },
  {
    hold: [19.1, END_S],
    v: { ...base, lamp: 2.1, key: 4.2, ...at(v3(-105, 100, 130), v3(0, -8, 0), WARM), cone: 0.42, rim: 1.9, ...from(v3(0.9, 0.35, -1)), env: 1.18, turn: 6.5, loupe: 0, haze: 2.4 },
  },
]

export const mood: Mood = { ...STATES[0].v }

const MOVES = ['kx', 'ky', 'kz', 'tx', 'ty', 'tz', 'cone', 'r', 'g', 'b'] as const

/** Writes the lighting states into the master timeline. The key light goes dark before it is moved. */
export function scoreMoods(tl: gsap.core.Timeline, time: (s: number) => number) {
  for (let i = 1; i < STATES.length; i++) {
    const a = STATES[i - 1]
    const b = STATES[i]
    const t0 = time(a.hold[1])
    const t1 = time(b.hold[0])
    const half = (t1 - t0) / 2
    if (MOVES.every((k) => a.v[k] === b.v[k])) {
      tl.to(mood, { ...b.v, duration: t1 - t0, ease: 'sine.inOut' }, t0)
      continue
    }
    const { key, ...rest } = b.v
    const move: Partial<Mood> = {}
    for (const k of MOVES) {
      move[k] = b.v[k]
      delete (rest as Partial<Mood>)[k]
    }
    tl.to(mood, { ...rest, duration: t1 - t0, ease: 'sine.inOut' }, t0)
    tl.to(mood, { key: 0, duration: half, ease: 'sine.in' }, t0)
    tl.set(mood, move, t0 + half)
    tl.to(mood, { key, duration: half, ease: 'sine.out' }, t0 + half + 1e-4)
  }
}
