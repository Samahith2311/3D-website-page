import { Vector3, type PerspectiveCamera } from 'three'

/**
 * Ties every touchable part in the scene to a real button in the page.
 *
 * A part says where it is. Its button is moved over it each frame, invisible but real, so mouse, touch,
 * keyboard, screen readers and voice control all press the same thing. No ray casting is needed.
 */

/** Writes the part's world position and returns its world radius. Returns 0 when the part is out of play. */
export type Finder = (centre: Vector3) => number

interface Part {
  find: Finder
  /** Width divided by height. Written by the part when it changes shape. */
  wide: number | (() => number)
}

const parts = new Map<string, Part[]>()
const buttons = new Map<string, HTMLElement>()
const shown = new Map<string, boolean>()

const MIN = 44
const centre = new Vector3()
const edge = new Vector3()
const right = new Vector3()

export const controls = {
  part(id: string, find: Finder, wide: Part['wide'] = 1) {
    // A control may have several bodies. The first one in play gets the button.
    const list = parts.get(id) ?? []
    parts.set(id, [...list, { find, wide }])
  },

  button(id: string, el: HTMLElement | null) {
    if (el) buttons.set(id, el)
    else {
      buttons.delete(id)
      shown.delete(id)
    }
  },

  /** Whether a control is on screen and in play. */
  shown: (id: string) => shown.get(id) === true,

  /** Page position of a control in pixels. */
  where(id: string): DOMRect | null {
    return buttons.get(id)?.getBoundingClientRect() ?? null
  },

  update(camera: PerspectiveCamera, width: number, height: number) {
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    for (const [id, el] of buttons) {
      let part: Part | null = null
      let r = 0
      for (const p of parts.get(id) ?? []) {
        r = p.find(centre)
        part = p
        if (r > 0) break
      }
      let x = 0
      let y = 0
      if (r > 0) {
        edge.copy(centre).addScaledVector(right, r).project(camera)
        centre.project(camera)
        if (centre.z > 1 || Math.abs(centre.x) > 1.05 || Math.abs(centre.y) > 1.05) r = 0
        else {
          r = (Math.abs(edge.x - centre.x) * width) / 2
          x = ((centre.x + 1) * width) / 2
          y = ((1 - centre.y) * height) / 2
        }
      }
      const visible = r > 0
      if (shown.get(id) !== visible) {
        shown.set(id, visible)
        // Keep a focused button in place, or the browser drops the visitor's position in the page.
        el.dataset.live = visible ? 'true' : 'false'
      }
      if (!visible) continue
      const w = Math.max(MIN, r * 2)
      const { wide } = part!
      const h = Math.max(MIN, (r * 2) / (typeof wide === 'number' ? wide : wide()))
      el.style.width = `${w.toFixed(1)}px`
      el.style.height = `${h.toFixed(1)}px`
      el.style.transform = `translate(${(x - w / 2).toFixed(1)}px, ${(y - h / 2).toFixed(1)}px)`
    }
  },
}
