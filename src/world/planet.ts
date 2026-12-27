import { BufferAttribute, Group, MathUtils, Object3D, Vector3, type BufferGeometry } from 'three'
import { smooth } from '../core/path'
import { director } from '../core/director'
import { facing } from '../core/stations'
import { get, type PlanetId } from '../core/store'
import { along, centre, outward, place } from './layout'
import { orbits } from './orbits'

/** Where the label lines begin, one point per part, in the order of the copy. Filled by each planet. */
export const anchors: Record<PlanetId, Object3D[]> = { cinder: [], rime: [], fathom: [], carillon: [], remnant: [] }

export interface Stand {
  /** Turns with the arm around the column. */
  root: Group
  /** Origin at the middle of the planet. +Z looks at the visitor and +X is the visitor's right. */
  body: Group
  /** Full detail, and the few simple shapes that stand in for it on slow machines while it is small. */
  near: Group
  far: Group
  /** Moves the planet with its arm. Returns how far it is open, eased, 0 to 1. */
  pose(): number
}

/** A planet this small, in page pixels from its middle to its edge, may be shown as a stand-in. */
const SMALL = 22

/** Plain shapes carry no wear marks, but the materials ask for them. */
export function unworn(g: BufferGeometry): BufferGeometry {
  return g.setAttribute('aWear', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2))
}

const at = new Vector3()

export function stand(id: PlanetId): Stand {
  const p = place(id)
  const root = new Group()
  const body = new Group()
  const near = new Group()
  const far = new Group()
  const swing = facing(id) * MathUtils.DEG2RAD
  const dir = along(p.azimuth).multiplyScalar(Math.cos(swing)).addScaledVector(outward(p.azimuth), Math.sin(swing))
  body.position.copy(centre(p))
  const rest = Math.atan2(dir.x, dir.z)
  body.rotation.y = rest
  body.add(near, far)
  root.add(body)
  return {
    root,
    body,
    near,
    far,
    pose() {
      root.rotation.y = orbits[id]
      body.rotation.y = rest + director.turned[id]
      const v = director.pose
      at.copy(body.position).applyAxisAngle(Object3D.DEFAULT_UP, root.rotation.y)
      const away = Math.hypot(at.x - v[0], at.y - v[1], at.z - v[2])
      const across = ((p.radius / away) * director.height) / (2 * Math.tan((director.fov * MathUtils.DEG2RAD) / 2))
      const close = get().tier > 1 || across > (near.visible ? SMALL * 0.9 : SMALL)
      near.visible = close
      far.visible = !close
      const { t, id: open } = director.open
      return open === id ? smooth(0, 1, t) : 0
    },
  }
}

/** An empty that a label line starts from. */
export function anchor(id: PlanetId, parent: Object3D, x: number, y: number, z: number): Object3D {
  const o = new Object3D()
  o.position.set(x, y, z)
  parent.add(o)
  anchors[id].push(o)
  return o
}
