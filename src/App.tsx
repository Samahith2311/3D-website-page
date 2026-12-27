import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import { firstTier, PIXELS } from './core/quality'
import { set, useOrrery } from './core/store'
import { Page } from './page/Page'
import { PostFX } from './post/PostFX'
import { Studio } from './world/Studio'
import { World } from './world/World'

export default function App() {
  const tier = useOrrery((s) => s.tier)
  const dpr = Math.min(window.devicePixelRatio, PIXELS[tier])
  return (
    <>
      <div className="stage" aria-hidden="true">
        <Canvas
          flat
          shadows="percentage"
          dpr={dpr}
          camera={{ fov: 42, near: 0.1, far: 900, position: [0, 26, 190] }}
          gl={{ antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => {
            gl.setClearColor(0x000000, 1)
            set({ tier: firstTier(gl.getContext()) })
          }}
        >
          <Suspense fallback={null}>
            <Studio />
            <World />
            <PostFX />
          </Suspense>
        </Canvas>
      </div>
      <Page />
    </>
  )
}
