import { InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three'
import { plate } from './solid'

/**
 * A mechanical iris. The opening is the space left by N straight-edged blades around it.
 * Each blade is tilted a little about its own radius, so every blade lies over one neighbour and under the other.
 */
export class Iris {
  readonly mesh: InstancedMesh
  private readonly count: number
  private readonly radius: number
  private readonly m = new Matrix4()
  private readonly q = new Quaternion()
  private readonly tilt = new Quaternion()
  private readonly p = new Vector3()
  private readonly one = new Vector3(1, 1, 1)
  private readonly z = new Vector3(0, 0, 1)
  private readonly x = new Vector3(1, 0, 0)

  constructor(count: number, radius: number, material: Material | Material[], thickness = radius * 0.02) {
    this.count = count
    this.radius = radius
    this.mesh = new InstancedMesh(Iris.blade(radius, thickness), material, count)
    this.mesh.frustumCulled = false
    this.set(0)
  }

  private static blade(R: number, t: number): BufferGeometry {
    // The straight working edge is on x = 0. The far side is rounded like a real blade.
    const pts: [number, number][] = [
      [0, -R * 0.62],
      [R * 0.3, -R * 0.98],
      [R * 0.95, -R * 0.92],
      [R * 1.42, -R * 0.42],
      [R * 1.5, R * 0.16],
      [R * 1.2, R * 0.72],
      [R * 0.6, R * 1.02],
      [0, R * 1.06],
    ]
    return plate(pts, [], { depth: t, bevel: t * 0.4 })
  }

  /** 0 is shut, 1 is fully open. */
  set(open: number) {
    const r = open * this.radius * 1.04 - this.radius * 0.012
    for (let i = 0; i < this.count; i++) {
      const a = (i / this.count) * Math.PI * 2 + open * 1.15
      this.q.setFromAxisAngle(this.z, a)
      this.tilt.setFromAxisAngle(this.x, 0.055)
      this.p.set(Math.cos(a) * r, Math.sin(a) * r, 0)
      this.m.compose(this.p, this.q.multiply(this.tilt), this.one)
      this.mesh.setMatrixAt(i, this.m)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
