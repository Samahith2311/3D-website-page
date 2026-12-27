import { Vector3 } from 'three'
import { clamp, mix } from './path'
import { END_S, path } from './stations'

/**
 * How much scrolling each part of the path takes.
 *
 * Places on the path keep their number. Only the wheel gets more to do where the camera turns or travels a lot,
 * so the picture never swings faster than the eye can follow. Everywhere else, one screen of scroll is one step of `s`.
 */

/** What one screen of scroll may ask for before smoothing: degrees of turning, and distance travelled. Peaks end up about a quarter higher. */
const TURN = 85
const WAY = 110

const STEP = 0.02
const COUNT = Math.round(END_S / STEP)

/** Scroll that has gone by at every step of the path. */
const gone: number[] = (() => {
  const pose: number[] = []
  const eye = new Vector3()
  const view = new Vector3()
  const lastEye = new Vector3()
  const lastView = new Vector3()
  const need = Array.from({ length: COUNT + 1 }, (_, i) => {
    path.at(i * STEP, pose)
    eye.set(pose[0], pose[1], pose[2])
    view.set(pose[3], pose[4], pose[5]).sub(eye).normalize()
    const turned = i ? (view.angleTo(lastView) * 180) / Math.PI / STEP : 0
    const moved = i ? eye.distanceTo(lastEye) / STEP : 0
    lastEye.copy(eye)
    lastView.copy(view)
    return Math.max(1, turned / TURN, moved / WAY)
  })
  // A wide soft window, so the wheel never suddenly feels heavier.
  const reach = 12
  const sum = [0]
  for (let i = 1; i <= COUNT; i++) {
    let all = 0
    let weight = 0
    for (let k = -reach; k <= reach; k++) {
      const w = 1 + reach - Math.abs(k)
      all += w * need[clamp(i + k, 1, COUNT)]
      weight += w
    }
    sum.push(sum[i - 1] + (all / weight) * STEP)
  }
  return sum
})()

/** Scroll, in screens, that leads to a place on the path. */
export function scrollFor(s: number): number {
  const x = clamp(s / STEP, 0, COUNT)
  const i = Math.min(COUNT - 1, Math.floor(x))
  return mix(gone[i], gone[i + 1], x - i)
}

/** The place on the path that a scroll position, in screens, leads to. */
export function placeAt(scroll: number): number {
  let lo = 0
  let hi = COUNT
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (gone[m] <= scroll) lo = m
    else hi = m
  }
  return clamp(lo + (scroll - gone[lo]) / (gone[hi] - gone[lo]), 0, COUNT) * STEP
}
