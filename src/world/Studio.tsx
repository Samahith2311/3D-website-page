import { Environment, Lightformer } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { FogExp2, type PerspectiveCamera } from 'three'
import { director } from '../core/director'
import { mood } from '../core/moods'
import { HUD_LAYER } from '../post/effects'
import { allLights, GLASS_LAYER, updateLights } from './lights'

/** Moves the camera, then the lights. Runs before every other per-frame callback. */
export function Studio() {
  const scene = useThree((s) => s.scene)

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
    scene.environmentIntensity = mood.env * director.lit
    scene.environmentRotation.y = mood.turn
    // Before the lamp is lit, darkness hides everything beyond the loading core.
    ;(scene.fog as FogExp2).density = mood.fog + (1 - director.ignite) * 0.03
  }, -10)

  // Reflections come from a small photographic studio built here. Nothing is downloaded.
  return (
    <Environment resolution={256} frames={1} environmentIntensity={0.5}>
      <color attach="background" args={['#020303']} />
      {/* Large soft box, warm, high on the left */}
      <Lightformer form="rect" intensity={3.2} color="#ffd3a1" position={[-6, 6, 3]} scale={[7, 4, 1]} target={[0, 0, 0]} />
      {/* Tall strips give long clean lines on turned metal */}
      <Lightformer form="rect" intensity={9} color="#ffe2bd" position={[7, 1.5, 2.5]} scale={[0.5, 9, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={6} color="#ffc98d" position={[-3, 0.5, -8]} scale={[0.7, 8, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={2.6} color="#ffdcb4" position={[3.5, 0, 8]} scale={[1.2, 7, 1]} target={[0, 0, 0]} />
      {/* Cold bounce from the unlit side, low and wide */}
      <Lightformer form="rect" intensity={0.75} color="#5f9c93" position={[2, -7, -3]} scale={[14, 6, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={0.9} color="#7fb3ad" position={[8, 3, -6]} scale={[3, 5, 1]} target={[0, 0, 0]} />
      {/* A round lamp for a small hard sparkle */}
      <Lightformer form="circle" intensity={22} color="#ffbf78" position={[1.5, 8, -2]} scale={1.1} target={[0, 0, 0]} />
      <Lightformer form="circle" intensity={14} color="#ffd9a8" position={[-8, 2, -4]} scale={0.7} target={[0, 0, 0]} />
    </Environment>
  )
}
