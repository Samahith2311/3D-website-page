import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect } from 'react'
import { FogExp2, type PerspectiveCamera } from 'three'
import { director } from '../core/director'
import { mood } from '../core/moods'
import { HUD_LAYER } from '../post/effects'
import { allLights, GLASS_LAYER, updateLights } from './lights'
import { bakeReflections } from './reflection-studio'

/** Moves the camera, then the lights. Runs before every other per-frame callback. */
export function Studio() {
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)

  // Before the first frame, so that no material is compiled without reflections and then again with them.
  useLayoutEffect(() => bakeReflections(gl, scene), [gl, scene])

  useEffect(() => {
    scene.fog = new FogExp2(0x000000, mood.fog)
    for (const l of allLights) {
      // Seen from every layer: a change in the number of lights makes three.js pick every shader again.
      l.layers.enable(HUD_LAYER)
      l.layers.enable(GLASS_LAYER)
      scene.add(l)
    }
    return () => {
      scene.fog = null
      for (const l of allLights) scene.remove(l)
    }
  }, [scene])

  useFrame(({ gl, camera, size }, dt) => {
    director.ratio = gl.getPixelRatio()
    director.update(dt, camera as PerspectiveCamera, size.width, size.height)
    updateLights(dt, camera as PerspectiveCamera)
    // Between Carillon and Remnant the key light goes out to be moved. The room's own light covers for it.
    const gap = Math.max(0, 1 - Math.abs(director.s - 13.3) / 0.45)
    scene.environmentIntensity = (mood.env + 0.55 * gap) * director.lit
    scene.environmentRotation.y = mood.turn
    // Before the lamp is lit, darkness hides everything beyond the loading core.
    ;(scene.fog as FogExp2).density = mood.fog + (1 - director.ignite) * 0.03
  }, -10)

  return null
}
