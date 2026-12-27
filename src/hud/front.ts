import { BufferAttribute, BufferGeometry, Group, Mesh, Vector3, type Material } from 'three'
import { controls } from '../core/controls'
import { director } from '../core/director'
import { clamp, damp } from '../core/path'
import { get } from '../core/store'
import { enamel, metal, stock } from '../finish/materials'
import { Iris } from '../forge/iris'
import { turn } from '../forge/solid'
import { hang, onHud, page, perPixel } from './lens'
import { polish, turnStudio } from './studio'
import { COPY } from '../page/copy'
import { lettering } from './lettering'

/**
 * What stays closest to the lens: the cursor, the ring that shows keyboard focus, and the iris that closes between
 * distant chapters. These exist from the first frame, while everything else is still being built.
 */

const NEAR = 3
const at = new Vector3()

const AROUND = 96
const SECTION = 6
const CORNER = 12

/** A round wire that can be bent into a rounded rectangle of any size. Sizes are page pixels. */
function wire(material: Material, thick: number) {
  const pos = new BufferAttribute(new Float32Array(AROUND * SECTION * 3), 3)
  const nor = new BufferAttribute(new Float32Array(AROUND * SECTION * 3), 3)
  const g = new BufferGeometry()
  g.setAttribute('position', pos)
  g.setAttribute('normal', nor)
  g.setAttribute('aWear', new BufferAttribute(new Float32Array(AROUND * SECTION * 2), 2))
  const idx: number[] = []
  for (let i = 0; i < AROUND; i++)
    for (let j = 0; j < SECTION; j++) {
      const a = i * SECTION + j
      const b = ((i + 1) % AROUND) * SECTION + j
      const c = ((i + 1) % AROUND) * SECTION + ((j + 1) % SECTION)
      const d = i * SECTION + ((j + 1) % SECTION)
      idx.push(a, b, c, a, c, d)
    }
  g.setIndex(idx)
  const mesh = onHud(new Mesh(g, material))
  mesh.frustumCulled = false
  mesh.visible = false
  let w0 = 0
  let h0 = 0
  let r0 = -1

  return {
    mesh,
    /** Puts the wire around a box with its middle at `x`, `y`. */
    around(x: number, y: number, w: number, h: number, r: number) {
      hang(mesh.position, x, y, NEAR)
      mesh.scale.setScalar(perPixel(NEAR))
      if (Math.abs(w - w0) < 0.4 && Math.abs(h - h0) < 0.4 && Math.abs(r - r0) < 0.2) return
      w0 = w
      h0 = h
      r0 = r
      for (let i = 0; i < AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2 + Math.PI / AROUND
        const cx = Math.sign(Math.cos(a)) * (w / 2 - r)
        const cy = Math.sign(Math.sin(a)) * (h / 2 - r)
        const nx = Math.cos(a)
        const ny = Math.sin(a)
        for (let j = 0; j < SECTION; j++) {
          const b = (j / SECTION) * Math.PI * 2
          const k = i * SECTION + j
          pos.setXYZ(k, cx + nx * (r + thick * Math.cos(b)), cy + ny * (r + thick * Math.cos(b)), thick * Math.sin(b))
          nor.setXYZ(k, nx * Math.cos(b), ny * Math.cos(b), Math.sin(b))
        }
      }
      pos.needsUpdate = nor.needsUpdate = true
    },
  }
}

/** An ivory wire that hugs whichever control has keyboard focus. */
function focusRing() {
  const { mesh, around } = wire(polish(enamel({ glow: 0.9, rim: 0, scale: 0.05 })), 1.5)
  let shown = 0
  return {
    mesh,
    update(dt: number) {
      const { focus } = get()
      const box = focus ? controls.where(focus) : null
      const live = box !== null && controls.shown(focus!)
      shown = damp(shown, live ? 1 : 0, 20, dt)
      mesh.visible = shown > 0.05 && live
      if (!mesh.visible) return
      const round = /^(atlas|sound|lever)$/.test(focus!)
      const air = 6 + (1 - shown) * 14
      const w = box!.width + air * 2
      const h = box!.height + air * 2
      around(box!.x + box!.width / 2, box!.y + box!.height / 2, w, h, round ? Math.min(w, h) / 2 : CORNER)
    },
  }
}

