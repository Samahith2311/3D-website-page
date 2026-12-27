import { HalfFloatType, Matrix4, PerspectiveCamera, Vector2, Vector3, WebGLRenderTarget, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three'
import { director } from '../core/director'

/** Mirrors ask here for their picture. They are drawn before the scene and at the same level, so three.js counts lights once. */
export const mirrors: ((gl: WebGLRenderer, scene: Scene, camera: Camera) => void)[] = []

const at = new Vector3()
const n = new Vector3()
const from = new Vector3()
const look = new Vector3()
const size = new Vector2()
const turn = new Matrix4()

/** Draws what a flat mirror shows, by looking at the scene from behind it. The mirror's face is its local +Z side. */
export class Reflection {
  readonly target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 })
  /** Takes a world position on the mirror to its place in the picture. */
  readonly matrix = new Matrix4()
  private readonly eye = new PerspectiveCamera()

  /** `hide` is what stands behind the mirror and must not get in the way. */
  draw(gl: WebGLRenderer, scene: Scene, camera: Camera, mirror: Object3D, hide: readonly Object3D[]) {
    const { eye, target } = this
    at.setFromMatrixPosition(mirror.matrixWorld)
    n.set(0, 0, 1).transformDirection(mirror.matrixWorld)
    from.setFromMatrixPosition(camera.matrixWorld)
    if (look.subVectors(at, from).dot(n) > 0) return

    eye.position.copy(look).reflect(n).negate().add(at)
    turn.extractRotation(camera.matrixWorld)
    look.set(0, 0, -1).applyMatrix4(turn).add(from)
    look.subVectors(at, look).reflect(n).negate().add(at)
    eye.up.set(0, 1, 0).applyMatrix4(turn).reflect(n)
    eye.lookAt(look)
    eye.projectionMatrix.copy(camera.projectionMatrix)
    // Left and right change places in a mirror, so the sideways lens shift does too.
    eye.projectionMatrix.elements[8] *= -1
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    eye.updateMatrixWorld()
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)

    gl.getDrawingBufferSize(size).multiplyScalar(director.ratio > 1.5 ? 0.4 : 0.6).ceil()
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y)

    const before = gl.getRenderTarget()
    const was = hide.map((o) => o.visible)
    for (const o of hide) o.visible = false
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, eye)
    gl.setRenderTarget(before)
    hide.forEach((o, i) => (o.visible = was[i]))
  }
}
