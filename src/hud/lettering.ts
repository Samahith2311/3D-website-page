import { Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, type IUniform, type MeshPhysicalMaterial } from 'three'
import { HEX } from '../finish/palette'
import { enamel, knobs } from '../finish/materials'
import { face, type FaceId } from '../type/face'
import { inscribe, type Inscription, type InscriptionSpec } from '../type/inscription'
import { onHud } from './lens'
import { polish } from './studio'

/** Lines of solid enamel letters. Each letter hangs on its own axle and turns to face the visitor. */
export interface Lettering {
  mesh: Mesh
  /** Size in em. */
  width: number
  height: number
  cap: number
  /** 0 turned away, 1 facing the visitor. */
  turn: IUniform<number>
  /** Light the enamel gives off by itself. Keeps text readable in dark places. */
  glow: IUniform<number>
}

export interface LetteringSpec extends InscriptionSpec {
  glow?: number
  color?: string
}

/** Small text needs a thin rim, or the brass eats the letter. */
const FINE: Partial<Record<FaceId, Partial<InscriptionSpec>>> = {
  router: { depth: 0.09, bevel: 0.006, tolerance: 0.009 },
  burin: { depth: 0.13, bevel: 0.013, tolerance: 0.004 },
}

const cut = new Map<string, Inscription>()
const key = (s: InscriptionSpec) => `${s.face}|${s.wrap}|${s.align}|${s.leading}|${s.text}`

/** Cuts the letters ahead of time, so that loading can be split into small steps. */
export function cutLetters(spec: LetteringSpec): Inscription {
  const k = key(spec)
  let i = cut.get(k)
  if (!i) {
    i = inscribe({ ...FINE[spec.face ?? 'router'], ...spec })
    cut.set(k, i)
  }
  return i
}

export function lettering(spec: LetteringSpec): Lettering {
  const { geometry, width, height } = cutLetters(spec)
  const id = spec.face ?? 'router'
  const m = polish(enamel({ color: spec.color ?? HEX.ivory, louvre: true, scale: 0.9, mottle: 0.1, glow: spec.glow ?? (id === 'burin' ? 0.42 : 0.62), clearcoat: 0.5, roughness: 0.5 }))
  const mesh = onHud(new Mesh(geometry, m))
  const u = knobs(m)
  u.uTurn.value = 0
  return { mesh, width, height, cap: face(id).cap, turn: u.uTurn as IUniform<number>, glow: u.uGlow as IUniform<number> }
}

/** Black enamel letters for plates that are already bright. */
export function engraving(spec: LetteringSpec): Mesh {
  const { geometry } = cutLetters(spec)
  const m: MeshPhysicalMaterial = polish(enamel({ color: HEX.black, scale: 0.9, mottle: 0, rim: 0, clearcoat: 0.4, roughness: 0.5 }))
  return onHud(new Mesh(geometry, m))
}

const veilShape = new PlaneGeometry(2, 2)

/** A pool of shade behind text, so that bright machinery never competes with it. */
export function veil(strength: number) {
  const m = new ShaderMaterial({
    // Drawn after the letters, because it is transparent. The depth test keeps it behind them.
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
    uniforms: { uShade: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vQ;
      void main() {
        vQ = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uShade;
      varying vec2 vQ;
      void main() {
        vec2 q = vQ * vQ;
        float d = clamp(1. - q.x, 0., 1.) * clamp(1. - q.y, 0., 1.);
        // Level at the middle and at the rim, so lit air behind it shows no edge.
        gl_FragColor = vec4(0., 0., 0., uShade * d * d * (3. - 2. * d));
      }
    `,
  })
  const mesh = onHud(new Mesh(veilShape, m))
  mesh.renderOrder = -10
  mesh.frustumCulled = false
  const shade = m.uniforms.uShade as IUniform<number>
  return {
    mesh,
    /** Sets how far the shade has come up, 0 to 1. */
    raise(t: number) {
      shade.value = strength * t
      mesh.visible = t > 0.002
    },
  }
}
