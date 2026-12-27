import { Canvas } from '@react-three/fiber'
import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import { firstTier, hasNoCard, PIXELS } from './core/quality'
import { set, useOrrery } from './core/store'
import { Page } from './page/Page'
import { PostFX } from './post/PostFX'
import { Studio } from './world/Studio'
import { World } from './world/World'

const Reader = lazy(() => import('./page/Reader').then((m) => ({ default: m.Reader })))

/** If the browser refuses to open a WebGL 2 context, or the scene breaks, the same words are shown as a plain page. */
class OrRead extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <Suspense fallback={null}>
        <Reader why="missing" />
      </Suspense>
    )
  }
}

export default function App() {
  const tier = useOrrery((s) => s.tier)
  const dpr = Math.min(window.devicePixelRatio, PIXELS[tier])
  const [slow, setSlow] = useState(false)
  if (slow)
    return (
      <Suspense fallback={null}>
        <Reader why="slow" />
      </Suspense>
    )
  return (
    <OrRead>
      <div className="stage" aria-hidden="true">
        <Canvas
          flat
          shadows="percentage"
          dpr={dpr}
          camera={{ fov: 42, near: 0.1, far: 900, position: [0, 26, 190] }}
          gl={{ antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => {
            if (hasNoCard(gl.getContext())) return setSlow(true)
            gl.setClearColor(0x000000, 1)
            set({ tier: firstTier(gl.getContext()) })
            // A restarted graphics driver has lost every baked sheet. The address holds the chapter, so nothing else is.
            gl.domElement.addEventListener('webglcontextrestored', () => location.reload())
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
    </OrRead>
  )
}