/** Controls with words on them. The cursor must not stand on what they say. */
const WORDS = /^(open:|go:|again$|halt$)/

/**
 * A ruby bead in two gimbal rings. The rings lie flat over anything that can be pressed.
 * Over words, they open out into one wire around the whole control, and only the bead stays at the pointer.
 */
function cursor() {
  const root = new Group()
  const hoop = (r: number) => turn([[1 - r, -r / 2], [1, -r / 2], [1, r / 2], [1 - r, r / 2]], { closed: true, segments: 64, chamfer: r * 0.3 })
  const bead = new Mesh(turn(Array.from({ length: 13 }, (_, i) => [Math.cos(-Math.PI / 2 + (i / 12) * Math.PI), Math.sin(-Math.PI / 2 + (i / 12) * Math.PI)] as const), { segments: 24 }), polish(stock.ruby().clone()))
  bead.material.emissiveIntensity = 0.7
  const inner = new Mesh(hoop(0.13), polish(enamel({ glow: 0.4, rim: 0, scale: 1 })))
  const brass = polish(metal({ color: '#dcb066', patina: 0, tarnish: 0.1, roughness: 0.25, scale: 1 }))
  const outer = new Mesh(hoop(0.1), brass)
  const frame = wire(brass, 1.2)
  root.add(bead, inner, outer)
  onHud(root)

  let hot = 0
  let press = 0
  let spin = 0
  let vx = 0
  let vy = 0
  let px = 0
  let py = 0
  let shown = 0
  let held = 0
  /** Middle, size and corner of the wire, in page pixels. */
  const now = { x: 0, y: 0, w: 32, h: 32, r: 16 }
  return {
    root,
    frame: frame.mesh,
    update(dt: number, time: number) {
      const { pointing, hot: id, reduced, tier } = get()
      const { pointer } = director
      const mouse = pointing === 'mouse' && pointer.seen
      // A drawn cursor on a slow machine trails behind the hand, so the lowest tier keeps the system's own.
      const on = mouse && tier > 0
      document.documentElement.classList.toggle('bead', on)
      shown = damp(shown, on ? 1 : 0, 16, dt)
      root.visible = shown > 0.02
      const x = ((pointer.x + 1) / 2) * window.innerWidth
      const y = ((1 - pointer.y) / 2) * window.innerHeight
      vx = damp(vx, clamp((x - px) / Math.max(dt, 0.004) / 1400, -1, 1), 9, dt)
      vy = damp(vy, clamp((y - py) / Math.max(dt, 0.004) / 1400, -1, 1), 9, dt)
      px = x
      py = y

      const box = mouse && id && WORDS.test(id) && controls.shown(id) ? controls.where(id) : null
      held = damp(held, box ? 1 : 0, 14, dt)
      const air = 7 - 3 * press
      const want = box ? { x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width + air * 2, h: box.height + air * 2, r: CORNER } : { x, y, w: 32, h: 32, r: 16 }
      // At rest the wire waits at the pointer, so that it always opens from there.
      const rate = held < 0.02 || reduced ? 1000 : 17
      for (const k of ['x', 'y', 'w', 'h', 'r'] as const) now[k] = damp(now[k], want[k], rate, dt)
      frame.mesh.visible = held > 0.05
      if (frame.mesh.visible) frame.around(now.x, now.y, now.w, now.h, Math.min(now.r, now.w / 2, now.h / 2))

      if (!root.visible) return
      hang(root.position, x, y, NEAR)
      const u = perPixel(NEAR)
      hot = damp(hot, id ? 1 : 0, 13, dt)
      press = damp(press, pointer.down ? 1 : 0, 26, dt)
      root.scale.setScalar(u * shown * (1 - 0.16 * press))
      if (!reduced) spin += dt * (0.55 + 3 * Math.hypot(vx, vy)) * (1 - hot)
      const free = 1 - hot
      inner.rotation.set((1.05 + vy * 0.8) * free, (0.5 * Math.sin(spin) + vx * 0.9) * free, 0)
      outer.rotation.set(0.45 * Math.cos(spin * 0.8) * free, (1.0 + vx * 0.8) * free, 0)
      inner.scale.setScalar((11.5 + 3 * hot) * (1 - held))
      outer.scale.setScalar((16 + 9 * hot) * (1 - held))
      inner.visible = outer.visible = held < 0.95
      // Over the lever, the bead shows which way to pull.
      const pull = id === 'lever' && !get().running && !reduced ? Math.pow(Math.max(0, Math.sin(time * 3.4)), 2) * 9 : 0
      bead.position.y = damp(bead.position.y, -pull, 18, dt)
      bead.scale.setScalar(4.6 - hot - 0.4 * held)
    },
  }
}

