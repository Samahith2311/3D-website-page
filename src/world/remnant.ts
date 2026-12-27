import { BufferAttribute, Group, Matrix4, Mesh, Quaternion, SphereGeometry, Vector3, type BufferGeometry } from 'three'
import { clamp, smooth } from '../core/path'
import { director } from '../core/director'
import { END_S, LOAD_START } from '../core/stations'
import { enamel, metal, stock } from '../finish/materials'
import { wheel } from '../forge/gears'
import { circle, slab } from '../forge/outline'
import { seeded } from '../forge/rng'
import { cell, inset, seat, unroll, wrap } from '../forge/sphere'
import { plate, put, sweep, turn, weld } from '../forge/solid'
import type { Chapter, Plan } from './chapter'
import { fit, fitMany } from './fit'
import { place } from './layout'
import { anchor, stand } from './planet'

/**
 * Remnant: a painted globe that broke when its mainspring snapped.
 * Every shard is a real piece of one sphere, so the coastlines still meet across the cracks.
 */

const R = place('remnant').radius
const TAU = Math.PI * 2
const COUNT = 32
const CHIPS = 150
const parts: Record<string, BufferGeometry> = {}

/** Where the spring came through: up, to the left, toward the visitor. */
const WOUND = new Vector3(-0.42, 0.5, 0.76).normalize()

interface Shard {
  dir: Vector3
  /** How far it was thrown, and how it lies now. */
  thrown: number
  spin: Quaternion
}
const shards: Shard[] = []

const steps: (() => void)[] = [
  () => {
    const rng = seeded(77)
    const points = Array.from({ length: COUNT }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / COUNT
      const a = i * 2.39996
      const r = Math.sqrt(1 - y * y)
      return new Vector3(Math.cos(a) * r + rng.range(-0.2, 0.2), y + rng.range(-0.2, 0.2), Math.sin(a) * r + rng.range(-0.2, 0.2)).normalize()
    })
    for (const dir of points) {
      const near = dir.angleTo(WOUND)
      const thrown = near < 0.5 ? rng.range(1.5, 2.3) : near < 0.95 ? rng.range(0.42, 0.85) : near < 1.35 ? rng.range(0.1, 0.22) : rng.range(0.0, 0.05)
      const axis = new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize()
      shards.push({ dir, thrown, spin: new Quaternion().setFromAxisAngle(axis, thrown * rng.range(0.25, 0.5)) })
    }
  },
  ...Array.from({ length: 4 }, (_, part) => () => {
    const points = shards.map((s) => s.dir)
    for (let i = part; i < COUNT; i += 4) {
      const frame = seat(points[i])
      const r = R * 0.95
      const k = i * 1.7
      const outline = unroll(inset(cell(points, i), 0.014), frame, r, {
        along: 9,
        ragged: (side, t) => 0.016 * Math.sin(t * 9 + k + side) + 0.011 * Math.sin(t * 23 + k * 2.1) + 0.006 * Math.sin(t * 47 + side * 3),
      })
      const g = wrap(plate(outline, [], { depth: 0.15, bevel: 0.03 }), r, 0.34)
      // The inside was never painted: bare brass.
      const pos = g.getAttribute('position')
      const nor = g.getAttribute('normal')
      const wear = g.getAttribute('aWear')
      for (let v = 0; v < pos.count; v++) if (nor.getX(v) * pos.getX(v) + nor.getY(v) * pos.getY(v) + nor.getZ(v) * pos.getZ(v) < 0) wear.setX(v, 1)
      g.applyMatrix4(frame)
      parts[`shard${i}`] = g
    }
  }),
  () => {
    const up = new Vector3(0, 1, 0)
    const ribbon = slab(0.034, 0.66, 0.008, 1)
    const inner = Array.from({ length: 150 }, (_, i) => {
      const a = (i / 149) * 2.9 * TAU
      const r = 0.24 + 0.115 * (a / TAU)
      return new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)
    })
    // The loose end: it lashed outward through the shell and stayed there.
    const outer = Array.from({ length: 170 }, (_, i) => {
      const t = i / 169
      const a = 2.35 + t * 2.15 * TAU
      const r = 0.78 + 1.35 * Math.pow(t, 0.8) + 1.5 * smooth(0.62, 1, t)
      const y = -0.1 + 1.55 * smooth(0.45, 1, t) + 0.05 * Math.sin(t * 40)
      return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    })
    parts.spring = weld([sweep(inner, ribbon, up), sweep(outer, ribbon, up, (t) => 1 - 0.25 * smooth(0.96, 1, t))])
    const bent = Array.from({ length: 40 }, (_, i) => {
      const y = -R - 0.1 + (i / 39) * (2 * R + 1.1)
      const k = smooth(0.4, 2.6, y)
      return new Vector3(0.62 * k * k + 0.05 * Math.sin(y * 2), y, -0.34 * k)
    })
    parts.arbor = weld([
      sweep(bent, circle(0.115, 18), new Vector3(0, 0, 1)),
      put(turn([[0.1, -0.12], [0.3, -0.12], [0.34, -0.04], [0.34, 0.04], [0.3, 0.12], [0.1, 0.12]], { closed: true, segments: 32, chamfer: 0.02 }), { p: [0, 0.46, 0], r: [-Math.PI / 2, 0, 0] }),
      put(turn([[0.1, -0.12], [0.3, -0.12], [0.34, -0.04], [0.34, 0.04], [0.3, 0.12], [0.1, 0.12]], { closed: true, segments: 32, chamfer: 0.02 }), { p: [0, -0.46, 0], r: [-Math.PI / 2, 0, 0] }),
    ])
    parts.great = wheel({ teeth: 54, module: 0.056, width: 0.16, bevel: 0.018, bore: 0.12, hub: 0.4, rim: 0.22, spokes: 6, bar: 0.16, cut: 'watch' })
    parts.rod = turn([[0, 0], [0.026, 0], [0.026, 1], [0, 1]], { segments: 8 })
  },
  () => {
    const flake = (a: number, b: number, c: number) => plate([[0, 0], [a, 0.02], [b, c]], [], { depth: 0.03, bevel: 0.008 })
    parts.chip = flake(0.17, 0.05, 0.14)
    parts.chip2 = flake(0.11, 0.09, 0.1)
  },
]

