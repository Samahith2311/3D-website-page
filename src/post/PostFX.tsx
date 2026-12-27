import { useFrame, useThree } from '@react-three/fiber'
import { N8AOPostPass } from 'n8ao'
import { BlendFunction, BloomEffect, DepthOfFieldEffect, EffectComposer, EffectPass, KernelSize, RenderPass, SMAAEffect, SMAAPreset } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { HalfFloatType, Vector2, type PerspectiveCamera } from 'three'
import { mood } from '../core/moods'
import { director } from '../core/director'
import { mix } from '../core/path'
import { POSE } from '../core/stations'
import { useOrrery, type Tier } from '../core/store'
import { filterKey, hush, lightInstruments, lights } from '../world/lights'
import { mirrors } from '../world/reflection'
import { FinishEffect, HazeEffect, HudPass } from './effects'
import { FirstLight, stage } from './stage'

interface TierSpec {
  samples: number
  smaa: boolean
  occlusion: boolean
  focus: boolean
  steps: number
}

const TIERS: Record<Tier, TierSpec> = {
  3: { samples: 4, smaa: false, occlusion: true, focus: true, steps: 24 },
  2: { samples: 2, smaa: false, occlusion: true, focus: true, steps: 16 },
  1: { samples: 0, smaa: true, occlusion: false, focus: false, steps: 10 },
  0: { samples: 0, smaa: true, occlusion: false, focus: false, steps: 0 },
}

export function PostFX() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const tier = useOrrery((s) => s.tier)

  const fx = useMemo(() => {
    const composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: 0 })
    const occlusion = new N8AOPostPass(scene, camera, 1, 1)
    // By itself it searches the whole scene for transparent parts every frame, then draws them twice more.
    Object.assign(occlusion, { autoDetectTransparency: false })
    Object.assign(occlusion.configuration, {
      transparencyAware: false,
      aoSamples: 12,
      denoiseSamples: 6,
      denoiseRadius: 10,
      aoRadius: 46,
      distanceFalloff: 0.25,
      screenSpaceRadius: true,
      intensity: 3.4,
      halfRes: true,
      gammaCorrection: false,
    })
    const haze = new HazeEffect()
    const focus = new DepthOfFieldEffect(camera, { focusDistance: 10, focusRange: 5, bokehScale: 2, resolutionScale: 0.5 })
    // Added, not screened: the library's default blend bends hues once a channel passes 1.
    const bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, mipmapBlur: true, intensity: 0.6, luminanceThreshold: 1.05, luminanceSmoothing: 0.5, radius: 0.72, levels: 7, kernelSize: KernelSize.LARGE })
    const finish = new FinishEffect()
    const hazePass = new EffectPass(camera, haze)
    const focusPass = new EffectPass(camera, focus)
    const hudPass = new HudPass(scene, camera, (on) => lightInstruments(camera, on))
    const finishPass = new EffectPass(camera, bloom, finish)
    const smaaPass = new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.MEDIUM }))
    composer.autoRenderToScreen = false
    for (const p of [new RenderPass(scene, camera), occlusion, hazePass, focusPass, hudPass, finishPass, smaaPass]) composer.addPass(p)
    return { composer, occlusion, haze, focus, focusPass, finish, finishPass, smaaPass }
  }, [gl, scene, camera])

  useEffect(() => {
    stage.composer = fx.composer
    return () => {
      stage.composer = null
      fx.composer.dispose()
    }
  }, [fx])

  useEffect(() => {
    const t = TIERS[tier]
    fx.composer.multisampling = Math.min(t.samples, gl.capabilities.maxSamples)
    fx.occlusion.enabled = t.occlusion
    fx.focusPass.enabled = t.focus
    fx.smaaPass.enabled = t.smaa
    fx.finishPass.renderToScreen = !t.smaa
    fx.smaaPass.renderToScreen = t.smaa
    fx.haze.steps = t.steps
  }, [fx, tier, gl])

  useEffect(() => {
    fx.composer.setSize(size.width, size.height)
  }, [fx, size, dpr])

  const px = useMemo(() => new Vector2(), [])
  const first = useMemo(() => new FirstLight(), [])

  useFrame(({ clock }, dt) => {
    gl.shadowMap.autoUpdate = false
    if (!stage.ready) {
      gl.shadowMap.needsUpdate = false
      first.draw(gl, scene, camera, size.width / size.height)
      return
    }
    const time = clock.elapsedTime
    const { haze, finish, focus, composer } = fx
    const u = (e: HazeEffect | FinishEffect, name: string) => e.uniforms.get(name)!

    const key = lights.key
    u(haze, 'uShadow').value = key.shadow.map?.depthTexture ?? null
    u(haze, 'uShadowM').value.copy(key.shadow.matrix)
    u(haze, 'uInvProj').value.copy(camera.projectionMatrixInverse)
    u(haze, 'uCamWorld').value.copy(camera.matrixWorld)
    u(haze, 'uKeyP').value.copy(key.position)
    u(haze, 'uKeyD').value.copy(key.target.position).sub(key.position).normalize()
    u(haze, 'uKeyInk').value.set(key.color.r, key.color.g, key.color.b).multiplyScalar(mood.key)
    u(haze, 'uMouth').value = mood.mouth
    u(haze, 'uSlope').value = mix(Math.tan(mood.cone), 0.1, mood.mouth / 8.8)
    u(haze, 'uReach').value = key.position.distanceTo(key.target.position)
    u(haze, 'uGlass').value = key.map
    u(haze, 'uShaft').value = key.shadow.map ? mood.shaft : 0
    u(haze, 'uHaze').value = mood.haze * director.ignite * hush * 0.42 * (1 + director.flare)
    u(haze, 'uTime').value = time % 64

    const v = director.pose
    focus.cocMaterial.focusDistance = v[POSE.focus]
    focus.cocMaterial.focusRange = Math.max(0.5, v[POSE.sharp])
    // Blur is authored for a 1080 line picture.
    gl.getDrawingBufferSize(px)
    focus.bokehScale = Math.max(0.01, v[POSE.blur] * (px.y / 1080) * 1.15)

    u(finish, 'uGain').value = mood.gain
    u(finish, 'uDip').value = director.dip
    u(finish, 'uTime').value = time % 10
    u(finish, 'uAspect').value = px.x / px.y

    gl.info.autoReset = false
    gl.info.reset()
    gl.shadowMap.needsUpdate = mood.key > 0.01
    // Places are worked out once, then every pass of this frame uses them.
    scene.updateMatrixWorld()
    scene.matrixWorldAutoUpdate = false
    filterKey(gl, scene, mood.key > 0.01 && director.s > 2 && director.s < 7.4)
    for (const draw of mirrors) draw(gl, scene, camera)
    composer.render(dt)
    scene.matrixWorldAutoUpdate = true
  }, 1)

  return null
}
