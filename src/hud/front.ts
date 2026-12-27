import { BufferAttribute, BufferGeometry, Group, Mesh, Vector3 } from 'three'
import { controls } from '../core/controls'
import { director } from '../core/director'
import { clamp, damp } from '../core/path'
import { get } from '../core/store'
import { enamel, metal, stock } from '../finish/materials'
import { Iris } from '../forge/iris'
import { turn } from '../forge/solid'
import { hang, onHud, page, perPixel } from './lens'
import { polish, turnStudio } from './studio'

/**
 * What stays closest to the lens: the cursor, the ring that shows keyboard focus, and the iris that closes between
 * distant chapters. These exist from the first frame, while everything else is still being built.
 */

const NEAR = 3
const at = new Vector3()

/** A ruby bead in two gimbal rings. The rings lie flat around anything that can be pressed. */
function cursor() {
  const root = new Group()
  const hoop = (r: number) => turn([[1 - r, -r / 2], [1, -r / 2], [1, r / 2], [1 - r, r / 2]], { closed: true, segments: 64, chamfer: r * 0.3 })
  const bead = new Mesh(turn(Array.from({ length: 13 }, (_, i) => [Math.cos(-Math.PI / 2 + (i / 12) * Math.PI), Math.sin(-Math.PI / 2 + (i / 12) * Math.PI)] as const), { segments: 24 }), polish(stock.ruby().clone()))
  bead.material.emissiveIntensity = 0.7
  const inner = new Mesh(hoop(0.13), polish(enamel({ glow: 0.4, rim: 0, scale: 1 })))
  const outer = new Mesh(hoop(0.1), polish(metal({ color: '#dcb066', patina: 0, tarnish: 0.1, roughness: 0.25, scale: 1 })))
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
  return {
    root,
    update(dt: number, time: number) {
      const { pointing, hot: id, reduced } = get()
      const { pointer } = director
      const on = pointing === 'mouse' && pointer.seen
      document.documentElement.classList.toggle('bead', on)
      shown = damp(shown, on ? 1 : 0, 16, dt)
      root.visible = shown > 0.02
      const x = ((pointer.x + 1) / 2) * window.innerWidth
      const y = ((1 - pointer.y) / 2) * window.innerHeight
      vx = damp(vx, clamp((x - px) / Math.max(dt, 0.004) / 1400, -1, 1), 9, dt)
      vy = damp(vy, clamp((y - py) / Math.max(dt, 0.004) / 1400, -1, 1), 9, dt)
      px = x
      py = y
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
      inner.scale.setScalar(11.5 + 3 * hot)
      outer.scale.setScalar(16 + 9 * hot)
      // Over the lever, the bead shows which way to pull.
      const pull = id === 'lever' && !get().running && !reduced ? Math.pow(Math.max(0, Math.sin(time * 3.4)), 2) * 9 : 0
      bead.position.y = damp(bead.position.y, -pull, 18, dt)
      bead.scale.setScalar(4.6 - 1 * hot)
    },
  }
}

const AROUND = 96
const SECTION = 6

/** An ivory ring that hugs whichever control has keyboard focus. */
function focusRing() {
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
  const mesh = onHud(new Mesh(g, polish(enamel({ glow: 0.9, rim: 0, scale: 0.05 }))))
  mesh.frustumCulled = false
  mesh.visible = false
  let w0 = 0
  let h0 = 0
  let r0 = -1
  let shown = 0

  /** Bends the ring into a rounded rectangle. Sizes are page pixels. */
  const bend = (w: number, h: number, r: number) => {
    if (Math.abs(w - w0) < 0.4 && Math.abs(h - h0) < 0.4 && r === r0) return
    w0 = w
    h0 = h
    r0 = r
    const thick = 1.5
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
  }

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
      bend(w, h, round ? Math.min(w, h) / 2 : 12)
      hang(mesh.position, box!.x + box!.width / 2, box!.y + box!.height / 2, NEAR)
      mesh.scale.setScalar(perPixel(NEAR))
    },
  }
}

/** Nine steel blades that close over the lens. */
function shutter() {
  const D = 1.2
  const iris = new Iris(9, 1, polish(metal({ color: '#232527', finish: 'straight', scale: 0.9, roughness: 0.4, patina: 0, tarnish: 0.25, edgeInk: '#b08d52', edge: 0.9 })), 0.016)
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
  root.add(bead.root, ring.mesh, blades.mesh)
  return {
    root,
    update(dt: number, time: number) {
      turnStudio()
      root.matrix.copy(director.camera.matrixWorld)
      root.matrixWorldNeedsUpdate = true
      blades.update()
      ring.update(dt)
      bead.update(dt, time)
    },
  }
}

export type Front = ReturnType<typeof front>
