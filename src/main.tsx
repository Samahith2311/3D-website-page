import { createRoot } from 'react-dom/client'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
const asked = new URLSearchParams(location.search)

async function open() {
  if (!('WebGL2RenderingContext' in window) || asked.has('nowebgl')) {
    const { Reader } = await import('./page/Reader')
    root.render(<Reader />)
    return
  }
  const { default: App } = await import('./App')
  root.render(<App />)
  // Used by tools/shoot.mjs and tools/probe.mjs to hold the camera still and read timings.
  if (asked.has('probe')) await import('./core/probe')
}

void open()
