import { Group, Mesh, Quaternion, Vector3 } from 'three'
import { controls } from '../core/controls'
import { bodySize, director } from '../core/director'
import { clamp, damp, mix, smooth } from '../core/path'
import { END_S, HEART_S, stay } from '../core/stations'
import { get, type PlanetId } from '../core/store'
import { metal } from '../finish/materials'
import { slab } from '../forge/outline'
import { plate, put, turn, weld } from '../forge/solid'
import { COPY, PLANETS } from '../page/copy'
import type { Chapter, Plan } from '../world/chapter'
import { centre, place, PLACES } from '../world/layout'
import { orbits } from '../world/orbits'
import { crankHandle, cutCrank } from './crank'
import { onHud, page, perPixel } from './lens'
import { cutLetters, engraving, lettering, veil, type Lettering } from './lettering'
import { cutPlaque, plaque, PLAQUE, type Plaque } from './plaque'
import { polish } from './studio'

/**
 * Titles and lines, hung in the scene beside their subject.
 *
 * Each caption is laid out for the camera of its own station and then left in the world, so the visitor really
 * passes it. A share of the camera's movement is followed, which keeps a line readable for as long as it is lit.
 */

/** Longest line, in em. Seventeen em is about 38 letters. */
const WRAP = 17
/** Keeps these lines short, so they stay clear of the machine. */
const STOPPED = 10.5
const MIRROR = 12
const NAME = { face: 'burin', leading: 1.05 } as const
const BODY = { face: 'router', wrap: WRAP } as const

type Spot = readonly [x: number, y: number]

interface Sizes {
  name: number
  body: number
  small: number
}

/** One line in the stack of a caption. Lengths are page pixels. */
interface Piece {
  /** Space above it, in body em. */
  gap: number
  /** Which size it is set in, and so which one shrinks when it does not fit. */
  size: keyof Sizes
  height(z: Sizes): number
  wide(z: Sizes): number
  place(y: number, z: Sizes): void
  update(dt: number, t: number): void
  hidden?(): boolean
}

interface CaptionSpec {
  /** Station whose camera the caption is laid out for. */
  at: number
  from: number
  to: number
  /** Top left corner, as shares of the page. */
  wide: Spot
  tall: Spot
  /** Distance from the lens. */
  far: number
  follow?: number
  /** Strength of the shade behind the text, on a wide and on a tall page. */
  shade?: Spot
  build(root: Group): Piece[]
  /** 1 while the caption may be seen, for captions that depend on more than scroll. */
  gate?(): number
}

function text(root: Group, l: Lettering, size: keyof Sizes, gap: number, delay = 0): Piece {
  root.add(l.mesh)
  return {
    gap,
    size,
    height: (z) => l.height * z[size],
    wide: (z) => l.width * z[size],
    place(y, z) {
      l.mesh.position.set(0, y, 0)
      l.mesh.scale.setScalar(z[size])
    },
    update(_, t) {
      l.turn.value = clamp((t - delay) / (1 - delay))
      l.mesh.visible = l.turn.value > 0.004
    },
  }
}

/** One plaque, or several side by side. On a tall page they stand under each other. */
function buttons(root: Group, row: readonly Plaque[], gap: number, delay = 0.35): Piece {
  for (const p of row) root.add(p.root)
  const stacked = () => row.length > 1 && page.width < page.visible
  const step = PLAQUE.tall + 0.8
  return {
    gap,
    size: 'small',
    height: (z) => (stacked() ? step * (row.length - 1) + PLAQUE.tall : PLAQUE.tall) * z.small,
    wide: (z) => (stacked() ? Math.max(...row.map((p) => p.width)) : row.reduce((sum, p) => sum + p.width + 0.9, -0.9)) * z.small,
    place(y, z) {
      let x = 0
      row.forEach((p, i) => {
        p.root.position.set(stacked() ? 0 : x, y - (PLAQUE.tall / 2 + (stacked() ? step * i : 0)) * z.small, 0)
        p.root.scale.setScalar(z.small)
        x += (p.width + 0.9) * z.small
      })
    },
    update: (dt, t) => row.forEach((p, i) => p.update(dt, clamp((t - delay - i * 0.1) / (1 - delay - i * 0.1)))),
  }
}

