import { Group, InstancedMesh, Matrix4, Mesh, MeshDepthMaterial, MeshPhysicalMaterial, type BufferGeometry, type Material, type Object3D } from 'three'
import { twin } from '../finish/materials'
import { matrix, type Pose } from '../forge/solid'

/** Small helpers for putting cast parts in place. */

export interface FitOptions extends Pose {
  /** Both default to true. Turn casting off for parts too small or too far to matter. */
  cast?: boolean
  receive?: boolean
}

export function fit(parent: Object3D, g: BufferGeometry, m: Material, o: FitOptions = {}): Mesh {
  const mesh = new Mesh(g, m)
  if (o.p) mesh.position.set(...o.p)
  if (o.r) mesh.rotation.set(...o.r)
  if (typeof o.s === 'number') mesh.scale.setScalar(o.s)
  else if (o.s) mesh.scale.set(...o.s)
  mesh.castShadow = o.cast ?? true
  mesh.receiveShadow = o.receive ?? true
  parent.add(mesh)
  return mesh
}

/** Repeats one casting in a single draw call. */
export function fitMany(parent: Object3D, g: BufferGeometry, m: Material, poses: readonly (Pose | Matrix4)[], o: FitOptions = {}): InstancedMesh {
  const mesh = new InstancedMesh(g, m, poses.length)
  const tmp = new Matrix4()
  poses.forEach((p, i) => mesh.setMatrixAt(i, p instanceof Matrix4 ? p : matrix(p, tmp)))
  if (o.p) mesh.position.set(...o.p)
  if (o.r) mesh.rotation.set(...o.r)
  mesh.castShadow = o.cast ?? true
  mesh.receiveShadow = o.receive ?? true
  mesh.computeBoundingSphere()
  parent.add(mesh)
  return mesh
}

const twins = new Map<Material, Material>()
const shade = new MeshDepthMaterial()

/** Gives repeated parts materials of their own. See `twin`. */
export function separate(root: Object3D) {
  root.traverse((o) => {
    if (!(o instanceof InstancedMesh) || Array.isArray(o.material)) return
    const m = o.material as Material
    if (!(m instanceof MeshPhysicalMaterial)) return
    let t = twins.get(m)
    if (!t) twins.set(m, (t = twin(m)))
    o.material = t
    o.customDepthMaterial = shade
  })
}

/** A group whose local +Z points up, for parts cast around Z that lie flat in the machine. */
export function upright(parent: Object3D, y = 0): Group {
  const g = new Group()
  g.rotation.x = -Math.PI / 2
  g.position.y = y
  parent.add(g)
  return g
}

/** Repeats a pose around the Y axis. Angles are in degrees from +X toward +Z. */
export function around(count: number, r: number, y: number, first = 0, turn = 0): Pose[] {
  return Array.from({ length: count }, (_, i) => {
    const a = ((first + (360 * i) / count) * Math.PI) / 180
    return { p: [Math.cos(a) * r, y, Math.sin(a) * r], r: [0, -a + turn, 0] } as const
  })
}

export function kill(root: Object3D) {
  root.traverse((o) => {
    if (o instanceof Mesh) o.geometry.dispose()
  })
}
