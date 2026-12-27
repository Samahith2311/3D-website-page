import { damp } from '../core/path'
import { director } from '../core/director'
import { HEART_S } from '../core/stations'
import type { PlanetId } from '../core/store'

/**
 * How far each arm has turned from the place where the machine stopped, in radians.
 *
 * Arms only travel while the machine runs and the visitor is far away. When the visitor comes back,
 * each arm finishes its turn and waits where the camera path expects it.
 */
export const orbits: Record<PlanetId, number> = { cinder: 0, rime: 0, fathom: 0, carillon: 0, remnant: 0 }

/**
 * Teeth of the wheel on the column and of the pinion that drives it. Every pair adds up to 96,
 * so one arbor serves all five arms, and each arm turns at its own speed.
 */
export const TEETH: Record<PlanetId, readonly [wheel: number, pinion: number]> = {
  cinder: [60, 36],
  rime: [64, 32],
  fathom: [68, 28],
  carillon: [72, 24],
  remnant: [76, 20],
}
const ARBOR_SPEED = 0.5
const TAU = Math.PI * 2

export function turnOrbits(dt: number) {
  const free = director.s > HEART_S + 0.55 && director.runSpeed > 0.02
  for (const id of Object.keys(orbits) as PlanetId[]) {
    if (free) orbits[id] += ((ARBOR_SPEED * TEETH[id][1]) / TEETH[id][0]) * director.runSpeed * dt
    else {
      const home = Math.round(orbits[id] / TAU) * TAU
      orbits[id] = damp(orbits[id], home, 2.4, dt)
      if (Math.abs(orbits[id] - home) < 1e-4) orbits[id] = 0
    }
  }
}