const eye = new Vector3()
const up = new Vector3(0, 1, 0)
const q = new Quaternion()

class Caption {
  readonly root = new Group()
  private readonly reveal: { v: number }
  private readonly pieces: Piece[]
  private readonly shade = veil(1)
  private readonly home = new Vector3()
  private readonly offset = new Vector3()
  private readonly facing = new Quaternion()
  private stamp = -1
  private margin = 0
  private scale = 1
  private shown = 0
  private dark = 0
  private readonly spec: CaptionSpec

  constructor(spec: CaptionSpec) {
    this.spec = spec
    this.reveal = director.reveal(spec.from, spec.to)
    this.root.add(this.shade.mesh)
    this.pieces = spec.build(this.root)
    this.root.visible = false
  }

  /** Works out size and place from the camera of the caption's own station. */
  layout() {
    const { at, wide, tall, far: d } = this.spec
    const h = page.height
    const w = page.width
    const still = director.still(at, w / h)
    const t = still.tall
    const small = Math.min(w, page.visible)
    const z: Sizes = {
      name: mix(clamp(page.visible * 0.077, Math.min(40, w * 0.047), 92), clamp(w * 0.118, 34, 66), t),
      body: mix(bodySize(page.visible), clamp(small * 0.0455, 16.5, 22), t),
      small: mix(clamp(page.visible * 0.0205, 16, 23), 17, t),
    }
    // A caption never runs off the page. It moves inward first, and only then gets smaller.
    const pieces = this.pieces.filter((p) => !p.hidden?.())
    const end = w - page.right - 18
    const margin = Math.max(page.left + 22, Math.min(w * mix(wide[0], tall[0], t), end - Math.max(...pieces.map((p) => p.wide(z)))))
    this.margin = margin
    for (const p of pieces) z[p.size] *= Math.min(1, (end - margin) / p.wide(z))

    let y = 0
    let first = true
    for (const p of pieces) {
      if (!first) y -= p.gap * z.body
      p.place(y, z)
      y -= p.height(z)
      first = false
    }
    const tallness = -y
    let top = page.visible * mix(wide[1], tall[1], t)
    // Instruments keep the bottom of the page to themselves. The astrolabe on the right is the taller one.
    top = Math.min(top, page.visible - page.bottom - mix(clamp(page.visible * 0.15, margin > w / 2 ? 142 : 114, 170), 96, t) - tallness)

    const u = (2 * d * still.half) / h
    this.scale = u
    this.offset.set((margin - (w / 2) * (1 + still.shift[0])) * u, ((h / 2) * (1 - still.shift[1]) - top) * u, -d)
    this.facing.copy(still.quaternion)
    this.home.copy(this.offset).applyQuaternion(still.quaternion).add(still.eye)
    this.root.scale.setScalar(u)

    const pad = z.body * 6.5
    const across = Math.max(z.body * WRAP, z.name * 5)
    this.shade.mesh.position.set(across / 2 - pad * 0.2, -tallness / 2, -z.body * 1.5)
    this.shade.mesh.scale.set(across / 2 + pad, tallness / 2 + pad, 1)
    const [a, b] = this.spec.shade ?? [0.5, 0.5]
    this.dark = mix(a, b, t)
  }

