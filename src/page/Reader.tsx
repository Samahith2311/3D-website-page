import '@fontsource/bona-nova/700.css'
import '@fontsource/national-park/400.css'
import '@fontsource/national-park/600.css'
import { useEffect } from 'react'
import { COPY, PLANETS } from './copy'

/** Shown when the browser cannot draw the scene, or only far too slowly. The same words, set as a plain page. */
export function Reader({ why }: { why: 'missing' | 'slow' }) {
  useEffect(() => document.documentElement.classList.add('plain'), [])
  return (
    <main className="reader">
      <h1>{COPY.title}</h1>
      {why === 'missing' ? (
        <p className="notice" role="alert">
          This browser cannot draw the 3D machine, because WebGL 2 is turned off or missing. Turn on hardware acceleration in the browser settings and
          reload, or open this page in a current version of Chrome, Edge, Firefox or Safari. Until then, here is what it says.
        </p>
      ) : (
        <p className="notice" role="alert">
          This browser draws without a graphics card, so the 3D machine would move at a few frames per second. Turn on hardware acceleration in the
          browser settings and reload. Until then, here is what it says, or <a href="?tier=0">open the slow machine</a>.
        </p>
      )}
      <p>{COPY.arrival}</p>
      <p>It stopped long ago.</p>
      <h2>{COPY.cathedral.name}</h2>
      <p>{COPY.cathedral.line}</p>
      <p>{COPY.cathedral.mirror}</p>
      {Object.values(PLANETS).map((p) => (
        <section key={p.name}>
          <h2>{p.name}</h2>
          <p>{p.line}</p>
          <dl>
            {p.parts.map((x) => (
              <div key={x.name}>
                <dt>{x.name}</dt>
                <dd>{x.note}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <h2>{COPY.heart.name}</h2>
      <p>The balance is still waiting for one push.</p>
    </main>
  )
}
