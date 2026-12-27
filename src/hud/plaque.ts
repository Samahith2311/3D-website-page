import { Group, Mesh, Vector3, type BufferGeometry, type MeshPhysicalMaterial } from 'three'
import { controls } from '../core/controls'
import { director } from '../core/director'
import { damp } from '../core/path'
import { get } from '../core/store'
import { enamel, metal, stock } from '../finish/materials'
import { slab } from '../forge/outline'
import { plate, put, turn, weld } from '../forge/solid'
import { cutLetters, lettering, type Lettering } from './lettering'
import { onHud } from './lens'
import { polish } from './studio'

/**
 * A button: black enamel in a brass frame, with a ruby on the left. In this machine, a ruby is something to press.
 * All lengths are in em of its text. The plate turns over a horizontal axle when it comes and goes.
 */
export const PLAQUE = { tall: 2.5, pad: 0.95, ruby: 0.36 } as const
const TEXT = { face: 'router', wrap: Infinity } as const
const LEFT = PLAQUE.pad + PLAQUE.ruby * 2 + 0.55

let brass: MeshPhysicalMaterial | null = null
let black: MeshPhysicalMaterial | null = null
const frames = new Map<string, { frame: BufferGeometry; field: BufferGeometry }>()

const widthOf = (texts: readonly string[]) => LEFT + Math.max(...texts.map((text) => cutLetters({ text, ...TEXT }).width)) + PLAQUE.pad

export function cutPlaque(texts: readonly string[]) {
  const w = widthOf(texts)
  const k = w.toFixed(3)
  let f = frames.get(k)
  if (!f) {
    const h = PLAQUE.tall
    const x = w / 2
    const at = (loop: ReturnType<typeof slab>) => loop.map(([a, b]) => [a + x, b] as const)
    f = {
      frame: weld([
        plate(at(slab(w, h, 0.42, 6)), [at(slab(w - 0.3, h - 0.3, 0.3, 6))], { depth: 0.36, bevel: 0.05 }),
        // The bezel that holds the ruby.
        put(turn([[PLAQUE.ruby - 0.02, 0], [PLAQUE.ruby + 0.13, 0], [PLAQUE.ruby + 0.09, 0.13], [PLAQUE.ruby - 0.02, 0.15]], { closed: true, segments: 36, chamfer: 0.02 }), { p: [PLAQUE.pad + PLAQUE.ruby, 0, 0.06] }),
      ]),
      field: plate(at(slab(w - 0.28, h - 0.28, 0.3, 6)), [], { depth: 0.16, bevel: 0 }),
    }
    frames.set(k, f)
  }
  return { ...f, width: w }
}

let gem: BufferGeometry | null = null
/** A polished ruby, flat side down, radius 1. */
export const cabochon = () =>
  (gem ??= turn(
    Array.from({ length: 10 }, (_, i) => {
      const a = (i / 9) * (Math.PI / 2)
      return [Math.cos(a), Math.sin(a) * 0.62] as const
    }),
    { segments: 32 },
  ))

/** Each ruby has its own material, because it lights up on its own when it is pointed at. */
export const ruby = (): Mesh<BufferGeometry, MeshPhysicalMaterial> => onHud(new Mesh(cabochon(), polish(stock.ruby().clone())))

export interface Plaque {
  root: Group
  width: number
  /** Which text is shown, by index. */
  say(index: number): void
  /** `shown` is 0 to 1. `px` is the size of one em on the page. */
  update(dt: number, shown: number): void
}

export function plaque(id: string, texts: readonly string[]): Plaque {
  brass ??= polish(metal({ finish: 'straight', scale: 0.35, patina: 0.12, tarnish: 0.45, roughness: 0.34, grain: 0.06, anisotropy: 0.4 }))
  black ??= polish(enamel({ color: '#0b0a09', scale: 0.4, mottle: 0.2, rim: 0, clearcoat: 1, roughness: 0.32 }), 0.55)
  const { frame, field, width } = cutPlaque(texts)
  const root = new Group()
  const tilt = new Group()
  root.add(tilt)
  tilt.add(new Mesh(frame, brass), new Mesh(field, black))
  onHud(root)
  const stone = ruby()
  stone.position.set(PLAQUE.pad + PLAQUE.ruby, 0, 0.1)
  stone.scale.setScalar(PLAQUE.ruby)
  tilt.add(stone)
  const words: Lettering[] = texts.map((text) => lettering({ text, ...TEXT }))
  for (const w of words) {
    w.mesh.position.set(LEFT, w.cap / 2, 0.1)
    tilt.add(w.mesh)
  }

  let now = 0
  let hot = 0
  let press = 0
  const right = new Vector3()
  let live = false

  controls.part(
    id,
    (centre) => {
      if (!live) return 0
      root.localToWorld(centre.set(width / 2, 0, 0))
      root.localToWorld(right.set(width, 0, 0))
      return centre.distanceTo(right)
    },
    width / PLAQUE.tall,
  )

  return {
    root,
    width,
    say: (i) => (now = i),
    update(dt, shown) {
      root.visible = shown > 0.004
      live = shown > 0.6 && !get().atlas
      if (!root.visible) return
      const pointed = get().hot === id || get().focus === id
      hot = damp(hot, pointed ? 1 : 0, 12, dt)
      press = damp(press, pointed && director.pointer.down ? 1 : 0, 24, dt)
      const k = 1 - Math.pow(1 - shown, 2)
      tilt.rotation.x = (1 - k) * -1.5
      tilt.position.z = hot * 0.16 - press * 0.3
      tilt.scale.setScalar(0.6 + 0.4 * k)
      stone.material.emissiveIntensity = 0.3 + hot * 1.1
      words.forEach((w, i) => {
        w.turn.value = damp(w.turn.value, i === now && shown > 0.3 ? 1 : 0, 9, dt)
        w.mesh.visible = w.turn.value > 0.02
        w.glow.value = 0.62 + hot * 0.4
      })
    },
  }
}