  update(dt: number) {
    const { s, camera, open } = director
    const { atlas } = get()
    const near = s > this.spec.from - 0.5 && s < this.spec.to + 0.5
    const gate = this.spec.gate ? this.spec.gate() : 1
    const want = this.reveal.v * gate * (1 - smooth(0, 0.35, open.t))
    this.shown = near ? damp(this.shown, atlas ? 0 : want, 14, dt) : 0
    this.root.visible = near && this.shown > 0.003
    if (!this.root.visible) {
      for (const p of this.pieces) p.update(dt, 0)
      return
    }
    if (this.stamp !== page.stamp) {
      this.stamp = page.stamp
      this.layout()
    }
    // Between the place in the world and the place in the picture.
    const follow = this.spec.follow ?? 0.45
    eye.copy(this.offset).applyQuaternion(camera.quaternion).add(camera.position)
    this.root.position.lerpVectors(this.home, eye, follow)
    this.hold()
    this.root.quaternion.copy(q.copy(this.facing).slerp(camera.quaternion, follow))
    this.root.scale.setScalar(this.scale)
    this.shade.raise(this.dark * smooth(0, 0.8, this.shown))
    for (const p of this.pieces) p.update(dt, this.shown)
  }

  /** A line that drifts left past its place is held back more and more, so it never leaves the page while it is lit. */
  private hold() {
    if (this.margin > page.width / 2) return
    const { camera, shift } = director
    const at = this.root.position.sub(camera.position).applyQuaternion(q.copy(camera.quaternion).invert())
    if (at.z < -0.1) {
      const u = perPixel(-at.z)
      const middle = (page.width / 2) * (1 + shift.x)
      const x = at.x / u + middle
      const edge = this.margin * 0.4
      const give = this.margin - edge
      if (x < this.margin) at.x = (edge + give * Math.exp((x - this.margin) / give) - middle) * u
    }
    at.applyQuaternion(camera.quaternion).add(camera.position)
  }

  relayout() {
    this.stamp = -1
  }
}

const planetSpec = (id: PlanetId): CaptionSpec => {
  const [a, b] = stay(id)
  return {
    at: (a + b) / 2,
    from: a + 0.02,
    // Gone before the next planet stands behind the words, or before the last one passes in front of them.
    to: b - (id === 'remnant' ? 0.5 : 0.3),
    wide: [0.06, 0.33],
    tall: [0.06, 0.62],
    far: place(id).radius * 5.2,
    // At the last planet the visitor turns toward the words, which would push them off the page.
    follow: id === 'remnant' ? 0.75 : 0.45,
    shade: [0.62, 0.62],
    build(root) {
      const p = plaque(`open:${id}`, ['Open'])
      return [
        text(root, lettering({ text: PLANETS[id].name, ...NAME }), 'name', 0),
        text(root, lettering({ text: PLANETS[id].line, ...BODY }), 'body', 1.35, 0.12),
        buttons(root, [p], 1.5),
      ]
    },
  }
}

/** The maker's plate: when this visitor started the machine. It is stamped the moment the lever is pulled. */
function datePlate(root: Group): Piece & { stamp(when: Date): void } {
  const group = new Group()
  root.add(group)
  let wide = 1
  const HIGH = 3.6
  return {
    gap: 1.4,
    size: 'small',
    hidden: () => !group.children.length,
    height: (z) => HIGH * z.small,
    wide: (z) => wide * z.small,
    place(y, z) {
      group.position.set(0, y - (HIGH / 2) * z.small, 0)
      group.scale.setScalar(z.small)
    },
    update(_, t) {
      const k = clamp((t - 0.2) / 0.8)
      group.visible = k > 0.004
      group.rotation.x = (1 - k) * -1.5
    },
    stamp(when) {
      for (const c of group.children) if (c instanceof Mesh) c.geometry.dispose()
      group.clear()
      const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(when)
      const hour = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(when)
      const a = engraving({ text: COPY.finale.since, face: 'router' })
      const b = engraving({ text: `${day}, ${hour}`, face: 'burin' })
      wide = cutLetters({ text: `${day}, ${hour}`, face: 'burin' }).width * 1.18 + 2.6
      const at = (loop: ReturnType<typeof slab>) => loop.map(([x, y]) => [x + wide / 2, y] as const)
      const screws = [0.62, wide - 0.62].map((x) => put(turn([[0, 0], [0.2, 0], [0.2, 0.06], [0.12, 0.12], [0, 0.13]], { segments: 20, chamfer: 0.02 }), { p: [x, 0, 0.12] }))
      group.add(
        new Mesh(weld([plate(at(slab(wide, HIGH, 0.4, 6)), [], { depth: 0.24, bevel: 0.06 }), ...screws]), polish(metal({ color: '#d2a052', finish: 'straight', scale: 0.3, patina: 0.1, tarnish: 0.35, roughness: 0.36, grain: 0.06, anisotropy: 0.4, edge: 0.9 }))),
      )
      a.position.set(1.3, HIGH / 2 - 0.62, 0.1)
      a.scale.setScalar(0.92)
      b.position.set(1.3, HIGH / 2 - 1.86, 0.1)
      b.scale.setScalar(1.18)
      group.add(a, b)
      onHud(group)
    },
  }
}

