import { HalfFloatType, PerspectiveCamera, WebGLRenderTarget, type Object3D, type Scene, type WebGLRenderer } from 'three'
import { frame, inSlices, run } from '../core/jobs'
import { bakeGrime, bakeRock } from '../finish/textures'
import { buildStudio } from '../hud/studio'
import { loadFace } from '../type/face'
import { clearCastings } from '../type/inscription'
import type { Chapter, Plan } from './chapter'
import { separate } from './fit'

interface Site {
  gl: WebGLRenderer
  scene: Scene
}

/** The three jobs the loading core needs before it can be drawn. */
export async function prepare({ gl }: Site) {
  await run('letters', (part) => loadFace('router', part))
  await run('grime', () => bakeGrime(gl))
  await run('rock', () => bakeRock(gl))
  buildStudio(gl)
}

/** The other nine. Returns every chapter, built, compiled and drawn once. */
export async function build({ gl, scene }: Site, add: (c: Chapter) => void): Promise<Chapter[]> {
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
  await run('assembly', (part) =>
    inSlices(
      all.map((p) => () => {
        const c = p.assemble()
        separate(c.root)
        c.root.visible = false
        chapters.push(c)
        add(c)
      }),
      part,
    ),
  )
  clearCastings()

  // Materials must be compiled for the kind of buffer they will be drawn into, or they compile twice.
  const target = new WebGLRenderTarget(64, 36, { type: HalfFloatType })
  const eye = new PerspectiveCamera(50, 16 / 9, 0.1, 900)
  eye.layers.enableAll()
  await run('shaders', async (part) => {
    for (let i = 0; i < chapters.length; i++) {
      gl.setRenderTarget(target)
      const compiled = gl.compileAsync(chapters[i].root, eye, scene)
      gl.setRenderTarget(null)
      await compiled
      part((i + 1) / chapters.length)
    }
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
