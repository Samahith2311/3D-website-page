declare module 'n8ao' {
  import type { Pass } from 'postprocessing'
  import type { Camera, Color, Scene } from 'three'

  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number)
    configuration: {
      aoSamples: number
      aoRadius: number
      distanceFalloff: number
      denoiseSamples: number
      denoiseRadius: number
      intensity: number
      color: Color
      halfRes: boolean
      depthAwareUpsampling: boolean
      screenSpaceRadius: boolean
      gammaCorrection: boolean
      transparencyAware: boolean
      accumulate: boolean
    }
    setSize(width: number, height: number): void
  }
}
