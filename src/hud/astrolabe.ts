import { Group, InstancedMesh, Matrix4, Mesh, Vector3, type BufferGeometry } from 'three'
import { controls } from '../core/controls'
import { director } from '../core/director'
import { clamp, damp, mix, smooth, Spring } from '../core/path'
import { END_S, STOPS } from '../core/stations'
import { get } from '../core/store'
import { metal } from '../finish/materials'
import { bridge, circle, foil, slab } from '../forge/outline'
import { plate, put, sweep, turn, weld, type Pt } from '../forge/solid'
import { hang, onHud, page, perPixel } from './lens'
import { cutLetters, lettering, veil, type Lettering } from './lettering'
import { ruby } from './plaque'
import { polish } from './studio'

/**
 * The astrolabe: a map of the journey that hangs in the lower right corner.
 *
 * The rule points at the chapter the visitor is in. The pierced star map turns with the machine.
 * Pressed, it swings up beside the picture and shows a name next to every ruby.
 *
 * The engraved circles are a real projection of the sky for 48 degrees north. Radius 1 is the outer rim.
 */

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const N = STOPS.length

/** Chapters run down the left side of the rim, where there is room for their names. */
const angleOf = (i: number) => (112 + (i / (N - 1)) * 136) * RAD
/** Left end of the rim at the height of a chapter. Names line up along it. */
const rimAt = (i: number) => -Math.sqrt(1 - (0.925 * Math.sin(angleOf(i))) ** 2)

/** Where the rule points for a scroll position. */
function bearing(s: number): number {
  let i = 0
  while (i < N - 1 && s > STOPS[i + 1].s) i++
  if (i === N - 1) return angleOf(N - 1) + clamp((s - STOPS[N - 1].s) / (END_S - STOPS[N - 1].s)) * 16 * RAD
  const t = clamp((s - STOPS[i].s) / (STOPS[i + 1].s - STOPS[i].s))
  return mix(angleOf(i), angleOf(i + 1), t)
}

const PLATE_R = 0.8
const LATITUDE = 48 * RAD
const TILT = 23.44 * RAD
const EQUATOR = PLATE_R * Math.tan((Math.PI / 2 - TILT) / 2)
const CANCER = EQUATOR * Math.tan((Math.PI / 2 - TILT) / 2)

/** A fine raised circle, cut off where it leaves the plate. */
function engraved(cx: number, cy: number, r: number, wire = 0.006): BufferGeometry[] {
  const n = Math.max(24, Math.round(r * 110))
  const runs: Vector3[][] = [[]]
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU - Math.PI / 2
    const p = new Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0)
    if (Math.hypot(p.x, p.y) < PLATE_R - 0.012) runs[runs.length - 1].push(p)
    else if (runs[runs.length - 1].length) runs.push([])
  }
  return runs.filter((run) => run.length > 2).map((run) => sweep(run, circle(wire, 5), new Vector3(0, 0, 1)))
}

const parts: Record<string, BufferGeometry> = {}
const LABEL = 'Chapters'
const nameSpec = (text: string) => ({ text, face: 'router', align: 'right' }) as const

