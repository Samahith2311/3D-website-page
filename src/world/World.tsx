import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { controls } from '../core/controls'
import { director } from '../core/director'
import { Monitor } from '../core/quality'
import { get, set } from '../core/store'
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
    if (ready.current) {
      const time = clock.elapsedTime
      // The machine is hidden by darkness until the lamp is lit, so it is not drawn before that.
      const lit = director.ignite > 0
      for (const c of chapters.current) {
        c.root.visible = lit && inside(c.seen, director.s)
        if (c.root.visible) c.update(step, time)
      }
    }
    controls.update(camera as PerspectiveCamera, size.width, size.height)
    sound.follow(director.speed * 1.4 + director.runSpeed * 1.2, director.s > 2.8 && director.s < 6 ? 1 : 0.15)
    if (get().phase === 'live') monitor.sample(dt)
  })

  return core ? <LoadingCore onOpen={() => void director.launch()} /> : null
}
