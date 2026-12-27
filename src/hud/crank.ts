import { Group, Mesh, type BufferGeometry } from 'three'
import { director } from '../core/director'
import { damp, smooth } from '../core/path'
import { get } from '../core/store'
import { enamel, metal } from '../finish/materials'
import { pinion } from '../forge/gears'
import { bridge, circle } from '../forge/outline'
import { plate, put, turn, weld } from '../forge/solid'
import { onHud } from './lens'
import { polish } from './studio'

/** A small hand crank that shows what scrolling does. It turns with the page, about 2.4 units across. */

const parts: Record<string, BufferGeometry> = {}

export function cutCrank() {
  parts.arm = weld([
    pinion({ teeth: 18, module: 0.075, width: 0.22, bevel: 0.03, bore: 0.12 }),
    plate(bridge([[0, 0, 0.26], [0, 0.86, 0.17]]), [circle(0.09, 16, 0, 0.42)], { depth: 0.13, bevel: 0.03, z: 0.2 }),
    turn([[0, 0.2], [0.15, 0.2], [0.15, 0.34], [0.1, 0.4], [0, 0.41]], { segments: 24, chamfer: 0.02 }),
  ])
  // A turned grip on the end of the arm.
  parts.grip = put(turn([[0, 0], [0.1, 0], [0.08, 0.1], [0.15, 0.24], [0.17, 0.42], [0.13, 0.6], [0, 0.66]], { segments: 24, chamfer: 0.02 }), { p: [0, 0.86, 0.26] })
}

export function crankHandle() {
  const root = new Group()
  const tilt = new Group()
  tilt.rotation.set(-0.5, 0.42, 0)
  const spin = new Group()
  root.add(tilt)
  tilt.add(spin)
  spin.add(new Mesh(parts.arm, polish(metal({ scale: 0.5, patina: 0.15, tarnish: 0.45, roughness: 0.3 }))), new Mesh(parts.grip, polish(enamel({ crackle: 0.4, scale: 0.6 }))))
  onHud(root)
  let turned = 0
  let idle = 0
  let last = director.s
  return {
    root,
    update(dt: number, shown: number) {
      root.visible = shown > 0.004
      if (!root.visible) return
      const moved = Math.abs(director.s - last)
      last = director.s
      turned -= (moved > 0 ? director.speed : 0) * dt * 7
      // While nobody scrolls, it makes a slow half turn now and then.
      idle = get().reduced ? 0 : damp(idle, moved > 1e-4 ? 0 : 1, 2, dt)
      const beat = (performance.now() / 1000) % 3.2
      const invite = (smooth(0.4, 1.5, beat) - smooth(1.9, 2.9, beat)) * 1.5 * idle
      spin.rotation.z = turned - invite
      tilt.scale.setScalar(shown * (2 - shown))
    },
  }
}