const specs = () => {
  const start = plaque('halt', [COPY.finale.stop])
  const back = plaque('again', [COPY.finale.back])
  let since: ReturnType<typeof datePlate>
  const list: CaptionSpec[] = [
    {
      at: 0,
      from: -0.42,
      // Gone before the great ring and the astrolabe come up behind it.
      to: 0.14,
      wide: [0.735, 0.58],
      tall: [0.06, 0.66],
      far: 60,
      shade: [0.3, 0.3],
      build(root) {
        const crank = crankHandle()
        const words = {
          mouse: lettering({ text: COPY.hint.mouse, ...BODY }),
          touch: lettering({ text: COPY.hint.touch, ...BODY }),
        }
        root.add(crank.root, words.mouse.mesh, words.touch.mesh)
        return [
          text(root, lettering({ text: COPY.arrival, ...BODY, wrap: 13.5 }), 'body', 0),
          {
            gap: 1.8,
            size: 'body',
            height: (z) => 3 * z.body,
            wide: (z) => (3.5 + Math.max(words.mouse.width, words.touch.width)) * z.body,
            place(y, z) {
              crank.root.position.set(1.15 * z.body, y - 1.5 * z.body, 0)
              crank.root.scale.setScalar(z.body * 1.35)
              for (const w of [words.mouse, words.touch]) {
                w.mesh.position.set(3.5 * z.body, y - 1.5 * z.body + (w.cap / 2) * z.body, 0)
                w.mesh.scale.setScalar(z.body)
              }
            },
            update(dt, t) {
              const k = clamp((t - 0.25) / 0.75)
              crank.update(dt, k)
              const { pointing } = get()
              for (const id of ['mouse', 'touch'] as const) {
                const w = words[id]
                w.turn.value = Math.min(k, damp(w.turn.value, pointing === id ? 1 : 0, 8, dt))
                w.mesh.visible = w.turn.value > 0.004
              }
            },
          },
        ]
      },
    },
    {
      at: 1.35,
      from: 0.86,
      to: 1.52,
      // Low on the left, where nothing passes behind it.
      wide: [0.06, 0.62],
      tall: [0.06, 0.72],
      far: 60,
      follow: 0.9,
      shade: [0.3, 0.3],
      build: (root) => [text(root, lettering({ text: COPY.stopped, ...BODY, wrap: STOPPED }), 'body', 0)],
    },
    {
      at: 3.75,
      from: 3.3,
      to: 4.3,
      wide: [0.06, 0.34],
      tall: [0.06, 0.7],
      far: 22,
      shade: [0.72, 0.86],
      build: (root) => [
        text(root, lettering({ text: COPY.cathedral.name, ...NAME }), 'name', 0),
        text(root, lettering({ text: COPY.cathedral.line, ...BODY }), 'body', 1.35, 0.12),
      ],
    },
    {
      at: 6.85,
      from: 6.6,
      to: 6.94,
      wide: [0.06, 0.17],
      tall: [0.06, 0.72],
      far: 40,
      follow: 0.9,
      shade: [0.3, 0.6],
      build: (root) => [text(root, lettering({ text: COPY.cathedral.mirror, ...BODY, wrap: MIRROR }), 'body', 0)],
    },
    ...PLACES.map((p) => planetSpec(p.id)),
    {
      at: HEART_S,
      from: 16.72,
      to: HEART_S + 0.2,
      wide: [0.06, 0.34],
      tall: [0.06, 0.74],
      far: 4,
      shade: [0.6, 0.6],
      gate: () => (get().running ? 0 : 1),
      build: (root) => [
        text(root, lettering({ text: COPY.heart.name, ...NAME }), 'name', 0),
        text(root, lettering({ text: COPY.heart.line, ...BODY }), 'body', 1.35, 0.12),
      ],
    },
    {
      at: END_S,
      from: 19.75,
      to: END_S + 9,
      wide: [0.06, 0.5],
      tall: [0.06, 0.58],
      far: 60,
      shade: [0.35, 0.8],
      gate: () => (get().running ? 1 : 0),
      build(root) {
        since = datePlate(root)
        return [
          text(root, lettering({ text: COPY.finale.name, ...NAME }), 'name', 0),
          text(root, lettering({ text: COPY.finale.line, ...BODY }), 'body', 1.3, 0.12),
          since,
          buttons(root, [back, start], 1.5, 0.3),
        ]
      },
    },
  ]
  return { list, stamp: (when: Date) => since.stamp(when) }
}

