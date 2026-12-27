import type { EffectComposer } from 'postprocessing'
import {
  Material,
  Mesh,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  type Camera,
  type WebGLRenderer,
} from 'three'
import { FILM } from './film'

/** What the loader and the film chain need to know about each other. */
export const stage: {
  composer: EffectComposer | null
  /** True once every shader of the film chain and of the loading core is compiled. */
  ready: boolean
} = { composer: null, ready: false }

/** Every material a pass owns, found by walking it. The world itself is left out. */
function materialsOf(root: unknown, world: Scene): Set<Material> {
  const found = new Set<Material>()
  const seen = new Set<unknown>()
  const walk = (o: unknown, depth: number) => {
    if (!o || typeof o !== 'object' || depth > 7 || seen.has(o) || o === world) return
    seen.add(o)
    if (o instanceof Material) {
      found.add(o)
      return
    }
    if (ArrayBuffer.isView(o) || 'isTexture' in o || 'isRenderTarget' in o || 'isCamera' in o || 'isWebGLRenderer' in o) return
    if (o instanceof Object3D) {
      walk((o as Mesh).material, depth + 1)
      for (const c of o.children) walk(c, depth + 1)
      return
    }
    for (const v of o instanceof Map || Array.isArray(o) ? o.values() : Object.values(o)) walk(v, depth + 1)
  }
  walk(root, 0)
  return found
}

/**
 * Compiles every pass at once, on the graphics driver's own threads.
 * Left alone, each pass would hold up the page in turn, the first time it draws.
 */
export async function warmFilm(gl: WebGLRenderer, world: Scene) {
  const { composer } = stage
  if (!composer) return
  const last = composer.passes.filter((p) => p.enabled).at(-1)
  const end = last?.fullscreenMaterial
  const found = materialsOf(
    composer.passes.filter((p) => p.enabled),
    world,
  )
  const card = new PlaneGeometry(2, 2)
  // Passes draw a triangle without normals. three.js would treat a card that has them as a different program.
  card.deleteAttribute('normal')
  const eye = new PerspectiveCamera()
  const room = new Scene()
  for (const m of found) if (m !== end) room.add(new Mesh(card, m))
  const before = gl.getRenderTarget()
  gl.setRenderTarget(composer.inputBuffer)
  const inner = gl.compileAsync(room, eye)
  gl.setRenderTarget(null)
  const outer = end ? gl.compileAsync(new Mesh(card, end), eye, room) : null
  gl.setRenderTarget(before)
  await Promise.all([inner, outer])
  card.dispose()
}

/** Draws the scene while the film chain is still compiling: the same curve and vignette, and nothing else. */
export class FirstLight {
  private readonly scene = new Scene()
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly paint = new ShaderMaterial({
    uniforms: { tPicture: { value: null }, uAspect: { value: 1.78 } },
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tPicture;
      uniform float uAspect;
      varying vec2 vUv;
      ${FILM}
      void main() {
        gl_FragColor = vec4(develop(texture2D(tPicture, vUv).rgb, vUv, uAspect), 1.);
        #include <colorspace_fragment>
      }
    `,
  })

  constructor() {
    const card = new Mesh(new PlaneGeometry(2, 2), this.paint)
    card.frustumCulled = false
    this.scene.add(card)
  }

  draw(gl: WebGLRenderer, scene: Scene, camera: Camera, aspect: number) {
    const target = stage.composer?.inputBuffer ?? null
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, camera)
    if (!target) return
    this.paint.uniforms.tPicture.value = target.texture
    this.paint.uniforms.uAspect.value = aspect
    gl.setRenderTarget(null)
    gl.render(this.scene, this.eye)
  }
}
