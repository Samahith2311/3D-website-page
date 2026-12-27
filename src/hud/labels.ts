import { CylinderGeometry, Group, Mesh, SphereGeometry, Vector3, type BufferGeometry, type Object3D } from 'three'
import { director } from '../core/director'
import { clamp, mix, smooth } from '../core/path'
import type { PlanetId } from '../core/store'
import { enamel, metal } from '../finish/materials'
import { PLANETS } from '../page/copy'
import { anchors } from '../world/planet'
import { hang, onHud, page, perPixel } from './lens'
import { cutLetters, lettering, veil, type Lettering } from './lettering'
import { cutPlaque, plaque } from './plaque'
import { polish } from './studio'

/**
 * Names for the parts of an open planet, tied to them with brass rods.
 * They stand left and right of the planet, or hang below it in two columns on a narrow page.
 */

interface Place {
  /** Which side of the planet, and how far down the page. */
  side: 'left' | 'right'
  y: number
}

const L = (y: number): Place => ({ side: 'left', y })
const R = (y: number): Place => ({ side: 'right', y })

/** In the order of the copy. Chosen so that no two rods cross. */
const PLACES: Record<PlanetId, readonly Place[]> = {
  cinder: [R(0.5), L(0.3), L(0.62), R(0.2)],
  rime: [R(0.17), R(0.44), L(0.4), L(0.68)],
  fathom: [L(0.5), R(0.66), L(0.2), R(0.27)],
  carillon: [R(0.62), R(0.32), L(0.52), L(0.2)],
  remnant: [R(0.52), L(0.58), R(0.2), L(0.24)],
}

const NOTE_WRAP = 12.5
/** Space between a name and its note, in heights of the name. */
const GAP = 0.62
const nameSpec = (text: string, align: 'left' | 'right') => ({ text, face: 'burin', align }) as const
const noteSpec = (text: string, align: 'left' | 'right') => ({ text, face: 'router', align, wrap: NOTE_WRAP, leading: 1.36 }) as const

const IDS = Object.keys(PLACES) as PlanetId[]

export const labelSteps: (() => void)[] = [
  ...IDS.map((id) => () => {
    PLANETS[id].parts.forEach((p, i) => {
      for (const align of new Set(['left', PLACES[id][i].side === 'left' ? 'right' : 'left'] as const)) {
        cutLetters(nameSpec(p.name, align))
        cutLetters(noteSpec(p.note, align))
      }
    })
  }),
  () => void cutPlaque(['Close']),
]

const from = new Vector3()
const to = new Vector3()
const way = new Vector3()
const up = new Vector3(0, 1, 0)

/** A thin brass rod between two points in front of the lens. `grow` draws it from the first end. */
function lay(rod: Mesh, a: Vector3, b: Vector3, thick: number, grow: number) {
  way.subVectors(b, a)
  const long = way.length() * grow
  rod.visible = grow > 0.002 && long > 1e-4
  if (!rod.visible) return
  way.normalize()
  rod.quaternion.setFromUnitVectors(up, way)
  rod.position.copy(a).addScaledVector(way, long / 2)
  rod.scale.set(thick, long, thick)
}

interface Lettered {
  name: Lettering
  note: Lettering
}

interface Label {
  set: Record<'left' | 'right', Lettered | null>
  bead: Mesh
  rods: [Mesh, Mesh]
  shade: ReturnType<typeof veil>
  anchor: Object3D
  place: Place
}

const point = new Vector3()

/** Page position of a point in the scene, in pixels. */
function project(o: Object3D, out: { x: number; y: number }) {
  o.getWorldPosition(point).project(director.camera)
  out.x = ((point.x + 1) / 2) * page.width
  out.y = ((1 - point.y) / 2) * page.height
}

