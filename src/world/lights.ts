import { DirectionalLight, PointLight, SpotLight, Vector3, type PerspectiveCamera } from 'three'
import { damp } from '../core/path'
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

const offset = new Vector3()

export function updateLights(dt: number, camera: PerspectiveCamera) {
  const { lamp, key, rim, loupe } = lights
  // An oil lamp breathes a little. Two slow waves, never a flicker.
  const t = performance.now() / 1000
  const breath = 1 + 0.018 * Math.sin(t * 1.7) + 0.012 * Math.sin(t * 2.9 + 1)
  lamp.intensity = 105 * mood.lamp * director.ignite * breath

  key.intensity = mood.key
  key.color.setRGB(mood.r, mood.g, mood.b)
  key.position.set(mood.kx, mood.ky, mood.kz)
  key.target.position.set(mood.tx, mood.ty, mood.tz)
  key.angle = mood.cone
  const d = key.position.distanceTo(key.target.position)
  const cam = key.shadow.camera
  cam.near = Math.max(0.5, d - Math.max(12, d * 0.62))
  cam.far = d + Math.max(12, d * 0.62)
  key.shadow.normalBias = (2.4 * d * Math.tan(mood.cone)) / key.shadow.mapSize.x

  rim.intensity = mood.rim
  rim.position.set(mood.rx, mood.ry, mood.rz).multiplyScalar(100)

  offset.set(1.6, 2.2, 0.6).applyQuaternion(camera.quaternion).add(camera.position)
  loupe.position.set(damp(loupe.position.x, offset.x, 14, dt), damp(loupe.position.y, offset.y, 14, dt), damp(loupe.position.z, offset.z, 14, dt))
  loupe.intensity = 9 * mood.loupe
}
