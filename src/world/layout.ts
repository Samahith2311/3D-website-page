import { Vector3 } from 'three'
import type { PlanetId } from '../core/store'

/** Where things are. One coordinate system for the whole machine: Y up, the lamp at the origin. */

export const GLOBE_R = 6.2
export const RING_R = 50
export const BASE = { r: 34, top: -14, floor: -54 } as const

/** The Heart is turned toward the direction the camera arrives from. */
export const HEART_TURN = Math.PI / 6

/** The mirror hung outside the base, which throws lamplight in through the rose window. */
export const MIRROR = new Vector3(-62, -30, 0)
/** Centre of the rose window. */
export const ROSE = new Vector3(-20, -39, 0)

export interface Place {
  id: PlanetId
  /** Degrees from +Z toward +X. */
  azimuth: number
  orbit: number
  radius: number
  /** Height of its arm on the column. */
  arm: number
}

export const PLACES: readonly Place[] = [
  { id: 'cinder', azimuth: 255, orbit: 14.5, radius: 2.2, arm: -7.6 },
  { id: 'rime', azimuth: 205, orbit: 21, radius: 2.4, arm: -8.7 },
  { id: 'fathom', azimuth: 150, orbit: 28.5, radius: 3, arm: -9.8 },
  { id: 'carillon', azimuth: 100, orbit: 36, radius: 3, arm: -10.9 },
  { id: 'remnant', azimuth: 50, orbit: 43.5, radius: 3.2, arm: -12 },
]

export const place = (id: PlanetId) => PLACES.find((p) => p.id === id)!

const RAD = Math.PI / 180

/** Unit vectors at an azimuth: outward from the lamp, and along the orbit. */
export const outward = (deg: number) => new Vector3(Math.sin(deg * RAD), 0, Math.cos(deg * RAD))
export const along = (deg: number) => new Vector3(Math.cos(deg * RAD), 0, -Math.sin(deg * RAD))

export const centre = (p: Place) => outward(p.azimuth).multiplyScalar(p.orbit)

/**
 * A camera position near a planet.
 * `swing` is measured in degrees from the approach side: positive goes to the outer, shadowed side.
 */
export function beside(p: Place, distance: number, swing: number, lift: number): Vector3 {
  const flat = along(p.azimuth)
    .multiplyScalar(Math.cos(swing * RAD))
    .addScaledVector(outward(p.azimuth), Math.sin(swing * RAD))
  return centre(p)
    .addScaledVector(flat, distance * Math.cos(lift * RAD))
    .add(new Vector3(0, distance * Math.sin(lift * RAD), 0))
}

/** First view of the machine. */
export const FRONT = new Vector3(0, 26, 158)
export const FRONT_LOOK = new Vector3(0, -5, 0)

/**
 * The loading core hangs low and to the left of that view, with its bore pointing at the lamp.
 * The flight out of it swings around the machine to the front, the same way the scroll then carries on.
 */
export const CORE_TURN = -62 * RAD
export const CORE = outward(-62).multiplyScalar(180).setY(-12)
/** From the lamp through the bore to the waiting visitor. */
export const APPROACH = CORE.clone().normalize()