export function labels() {
  const root = new Group()
  const rod: BufferGeometry = new CylinderGeometry(1, 1, 1, 8, 1)
  const brass = polish(metal({ color: '#dcb066', patina: 0, tarnish: 0.1, roughness: 0.3, scale: 1 }), 1.3)
  const ivory = polish(enamel({ rim: 0, glow: 0.4, scale: 1 }))
  const ball: BufferGeometry = new SphereGeometry(1, 16, 12)

  const sets = IDS.map((id) => {
    const group = new Group()
    root.add(group)
    const list = PLANETS[id].parts.map((p, i): Label => {
      const place = PLACES[id][i]
      const make = (align: 'left' | 'right') => {
        const name = lettering({ ...nameSpec(p.name, align), glow: 0.5 })
        const note = lettering({ ...noteSpec(p.note, align), glow: 0.7 })
        group.add(name.mesh, note.mesh)
        return { name, note }
      }
      const shade = veil(0.66)
      const rods: [Mesh, Mesh] = [new Mesh(rod, brass), new Mesh(rod, brass)]
      const bead = new Mesh(ball, ivory)
      group.add(shade.mesh, bead, ...rods)
      return {
        // Labels are always set to the left when they hang below.
        set: { left: place.side === 'left' ? make('right') : null, right: make('left') },
        bead,
        rods,
        shade,
        anchor: anchors[id][i],
        place,
      }
    })
    const close = plaque(`open:${id}`, ['Close'])
    group.add(close.root)
    return { id, group, list, close }
  })
  onHud(root)

  const at = { x: 0, y: 0 }

  return {
    root,
    update(dt: number) {
      const { open } = director
      for (const { id, group, list, close } of sets) {
        const t = open.id === id ? open.t : 0
        group.visible = t > 0.02
        if (!group.visible) {
          close.update(dt, 0)
          continue
        }
        const { width, visible } = page
        const below = page.below > 0
        const u = perPixel()
        const name = below ? clamp(width * 0.05, 18, 26) : clamp(visible * 0.031, 22, 36)
        const note = below ? clamp(width * 0.0385, 15, 18) : clamp(visible * 0.0196, 15, 23)
        const reach = Math.min(width * 0.25, visible * 0.46)
        const thick = 0.9 * u
        const high = (l: Lettered) => l.name.cap * name + name * GAP + l.note.height * note
        const row = Math.max(...list.map((l) => high(l.set.right!))) + 19

        list.forEach((l, i) => {
          const grow = smooth(0.42 + i * 0.05, 0.78 + i * 0.05, t)
          const turn = smooth(0.62 + i * 0.05, 0.96, t)
          const left = !below && l.place.side === 'left'
          const use = left ? l.set.left! : l.set.right!
          const idle = left ? l.set.right : l.set.left
          if (idle) idle.name.mesh.visible = idle.note.mesh.visible = false

          const tallness = high(use)
          const wide = Math.max(use.name.width * name, use.note.width * note)
          const mate = list.find((o) => o !== l && o.place.side === l.place.side)!
          const upper = mate.place.y > l.place.y
          // Column and row on the page: `x` is the edge that faces the rod.
          let x: number
          let y: number
          let railX: number
          let railY: number
          if (below) {
            const down = upper ? 0 : 1
            x = page.left + width * (l.place.side === 'left' ? 0.075 : 0.54)
            y = visible - page.bottom - 96 - (2 - down) * row
            // Rods climb in the gutter, side by side.
            railX = x - 9 - down * 5
            railY = visible - page.bottom - 112 - 2 * row
          } else {
            const middle = width / 2
            x = left ? Math.max(middle - reach - 26, page.left + 14 + wide) : Math.min(middle + reach + 26, width - page.right - 14 - wide)
            // On a short page they close up, to stay clear of the horn, the astrolabe and each other.
            const lowest = (o: Label) => Math.min(visible * o.place.y, visible - page.bottom - (left ? 118 : 146) - high(o.set[left ? 'left' : 'right']!))
            y = upper ? Math.min(lowest(l), lowest(mate) - tallness - 14) : lowest(l)
            railX = left ? x + 26 : x - 26
            railY = y + (use.name.cap * name) / 2
          }

          for (const [w, size, down] of [
            [use.name, name, 0],
            [use.note, note, use.name.cap * name + name * GAP],
          ] as const) {
            hang(w.mesh.position, x, y + down)
            w.mesh.scale.setScalar(size * u)
            w.turn.value = turn
            w.mesh.visible = turn > 0.004
          }

          hang(l.shade.mesh.position, x + (left ? -wide / 2 : wide / 2), y + tallness / 2)
          l.shade.mesh.position.z -= 0.1
          l.shade.mesh.scale.set((wide / 2 + 96) * u, (tallness / 2 + 78) * u, 1)
          l.shade.raise(turn)

          project(l.anchor, at)
          hang(from, at.x, at.y)
          hang(to, railX, railY)
          l.bead.position.copy(from)
          l.bead.scale.setScalar(3.4 * u * smooth(0.3, 0.55, t))
          // The rod leaves the part first, then bends toward its label.
          lay(l.rods[0], from, to, thick, clamp(grow / 0.8))
          from.copy(to)
          hang(to, below ? railX : left ? x + 7 : x - 7, below ? y + use.name.cap * name * 0.5 : railY)
          lay(l.rods[1], from, to, thick, clamp((grow - 0.8) / 0.2))
        })

        const em = mix(clamp(visible * 0.0205, 16, 23), 17, page.below)
        hang(close.root.position, width / 2 - (close.width * em) / 2, visible - page.bottom - (below ? 48 : 58))
        close.root.scale.setScalar(em * u)
        close.update(dt, smooth(0.55, 0.9, t))
      }
    },
  }
}
