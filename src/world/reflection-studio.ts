import { CircleGeometry, Color, CubeCamera, DoubleSide, HalfFloatType, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, WebGLCubeRenderTarget, type WebGLRenderer } from 'three'

type Panel = [form: 'rect' | 'circle', intensity: number, color: string, at: [number, number, number], size: [number, number]]

const PANELS: Panel[] = [
  // Large soft box, warm, high on the left
  ['rect', 3.2, '#ffd3a1', [-6, 6, 3], [7, 4]],
  // Tall strips give long clean lines on turned metal
  ['rect', 9, '#ffe2bd', [7, 1.5, 2.5], [0.5, 9]],
  ['rect', 6, '#ffc98d', [-3, 0.5, -8], [0.7, 8]],
  ['rect', 2.6, '#ffdcb4', [3.5, 0, 8], [1.2, 7]],
  // Cold bounce from the unlit side, low and wide
  ['rect', 0.75, '#5f9c93', [2, -7, -3], [14, 6]],
  ['rect', 0.9, '#7fb3ad', [8, 3, -6], [3, 5]],
  // A round lamp for a small hard sparkle
  ['circle', 22, '#ffbf78', [1.5, 8, -2], [1.1, 1.1]],
  ['circle', 14, '#ffd9a8', [-8, 2, -4], [0.7, 0.7]],
]

/**
 * Reflections come from a small photographic studio built here. Nothing is downloaded.
 * Photographs it once into a cube and makes that the scene's environment. Returns the clean-up.
 */
export function bakeReflections(gl: WebGLRenderer, scene: Scene): () => void {
  const studio = new Scene()
  studio.background = new Color('#020303')
  const rect = new PlaneGeometry(1, 1)
  const circle = new CircleGeometry(0.5, 64)
  const skins: MeshBasicMaterial[] = []
  for (const [form, intensity, color, at, [w, h]] of PANELS) {
    const skin = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity), side: DoubleSide, toneMapped: false })
    const panel = new Mesh(form === 'rect' ? rect : circle, skin)
    panel.position.set(...at)
    panel.scale.set(w, h, 1)
    panel.lookAt(0, 0, 0)
    studio.add(panel)
    skins.push(skin)
  }

  const cube = new WebGLCubeRenderTarget(256, { type: HalfFloatType })
  const before = scene.environment
  const autoClear = gl.autoClear
  gl.autoClear = true
  new CubeCamera(0.1, 1000, cube).update(gl, studio)
  gl.autoClear = autoClear
  scene.environment = cube.texture

  rect.dispose()
  circle.dispose()
  for (const skin of skins) skin.dispose()
  return () => {
    scene.environment = before
    cube.dispose()
  }
}