export const astrolabeSteps: (() => void)[] = [
  () => {
    const ticks = Array.from({ length: 72 }, (_, i) => {
      const long = i % 6 === 0
      return put(plate(slab(long ? 0.075 : 0.042, 0.009, 0.003, 1), [], { depth: 0.02, bevel: 0 }), {
        p: [Math.cos((i / 72) * TAU) * (long ? 0.87 : 0.853), Math.sin((i / 72) * TAU) * (long ? 0.87 : 0.853), 0.078],
        r: [0, 0, (i / 72) * TAU],
      })
    })
    parts.ticks = weld(ticks)
    parts.limb = weld([
      turn([[0.79, -0.09], [0.985, -0.09], [1, -0.06], [1, 0.05], [0.985, 0.075], [0.825, 0.075], [0.79, 0.04]], { closed: true, segments: 144, chamfer: 0.012 }),
      // The throne and the shackle it hangs from.
      plate(bridge([[-0.24, 0.985, 0.045], [0.24, 0.985, 0.045], [0, 1.14, 0.1]], 28), [foil(3, 0.075, 0, 1.125, Math.PI / 2, 8), circle(0.024, 12, -0.15, 1.02), circle(0.024, 12, 0.15, 1.02)], { depth: 0.09, bevel: 0.018 }),
      put(turn([[0.085, -0.018], [0.122, -0.018], [0.122, 0.018], [0.085, 0.018]], { closed: true, segments: 40, chamfer: 0.014 }), { p: [0, 1.325, 0.01], r: [0, 0.5, 0] }),
    ])
  },
  () => {
    parts.back = turn([[0, -0.07], [0.8, -0.07], [0.8, -0.02], [0, -0.02]], { segments: 96 })
    const sin = Math.sin(LATITUDE)
    const cos = Math.cos(LATITUDE)
    const heights = [0, 12, 24, 36, 48, 60, 72].map((deg) => {
      const under = sin + Math.sin(deg * RAD)
      return engraved(0, (EQUATOR * cos) / under, (EQUATOR * Math.cos(deg * RAD)) / under)
    })
    parts.lines = weld([...heights.flat(), ...engraved(0, 0, EQUATOR), ...engraved(0, 0, CANCER), ...[0, 90].map((deg) => put(plate(slab(1.56, 0.009, 0.003, 1), [], { depth: 0.012, bevel: 0 }), { r: [0, 0, deg * RAD] }))])
    parts.lines.translate(0, 0, -0.018)
  },
  () => {
    // The star map: an outer ring, the path of the sun, and thorns whose tips mark the bright stars.
    const middle = (PLATE_R - CANCER) / 2
    const sun = (PLATE_R + CANCER) / 2
    const thorn = (x: number, y: number, deg: number, long: number, bend: number) => {
      const path = Array.from({ length: 12 }, (_, i) => {
        const t = i / 11
        const a = deg * RAD + bend * t * t
        return new Vector3(x + Math.cos(a) * long * t, y + Math.sin(a) * long * t, 0)
      })
      return sweep(path, slab(0.05, 0.034, 0.008, 1), new Vector3(0, 0, 1), (t) => 1 - 0.86 * t)
    }
    const onSun = (deg: number, inward: number, long: number, bend: number) => {
      const r = sun - 0.05 + (inward > 0 ? 0 : 0.02)
      return thorn(Math.cos(deg * RAD) * r, middle + Math.sin(deg * RAD) * r, inward > 0 ? deg + 180 : deg, long, bend)
    }
    const onRim = (deg: number, long: number, bend: number) => thorn(Math.cos(deg * RAD) * 0.74, Math.sin(deg * RAD) * 0.74, deg + 180, long, bend)
    parts.rete = weld([
      plate(circle(0.775, 120), [circle(0.725, 110)], { depth: 0.034, bevel: 0.008 }),
      plate(circle(sun - 0.012, 110, 0, middle), [circle(sun - 0.062, 100, 0, middle)], { depth: 0.03, bevel: 0.008 }),
      plate(slab(1.5, 0.036, 0.01, 2), [], { depth: 0.026, bevel: 0.006 }),
      plate(circle(0.12, 40), [circle(0.05, 20)], { depth: 0.034, bevel: 0.008 }),
      put(plate(slab(0.036, 0.62, 0.01, 2), [], { depth: 0.026, bevel: 0.006 }), { p: [0, -0.4, 0] }),
      onRim(212, 0.3, 0.9),
      onRim(240, 0.22, -0.8),
      onRim(302, 0.26, 0.9),
      onRim(330, 0.3, -0.7),
      onSun(20, 1, 0.24, 0.9),
      onSun(58, 1, 0.3, -0.8),
      onSun(122, 1, 0.26, 0.8),
      onSun(160, 1, 0.3, -0.9),
      onSun(200, 1, 0.2, 0.7),
    ])
  },
  () => {
    // The rule, with a slot along its middle and a point that reaches the rim.
    const arm: Pt[] = [
      [0.1, 0.05], [0.7, 0.036], [0.79, 0.05], [0.9, 0.004], [0.9, -0.004], [0.79, -0.05], [0.7, -0.036], [0.1, -0.05],
      [-0.1, -0.05], [-0.42, -0.04], [-0.52, -0.075], [-0.6, 0], [-0.52, 0.075], [-0.42, 0.04], [-0.1, 0.05],
    ]
    parts.rule = weld([
      plate(arm, [slab(0.44, 0.022, 0.011, 4).map(([x, y]): Pt => [x + 0.42, y])], { depth: 0.036, bevel: 0.01 }),
      plate(circle(0.115, 40), [circle(0.03, 12)], { depth: 0.05, bevel: 0.012 }),
      turn([[0.062, 0.02], [0.098, 0.02], [0.09, 0.055], [0.062, 0.062]], { closed: true, segments: 32, chamfer: 0.008 }),
    ])
    parts.collar = turn([[0.036, 0], [0.062, 0], [0.056, 0.026], [0.036, 0.03]], { closed: true, segments: 24, chamfer: 0.006 })
  },
  ...STOPS.map((s) => () => void cutLetters(nameSpec(s.name))),
  () => void cutLetters(nameSpec(LABEL)),
]

