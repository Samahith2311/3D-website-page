import type { Object3D } from 'three'

/** A piece of the machine that is shown and moved as one. */
export interface Chapter {
  root: Object3D
  /** Scroll ranges in which any of it can be seen. Outside them it costs nothing. */
  seen: readonly (readonly [from: number, to: number])[]
  update(dt: number, time: number): void
}

/** Geometry is made in small steps while loading. Objects are put together once every step has run. */
export interface Plan {
  steps: readonly (() => void)[]
  assemble(): Chapter
}

export const inside = (seen: Chapter['seen'], s: number) => seen.some(([a, b]) => s >= a && s <= b)
