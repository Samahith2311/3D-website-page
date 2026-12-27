import { Color, DirectionalLight, PointLight, SpotLight, Vector3, WebGLRenderTarget, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { damp, smooth } from '../core/path'
import { director } from '../core/director'
import { mood } from '../core/moods'
import { HEX } from '../finish/palette'

/**
 * Four lights, always present, so material programs never change.
 * All of them also light the interface layer.
 */
export const lights = {
  lamp: new PointLight(HEX.lamp, 0, 0, 1.25),
  key: new SpotLight('#ffffff', 0, 0, 0.5, 0.45, 0),
  rim: new DirectionalLight('#8fb9b4', 0),
  loupe: new PointLight('#ffd9ae', 0, 0, 1.5),
}

export const allLights = [lights.lamp, lights.key, lights.key.target, lights.rim, lights.rim.target, lights.loupe]

{
  const { key } = lights
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 2.4
  key.shadow.bias = -0.0002
}

/** Coloured glass lives on this layer as well. It is drawn from the key light to tint the beam that passes it. */
export const GLASS_LAYER = 2
/** 1 while the glass is drawn as a filter for the key light, 0 while it is drawn for the eye. */
export const filtering = { value: 0 }

const glass = new WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: false })
lights.key.map = glass.texture

const clear = new Color()
const white = new Color(1, 1, 1)
let tinted: boolean | null = null

/** Draws what the key light sees through the coloured glass. Everything else stays white. */
export function filterKey(gl: WebGLRenderer, scene: Scene, active: boolean) {
  if (!active && tinted === false) return
  const { key } = lights
  const cam = key.shadow.camera
  const alpha = gl.getClearAlpha()
  const target = gl.getRenderTarget()
  const shadows = gl.shadowMap.needsUpdate
  gl.getClearColor(clear)
  gl.setRenderTarget(glass)
  gl.setClearColor(white, 1)
  gl.clear()
  if (active) {
    key.updateMatrixWorld()
    key.target.updateMatrixWorld()
    key.shadow.updateMatrices(key)
    cam.layers.set(GLASS_LAYER)
    filtering.value = 1
    gl.shadowMap.needsUpdate = false
    const auto = gl.autoClear
    gl.autoClear = false
    gl.render(scene, cam)
    gl.autoClear = auto
    gl.shadowMap.needsUpdate = shadows
    filtering.value = 0
    cam.layers.set(0)
  }
  gl.setRenderTarget(target)
  gl.setClearColor(clear, alpha)
  tinted = active
}

const own = { intensity: 0, at: new Vector3() }

/**
 * While the interface is drawn, the loupe hangs above the lens, so instruments catch the same light in every chapter.
 * The other lights stay as they are.
 */
export function lightInstruments(camera: PerspectiveCamera, on: boolean) {
  const { loupe } = lights
  if (on) {
    own.intensity = loupe.intensity
    own.at.copy(loupe.position)
    loupe.position.set(-2, 9, 3).applyMatrix4(camera.matrixWorld)
    loupe.intensity = 80
  } else {
    loupe.intensity = own.intensity
    loupe.position.copy(own.at)
  }
  loupe.updateMatrixWorld()
}

const offset = new Vector3()
/** How much of the lamp is left while a planet is open. */
export let hush = 1

export function updateLights(dt: number, camera: PerspectiveCamera) {
  const { lamp, key, rim, loupe } = lights
  // An oil lamp breathes a little. Two slow waves, never a flicker.
  const t = performance.now() / 1000
  const breath = 1 + 0.018 * Math.sin(t * 1.7) + 0.012 * Math.sin(t * 2.9 + 1)
  // An open planet has the room to itself.
  hush = 1 - 0.72 * smooth(0, 1, director.open.t)
  lamp.intensity = 105 * mood.lamp * director.ignite * breath * hush * (1 + 1.4 * director.flare)

  key.intensity = mood.key * director.lit
  key.color.setRGB(mood.r, mood.g, mood.b)
  key.position.set(mood.kx, mood.ky, mood.kz)
  key.target.position.set(mood.tx, mood.ty, mood.tz)
  key.angle = mood.cone
  const d = key.position.distanceTo(key.target.position)
  const cam = key.shadow.camera
  cam.near = Math.max(0.5, d - Math.max(12, d * 0.62))
  cam.far = d + Math.max(12, d * 0.62)
  // three.js rebuilds this only when the cone angle changes, and the depth range changes too.
  cam.updateProjectionMatrix()
  key.shadow.normalBias = (2.4 * d * Math.tan(mood.cone)) / key.shadow.mapSize.x

  rim.intensity = mood.rim * director.lit
  rim.position.set(mood.rx, mood.ry, mood.rz).multiplyScalar(100)

  offset.set(1.6, 2.2, 0.6).applyQuaternion(camera.quaternion).add(camera.position)
  loupe.position.set(damp(loupe.position.x, offset.x, 14, dt), damp(loupe.position.y, offset.y, 14, dt), damp(loupe.position.z, offset.z, 14, dt))
  // The visitor holds the light closer to look inside an open planet.
  loupe.intensity = 9 * director.lit * (mood.loupe + 1.3 * smooth(0, 1, director.open.t))
}