export function astrolabe() {
  const root = new Group()
  const dial = new Group()
  root.add(dial)
  const shade = veil(0.86)
  shade.mesh.position.set(-0.35, 0, -0.5)
  shade.mesh.scale.set(2.5, 1.95, 1)
  root.add(shade.mesh)

  const brass = polish(metal({ finish: 'turned', scale: 1.1, patina: 0.2, tarnish: 0.5, roughness: 0.32, grain: 0.1, anisotropy: 0.4 }))
  const bright = polish(metal({ color: '#dcb066', finish: 'straight', scale: 1.1, patina: 0.04, tarnish: 0.25, roughness: 0.27, grain: 0.06, anisotropy: 0.4 }))
  const dark = polish(metal({ color: '#1b1d1f', finish: 'sunray', scale: 0.9, roughness: 0.44, patina: 0, tarnish: 0.2, grain: 0.1 }))
  const wire = polish(metal({ color: '#a8803f', scale: 1, patina: 0.1, tarnish: 0.4, roughness: 0.4 }))
  const ink = polish(metal({ color: '#17181a', roughness: 0.6, patina: 0, tarnish: 0, edge: 0 }))
  dial.add(new Mesh(parts.limb, brass), new Mesh(parts.ticks, ink), new Mesh(parts.back, dark), new Mesh(parts.lines, wire))
  const rete = new Mesh(parts.rete, brass)
  rete.position.z = 0.03
  const rule = new Mesh(parts.rule, bright)
  rule.position.z = 0.115
  dial.add(rete, rule)
  const pin = ruby()
  pin.position.z = 0.16
  pin.scale.setScalar(0.064)
  dial.add(pin)

  const m = new Matrix4()
  const collars = new InstancedMesh(parts.collar, bright, N)
  dial.add(collars)
  const stones = STOPS.map((_, i) => {
    const a = angleOf(i)
    collars.setMatrixAt(i, m.makeTranslation(Math.cos(a) * 0.925, Math.sin(a) * 0.925, 0.07))
    const stone = ruby()
    stone.position.set(Math.cos(a) * 0.925, Math.sin(a) * 0.925, 0.08)
    dial.add(stone)
    return stone
  })
  collars.computeBoundingSphere()

  const names: Lettering[] = STOPS.map((s) => lettering(nameSpec(s.name)))
  for (const l of names) root.add(l.mesh)
  const hint = lettering(nameSpec(LABEL))
  root.add(hint.mesh)
  onHud(root)

  let open = 0
  let rise = 0
  let hot = 0
  let em = 20
  let radius = 50
  const warm = STOPS.map(() => 0)
  const swing = new Spring(0, 5)
  const tip = { x: 0, y: 0 }
  let lastCrank = director.crank
  let map = 0

  const usable = () => get().phase === 'live' && rise > 0.8
  controls.part('atlas', (c) => {
    if (!usable()) return 0
    root.getWorldPosition(c)
    return root.scale.x
  })
  STOPS.forEach((s, i) => {
    /** From the far side of the ruby to the far end of the name, in pixels. */
    const reach = () => names[i].width * em + 16 + 26 + (Math.cos(angleOf(i)) * 0.925 - rimAt(i)) * radius
    controls.part(
      `go:${s.id}`,
      (c) => {
        if (!usable() || open < 0.7) return 0
        const a = angleOf(i)
        const wide = reach() / radius
        root.localToWorld(c.set(Math.cos(a) * 0.925 + 16 / radius - wide / 2, Math.sin(a) * 0.925, 0.08))
        return (wide / 2) * root.scale.x
      },
      () => reach() / 44,
    )
  })

  return {
    root,
    update(dt: number) {
      const { atlas, phase, hot: at, focus, stop, reduced } = get()
      const { pointer } = director
      rise = damp(rise, phase === 'live' ? 1 : 0, 2.6, dt)
      root.visible = rise > 0.01
      if (!root.visible) return
      open = reduced ? (atlas ? 1 : 0) : damp(open, atlas ? 1 : 0, atlas ? 5 : 6.5, dt)
      if (Math.abs(open - (atlas ? 1 : 0)) < 0.0005) open = atlas ? 1 : 0
      const k = open * open * (3 - 2 * open)
      const { width, visible, tall, right, bottom } = page

      // Resting place and size, then the open one. The longest name sets how much room is needed.
      const small = mix(clamp(visible * 0.062, 46, 72), 39, tall)
      const edge = mix(30, 18, tall)
      em = mix(clamp(visible * 0.0285, 20, 34), 19, tall)
      const longest = Math.max(...names.map((n) => n.width)) * em
      const big = mix(Math.min(visible * 0.33, width * 0.23), Math.min(visible * 0.3, width * 0.56), tall)
      const x1 = Math.max(width - right - big * 1.12 - edge * 1.5, 20 + longest + 26 + big)
      radius = mix(small, big, k)
      const x = mix(width - right - edge - small, x1, k)
      const y = mix(visible - bottom - edge - small, visible * 0.5, k) + (1 - rise) * (small * 3)
      const u = perPixel()
      hang(root.position, x, y)
      root.scale.setScalar(radius * u)

      // It hangs from a ring, so it swings when the visitor moves and leans toward the pointer.
      const pointed = at === 'atlas' || focus === 'atlas'
      hot = damp(hot, pointed && !atlas ? 1 : 0, 10, dt)
      const still = reduced ? 0 : 1
      swing.step(clamp(-director.speed * 0.22, -0.4, 0.4) * still * (1 - 0.7 * k), dt)
      tip.x = damp(tip.x, (pointed || atlas ? pointer.y * 0.16 + 0.05 : 0) * still, 6, dt)
      tip.y = damp(tip.y, (pointed || atlas ? pointer.x * 0.16 : 0) * still, 6, dt)
      dial.rotation.set(-tip.x, tip.y, swing.x)
      dial.scale.setScalar(1 + hot * 0.06 - (pointed && pointer.down ? 0.05 : 0))

      map += (director.crank - lastCrank) * 0.16
      lastCrank = director.crank
      rete.rotation.z = -map
      rule.rotation.z = bearing(director.s)
      pin.material.emissiveIntensity = 0.35 + hot * 1.2
      shade.raise(k)

      const shown = smooth(0.35, 1, open)
      STOPS.forEach((s, i) => {
        const here = stop === s.id
        const lit = at === `go:${s.id}` || focus === `go:${s.id}`
        warm[i] = damp(warm[i], lit ? 1 : 0, 12, dt)
        const stone = stones[i]
        stone.scale.setScalar(0.036 * (1 + 0.35 * warm[i] + (here ? 0.25 : 0)))
        stone.material.emissiveIntensity = (here ? 0.9 : 0.22) + warm[i] * 1.2
        const l = names[i]
        const a = angleOf(i)
        const size = em / radius
        l.turn.value = clamp(shown * 1.5 - (i / N) * 0.5)
        l.mesh.visible = l.turn.value > 0.004
        l.glow.value = (here ? 0.95 : 0.5) + warm[i] * 0.45
        l.mesh.position.set(rimAt(i) - (16 + 6 * warm[i]) / radius, Math.sin(a) * 0.925 + (l.cap / 2) * size, 0.08)
        l.mesh.scale.setScalar(size)
      })

      // What it is, for a visitor who points at it.
      hint.turn.value = clamp(hot * 1.1 * (1 - k * 4))
      hint.mesh.visible = hint.turn.value > 0.01
      const size = mix(clamp(visible * 0.0205, 16, 22), 16, tall) / radius
      hint.mesh.position.set(-1 - 14 / radius, (hint.cap / 2) * size, 0.05)
      hint.mesh.scale.setScalar(size)
    },
  }
}
