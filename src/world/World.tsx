import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { controls } from '../core/controls'
import { director } from '../core/director'
import { Monitor } from '../core/quality'
import { get, set } from '../core/store'
import { front, type Front } from '../hud/front'
import { measurePage } from '../hud/lens'
import { sound } from '../sound/engine'
import type { PerspectiveCamera } from 'three'
import { build, prepare } from './boot'
import { inside, type Chapter } from './chapter'
import { LoadingCore } from './LoadingCore'

/** Loads the machine, then shows and moves whichever chapters can be seen. */
export function World() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const [core, setCore] = useState(false)
  const chapters = useRef<Chapter[]>([])
  const lens = useRef<Front | null>(null)
  const turned = useRef(0)
  const begun = useRef(false)
  const ready = useRef(false)
  const [monitor] = useState(() => new Monitor())

  useEffect(() => {
    if (begun.current) return
    begun.current = true
    const site = { gl, scene }
    void (async () => {
      try {
        await prepare(site)
        lens.current = front()
        scene.add(lens.current.root)
        setCore(true)
        chapters.current = await build(site, (c) => scene.add(c.root))
        ready.current = true
      } catch (error) {
        console.error(error)
        set({ job: 'Something is missing. Reload the page to try again.' })
      }
    })()
  }, [gl, scene])

  useFrame(({ clock, camera, size }, dt) => {
    const step = Math.min(dt, 0.05)
    const time = clock.elapsedTime
    measurePage()
    lens.current?.update(step, time)
    if (ready.current) {
      // The machine is hidden by darkness until the lamp is lit, so it is not drawn before that.
      const lit = director.ignite > 0
      for (const c of chapters.current) {
        // A chapter that cannot be seen leaves the scene, so nothing in it is moved, sorted or counted.
        if (lit && inside(c.seen, director.s)) {
          if (!c.root.parent) scene.add(c.root)
          c.root.visible = true
          c.update(step, time)
        } else if (c.root.parent) scene.remove(c.root)
      }
    }
    controls.update(camera as PerspectiveCamera, size.width, size.height)
    // One tooth of the crank for every fourteenth of a screen.
    turned.current += Math.abs(director.speed) * step * 14
    if (turned.current >= 1) {
      turned.current %= 1
      sound.tick(Math.min(1, Math.abs(director.speed) * 0.5))
    }
    sound.follow(director.speed * 1.4 + director.runSpeed * 1.2, director.s > 2.8 && director.s < 6 ? 1 : 0.15)
    if (get().phase === 'live') monitor.sample(dt)
  })

  return core ? <LoadingCore onOpen={() => void director.launch()} /> : null
}