function assemble(): Chapter {
  const { root, near, far, pose } = stand('remnant')
  const paint = enamel({ map: 0.105, mapInk: '#3f7a6c', rim: 1, crackle: 0.65, mottle: 0.3, scale: 0.24, roughness: 0.34 })
  const plain = enamel({ rim: 1, crackle: 0, mottle: 0.3, scale: 0.5 })
  const temper = metal({ color: '#7f97bd', patina: 0, tarnish: 0.25, roughness: 0.3, scale: 0.5, edge: 0.6, edgeInk: '#d5deea', finish: 'plain' })
  // A flat ribbon mirrors the dark room. Letting it take some light directly keeps its blue visible.
  temper.metalness = 0.55
  const brass = metal({ patina: 0.55, tarnish: 0.6, roughness: 0.34, scale: 0.34 })

  const globe = new Group()
  globe.rotation.set(0.08, 0, 0.1)
  near.add(globe)
  const pieces = shards.map((_, i) => fit(globe, parts[`shard${i}`], paint))
  fit(globe, parts.spring, temper)
  fit(globe, parts.arbor, stock.steel())
  const wheelAt = new Group()
  wheelAt.rotation.x = -Math.PI / 2
  wheelAt.position.y = -1.15
  globe.add(wheelAt)
  fit(wheelAt, parts.great, stock.wheel())
  const rods = fitMany(globe, parts.rod, brass, shards.map(() => new Matrix4()), { cast: false })

  const rng = seeded(5)
  const chips = Array.from({ length: CHIPS }, () => {
    const out = 2.2 + Math.pow(rng.next(), 1.6) * 4.6
    return {
      at: WOUND.clone()
        .multiplyScalar(out)
        .add(new Vector3(rng.range(-1, 1), rng.range(-0.75, 0.75), rng.range(-1, 1)).multiplyScalar(0.5 + out * 0.42)),
      axis: new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize(),
      rate: rng.range(0.1, 0.5) * rng.sign(),
      turn: rng.range(0, TAU),
      size: rng.range(0.3, 1.15),
    }
  })
  const blank = Array.from({ length: CHIPS / 2 }, () => new Matrix4())
  const dust = [fitMany(near, parts.chip, plain, blank, { cast: false }), fitMany(near, parts.chip2, plain, blank, { cast: false })]
  for (const d of dust) d.frustumCulled = false

  // The stand-in is a bare sphere, so it needs wear marks of its own.
  const whole = new SphereGeometry(R * 0.98, 24, 16)
  whole.setAttribute('aWear', new BufferAttribute(new Float32Array(whole.getAttribute('position').count * 2), 2))
  far.add(new Mesh(whole, enamel({ map: 0.105, mapInk: '#3f7a6c', rim: 0, scale: 0.24 })))

  const shellAt = anchor('remnant', near, 0, 0, 0)
  anchor('remnant', globe, -0.98, 0.35, 1.05)
  anchor('remnant', globe, 0.45, R + 0.75, -0.28)
  const dustAt = anchor('remnant', near, 0, 0, 0)

  // The label for the shell points at the outermost whole piece on the right.
  const right = shards.reduce((best, s, i) => (s.dir.x + s.dir.z * 0.5 > shards[best].dir.x + shards[best].dir.z * 0.5 ? i : best), 0)
  const m = new Matrix4()
  const q = new Quaternion()
  const p = new Vector3()
  const a = new Vector3()
  const s = new Vector3()
  const Z = new Vector3(0, 0, 1)
  let shown = -1
  let drift = 0

  return {
    root,
    seen: [[LOAD_START, END_S + 1]],
    update(dt) {
      const k = pose()
      if (!near.visible) return
      if (k !== shown) {
        shown = k
        pieces.forEach((mesh, i) => {
          const { dir, thrown, spin } = shards[i]
          const out = thrown + k * (1.15 + thrown * 0.25)
          mesh.quaternion.copy(spin)
          // Turn each piece about its own middle, not about the globe's.
          const middle = p.copy(dir).multiplyScalar(R * 0.95)
          mesh.position.copy(middle).sub(a.copy(middle).applyQuaternion(spin)).addScaledVector(dir, out)
          a.copy(dir).multiplyScalar(R * 0.94 + out)
          p.set(0, clamp(a.y * 0.4, -0.9, 0.9), 0)
          s.subVectors(a, p)
          m.compose(p, q.setFromUnitVectors(Z, a.copy(s).normalize()), new Vector3(1, 1, s.length()))
          rods.setMatrixAt(i, m)
        })
        rods.instanceMatrix.needsUpdate = true
        shellAt.position.copy(shards[right].dir).multiplyScalar(R + shards[right].thrown + k * 1.2).applyEuler(globe.rotation)
      }
      drift += dt * (0.05 + Math.min(1, Math.abs(director.speed)) * 0.25 + director.runSpeed * 0.4)
      chips.forEach((c, i) => {
        const sway = drift * 0.35 * c.rate * 4
        p.copy(c.at)
        p.x += Math.sin(sway + c.turn) * 0.22
        p.y += Math.sin(sway * 0.8 + c.turn * 2) * 0.16
        p.addScaledVector(WOUND, k * 0.7)
        q.setFromAxisAngle(c.axis, c.turn + drift * c.rate * 3)
        m.compose(p, q, s.setScalar(c.size))
        dust[i % 2].setMatrixAt(i >> 1, m)
      })
      for (const d of dust) d.instanceMatrix.needsUpdate = true
      dustAt.position.copy(chips[3].at).addScaledVector(WOUND, k * 0.7)
    },
  }
}

export const remnant: Plan = { steps, assemble }