const steps: (() => void)[] = [
  ...[COPY.cathedral.name, COPY.heart.name, COPY.finale.name, ...PLACES.map((p) => PLANETS[p.id].name)].map((t) => () => void cutLetters({ text: t, ...NAME })),
  () => void cutLetters({ text: COPY.arrival, ...BODY, wrap: 13.5 }),
  () => void cutLetters({ text: COPY.stopped, ...BODY, wrap: STOPPED }),
  () => void cutLetters({ text: COPY.cathedral.mirror, ...BODY, wrap: MIRROR }),
  ...[COPY.cathedral.line, COPY.heart.line, COPY.finale.line, COPY.hint.mouse, COPY.hint.touch, ...PLACES.map((p) => PLANETS[p.id].line)].map(
    (t) => () => void cutLetters({ text: t, ...BODY }),
  ),
  () => void cutPlaque([COPY.finale.stop]),
  () => void cutPlaque([COPY.finale.back]),
  () => void cutPlaque(['Open']),
  cutCrank,
]

function assemble(): Chapter {
  const root = new Group()
  const { list, stamp } = specs()
  const captions = list.map((s) => new Caption(s))
  for (const c of captions) root.add(c.root)
  onHud(root)
  const finale = captions[captions.length - 1]

  // The whole planet can be pressed, not only its plaque.
  for (const p of PLACES) {
    const [a, b] = stay(p.id)
    const middle = centre(p)
    controls.part(`globe:${p.id}`, (at) => {
      const { s, open } = director
      if (get().atlas || get().phase !== 'live' || s < a || s > b) return 0
      at.copy(middle).applyAxisAngle(up, orbits[p.id])
      return p.radius * (1.08 + 0.5 * open.t)
    })
  }

  let stamped = false
  return {
    root,
    seen: [[-0.6, END_S + 1]],
    update(dt) {
      const { running } = get()
      if (running && !stamped && director.since > 2.2) {
        stamped = true
        stamp(new Date(Date.now() - director.since * 1000))
        finale.relayout()
      } else if (!running) stamped = false
      for (const c of captions) c.update(dt)
    },
  }
}

export const captions: Plan = { steps, assemble }
