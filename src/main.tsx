import { createRoot } from 'react-dom/client'
import { canDraw } from './page/support'
import './styles.css'

const root = createRoot(document.getElementById('root')!)

async function open() {
  if (canDraw()) {
    const { default: App } = await import('./App')
    root.render(<App />)
    // Used by tools/shoot.mjs and tools/probe.mjs to hold the camera still and read timings.
    if (new URLSearchParams(location.search).has('probe')) await import('./core/probe')
  } else {
    const { Reader } = await import('./page/Reader')
    document.documentElement.classList.add('plain')
    root.render(<Reader />)
  }
}

void open()
