import { Vector3, type Object3D } from 'three'
import { director, shape } from '../core/director'
import { HUD_LAYER } from '../post/effects'

/**
 * Turns page positions into places in front of the lens.
 *
 * Instruments hang a fixed distance from the camera, so the lens, its shift and its field of view
 * act on them the way they act on everything else in the scene.
 */
export const HANG = 8

/** The part of the canvas a visitor can really see, in page pixels. */
export const page = {
  width: 1600,
  height: 900,
  /** Height that browser toolbars leave free. */
  visible: 900,
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
  /** 0 for a wide page, 1 for a tall one. */
  tall: 0,
  /** 1 when the labels of an open planet hang below it. */
  below: 0,
  /** Counts up whenever the page changes size. */
  stamp: 0,
}

let seenHeight = 0

export function measurePage() {
  const height = director.height
  const width = height * director.aspect
  const visible = Math.min(height, window.innerHeight)
  if (Math.abs(width - page.width) < 0.5 && height === page.height && visible === seenHeight && page.stamp > 0) return
  seenHeight = visible
  const css = getComputedStyle(document.documentElement)
  const { tall, below } = shape(director.aspect, height)
  const inset = (side: string) => parseFloat(css.getPropertyValue(`--inset-${side}`)) || 0
  Object.assign(page, {
    width,
    height,
    visible,
    left: inset('left'),
    right: inset('right'),
    top: inset('top'),
    bottom: inset('bottom'),
    tall,
    below,
    stamp: page.stamp + 1,
  })
}

/** World units covered by one page pixel at a distance from the lens. */
export const perPixel = (distance = HANG) => (2 * distance * Math.tan((director.fov * Math.PI) / 360)) / page.height

/** The place in camera space that appears at a page position, measured from the top left corner. */
export function hang(out: Vector3, x: number, y: number, distance = HANG): Vector3 {
  const u = perPixel(distance)
  return out.set((x - (page.width / 2) * (1 + director.shift.x)) * u, ((page.height / 2) * (1 - director.shift.y) - y) * u, -distance)
}

/** Moves a whole object to the interface layer, which is drawn after depth of field and never casts a shadow. */
export function onHud<T extends Object3D>(root: T): T {
  root.traverse((o) => {
    o.layers.set(HUD_LAYER)
    o.castShadow = o.receiveShadow = false
  })
  return root
}