/** While the camera flies out of the loading core, a line at the foot of the picture says how to skip it. */
function skipHint() {
  const root = new Group()
  const words = { mouse: lettering({ text: COPY.skip.mouse, face: 'router', wrap: Infinity }), touch: lettering({ text: COPY.skip.touch, face: 'router', wrap: Infinity }) }
  root.add(words.mouse.mesh, words.touch.mesh)
  onHud(root)
  let shown = 0
  return {
    root,
    update(dt: number) {
      const { phase, pointing, reduced } = get()
      shown = damp(shown, phase === 'unlocking' && !reduced ? 1 : 0, 6, dt)
      root.visible = shown > 0.01
      if (!root.visible) return
      const mine = words[pointing]
      const em = Math.min(17, (page.width * 0.9) / mine.width)
      hang(root.position, (page.width - mine.width * em) / 2, Math.min(page.height, window.innerHeight) - 34, NEAR)
      root.scale.setScalar(em * perPixel(NEAR))
      for (const l of [words.mouse, words.touch]) {
        l.mesh.visible = l === mine
        l.turn.value = shown
      }
    },
  }
}

/** Nine steel blades that close over the lens. */
function shutter() {
  const D = 1.2
  const iris = new Iris(9, 1, polish(metal({ color: '#3a3d40', finish: 'straight', scale: 0.9, roughness: 0.4, patina: 0, tarnish: 0.25, edgeInk: '#b08d52', edge: 0.9 })), 0.016)
  onHud(iris.mesh)
  iris.mesh.visible = false
  return {
    mesh: iris.mesh,
    update() {
      const { shut, shift } = director
      iris.mesh.visible = shut > 0.001
      if (!iris.mesh.visible) return
      const u = perPixel(D)
      hang(at, page.width / 2, page.height / 2, D)
      iris.mesh.position.copy(at)
      // Fully open, the blades stand just outside the corners of the picture.
      const reach = Math.hypot(page.width * (1 + Math.abs(shift.x)), page.height * (1 + Math.abs(shift.y))) / 2
      iris.mesh.scale.setScalar(reach * u * 1.04)
      iris.set(1 - shut)
    },
  }
}

export function front() {
  const root = new Group()
  root.matrixAutoUpdate = false
  const bead = cursor()
  const ring = focusRing()
  const blades = shutter()
  const hint = skipHint()
  root.add(bead.root, bead.frame, ring.mesh, blades.mesh, hint.root)
  return {
    root,
    update(dt: number, time: number) {
      turnStudio()
      root.matrix.copy(director.camera.matrixWorld)
      root.matrixWorldNeedsUpdate = true
      blades.update()
      hint.update(dt)
      ring.update(dt)
      bead.update(dt, time)
    },
  }
}

export type Front = ReturnType<typeof front>
