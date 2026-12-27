import { gsap } from 'gsap'
import { BackSide, Group, HalfFloatType, InstancedMesh, Mesh, MeshDepthMaterial, PerspectiveCamera, PlaneGeometry, WebGLRenderTarget, type Object3D, type Scene, type WebGLRenderer } from 'three'
import { director } from '../core/director'
import { frame, inSlices, run } from '../core/jobs'
import { clearRough } from '../finish/rough'
import { bakeGrime, bakeRock } from '../finish/textures'
import { front, type Front } from '../hud/front'
import { buildStudio } from '../hud/studio'
import { stage, warmFilm } from '../post/stage'
import { loadFace } from '../type/face'
import { clearCastings } from '../type/inscription'
import type { Chapter, Plan } from './chapter'
import { separate } from './fit'
import type { Core } from './LoadingCore'

interface Site {
  gl: WebGLRenderer
  scene: Scene
}

/** The one job the loading core needs before it can be drawn: its digits are cut from this typeface. */
export const prepare = () => run('letters', (part) => loadFace('router', part))

/**
 * The other eleven jobs. Returns every chapter, built, compiled and drawn once.
 *
 * Shaders take longest, and graphics drivers translate them on threads of their own. So whatever can be compiled is
 * handed over as early as possible, and the machine is drawn and cut in the meantime.
 */
export async function build({ gl, scene }: Site, core: Core, lens: (f: Front) => void, add: (c: Chapter) => void): Promise<Chapter[]> {
  // The unpolished core is on the screen before anything heavy starts.
  await frame()
  await frame()
  buildStudio(gl)
  const parts = front()
  separate(parts.root)
  scene.add(parts.root)
  lens(parts)

  // Materials must be compiled for the kind of buffer they will be drawn into, or they compile twice.
  const target = new WebGLRenderTarget(64, 36, { type: HalfFloatType })
  const eye = new PerspectiveCamera(50, 16 / 9, 0.1, 900)
  eye.layers.enableAll()
  const compile = (root: Object3D) => {
    gl.setRenderTarget(target)
    const done = gl.compileAsync(root, eye, scene)
    gl.setRenderTarget(null)
    return done
  }
  core.dress(true)
  const metal = compile(core.root)
  core.dress(false)
  // The shadow map draws with depth materials: one for single parts, one for repeated parts.
  const card = new PlaneGeometry()
  const shade = new Group().add(new Mesh(card, new MeshDepthMaterial({ side: BackSide })), new InstancedMesh(card, new MeshDepthMaterial({ side: BackSide }), 1))
  const film = [metal, compile(parts.root), compile(shade), warmFilm(gl, scene)]
  const lit = Promise.all([...film, run('grime', () => bakeGrime(gl)), run('rock', () => bakeRock(gl))]).then(() => {
    core.dress(true)
    clearRough()
    stage.ready = true
    gsap.fromTo(director, { lit: 0.25 }, { lit: 1, duration: 1.1, ease: 'power2.out' })
  })

  const drawings = run('drawings', () => import('./plans'))
  const titles = run('titles', async (part) => {
    await loadFace('burin', (f) => part(f * 0.15))
    const steps = (await drawings).titles.flatMap((p) => p.steps)
    await inSlices(steps, (f) => part(0.15 + 0.85 * f))
  })
  const plans = await drawings
  await titles

  const cast = async (id: 'frame' | 'wheels' | 'worlds' | 'heart', list: readonly Plan[]) => {
    const steps = list.flatMap((p) => p.steps)
    await run(id, (part) => inSlices(steps, part))
  }
  await cast('frame', plans.frame)
  await cast('wheels', plans.wheels)
  await cast('worlds', plans.worlds)
  await cast('heart', plans.heart)

  const all = [...plans.frame, ...plans.wheels, ...plans.worlds, ...plans.heart, ...plans.titles]
  const chapters: Chapter[] = []
  const compiled: Promise<unknown>[] = []
  await run('assembly', (part) =>
    inSlices(
      all.map((p) => () => {
        const c = p.assemble()
        separate(c.root)
        c.root.visible = false
        chapters.push(c)
        add(c)
        compiled.push(compile(c.root))
      }),
      part,
    ),
  )
  clearCastings()

  await run('shaders', async (part) => {
    let ready = 0
    await Promise.all([lit, ...compiled].map((p) => p.then(() => part(++ready / (compiled.length + 1)))))
  })

  // Draw every part once, so the first real view does not have to upload anything.
  await run('light', async (part) => {
    for (let i = 0; i < chapters.length; i++) {
      const { root } = chapters[i]
      const culled: Object3D[] = []
      const hidden: Object3D[] = []
      root.traverse((o) => {
        if (o.frustumCulled) {
          o.frustumCulled = false
          culled.push(o)
        }
        if (!o.visible) {
          o.visible = true
          hidden.push(o)
        }
      })
      root.visible = true
      gl.shadowMap.needsUpdate = true
      gl.setRenderTarget(target)
      gl.render(scene, eye)
      gl.setRenderTarget(null)
      root.visible = false
      for (const o of culled) o.frustumCulled = true
      for (const o of hidden) o.visible = false
      part((i + 1) / chapters.length)
      await frame()
    }
  })
  target.dispose()
  return chapters
}
