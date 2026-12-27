import { Color, DoubleSide, Group, ShaderMaterial, Vector3, type BufferGeometry, type Mesh } from 'three'
import { smooth } from '../core/path'
import { director } from '../core/director'
import { mood } from '../core/moods'
import { get } from '../core/store'
import { filtering, GLASS_LAYER } from './lights'
import { metal, stock } from '../finish/materials'
import { ink } from '../finish/palette'
import { SEEN } from '../finish/seen'
import { sheets } from '../finish/textures'
import { meshed, pinion, pitch, toothing, wheel } from '../forge/gears'
import { circle, drillings, slab, window } from '../forge/outline'
import { plate, put, sweep, turn, weld, type Pose, type Pt } from '../forge/solid'
import type { Chapter, Plan } from './chapter'
import { around, fit, fitMany, upright } from './fit'
import { BASE, MIRROR, ROSE } from './layout'
import { mirrors, Reflection } from './reflection'

/**
 * The Gear Cathedral, inside the base.
 *
 * Its arches are pairs of great wheels that mesh over the nave. Power runs from arch to arch along five arbors:
 *
 *   A 60 -> 72 B 66 -> 66 C 54 -> 78 D 44 -> 24 E 16 -> 72 rose window
 *
 * Every position below is solved from tooth counts, so all teeth really meet.
 */

const M = 0.35
const TAU = Math.PI * 2
const CEILING = BASE.top - 1.2
const FLOOR = BASE.floor + 1.3

interface Arbor {
  y: number
  z: number
}

const apart = (a: number, b: number) => pitch(a, M) + pitch(b, M)
/** Places a neighbour at the right distance, to one side of the nave. */
const beside = (from: Arbor, y: number, distance: number, side: 1 | -1): Arbor => ({ y, z: from.z + side * Math.sqrt(distance ** 2 - (y - from.y) ** 2) })

const A: Arbor = { y: -30.5, z: 10.6 }
const B = beside(A, -29.9, apart(60, 72), -1)
const C = beside(B, -30.8, apart(66, 66), 1)
const D = beside(C, -31.4, apart(54, 78), -1)
/** The floor wheel and the two uprights that turn it. */
const FLOOR_TEETH = 126
const FLOOR_X = 8
/** The last arbor touches both D's wheel and the rose window: the lower crossing of two circles. */
const E: Arbor = (() => {
  const r1 = apart(72, 16)
  const r2 = apart(44, 24)
  const dy = D.y - ROSE.y
  const dz = D.z - ROSE.z
  const d = Math.hypot(dy, dz)
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
  const h = Math.sqrt(r1 * r1 - a * a)
  const uy = dy / d
  const uz = dz / d
  return { y: ROSE.y + uy * a + uz * h, z: ROSE.z + uz * a - uy * h }
})()

/** Direction from one arbor to another, in the plane of a wheel whose axis points along +X. */
const bearing = (a: Arbor, b: Arbor) => Math.atan2(b.y - a.y, -(b.z - a.z))

const ARCHES = [21, 9.5, -2, -12.5] as const

/** Focal length that carries the lamp's image from the mirror to the middle of the rose window. */
const FOCAL = 1 / (1 / MIRROR.length() + 1 / MIRROR.distanceTo(ROSE))

const parts: Record<string, BufferGeometry> = {}

const great = (teeth: number, extra: Partial<Parameters<typeof wheel>[0]> = {}) =>
  wheel({ teeth, module: M, width: 1.7, bevel: 0.075, bore: 0.6, hub: 2.1, rim: 1.35, spokes: 8, bar: 0.85, web: 0.48, arch: 0.5, drilled: teeth / 2, ...extra })

/** Shape of one opening in the rose window. The same outline cuts the tracery and the pane that fills it. */
const petal = (i: number, grow = 0): Pt[] => window({ r1: 3.9 - grow, r2: 7.25 + grow, count: 12, index: i, bar: 0.34 - grow * 2, round: 0.3, arch: 0.55 })
const lancet = (i: number, grow = 0): Pt[] => window({ r1: 7.5 - grow, r2: 10.7 + grow, count: 24, index: i + 0.5, bar: 0.28 - grow * 2, round: 0.22, arch: 0.5 })
const EYE = 10.35

const steps: (() => void)[] = [
  () => (parts.a60 = great(60, { spokes: 6 })),
  () => (parts.b72 = great(72)),
  () => (parts.b66 = great(66, { spokes: 6, twist: 0.42, arch: 0 })),
  () => (parts.c66 = great(66, { spokes: 6, twist: 0.42, arch: 0 })),
  () => (parts.c54 = great(54, { spokes: 6 })),
  () => (parts.d78 = great(78, { spokes: 9 })),
  () => {
    parts.d44 = great(44, { spokes: 5, rim: 1, hub: 1.7 })
    parts.e24 = great(24, { spokes: 4, rim: 0.7, hub: 1.5, bar: 0.6, arch: 0, drilled: 0 })
    parts.e16 = pinion({ teeth: 16, module: M, width: 2.2, bevel: 0.07, bore: 0.5, cut: 'mill' })
  },
  () => {
    const tracery = [...Array.from({ length: 12 }, (_, i) => petal(i)), ...Array.from({ length: 24 }, (_, i) => lancet(i)), ...drillings(24, EYE, 0.36, 20)]
    parts.rose = weld([
      plate(circle(11.45, 160), [circle(3.15, 72), ...tracery], { depth: 0.62, bevel: 0.07 }),
      plate(toothing({ teeth: 72, module: M }), [circle(11.35, 160)], { depth: 1.7, bevel: 0.075 }),
      turn([[3.0, -0.62], [3.7, -0.62], [3.7, 0.62], [3.0, 0.62]], { closed: true, segments: 96, chamfer: 0.12 }),
      turn([[7.28, -0.46], [7.5, -0.46], [7.5, 0.46], [7.28, 0.46]], { closed: true, segments: 120, chamfer: 0.06 }),
    ])
  },
  () => {
    const glass = (outline: Pt[]) => plate(outline, [], { depth: 0.12 })
    parts.petal = glass(petal(0, 0.06))
    parts.lancet = glass(lancet(0, 0.05))
  },
  () => {
    // West wall: black steel, with a round opening for the rose window and tall lancets beside it.
    const half = 25
    const mid = ROSE.y
    // The wall stands in the floor plate, so the round opening never touches its lower edge.
    const outer: Pt[] = [
      [-half, FLOOR - 1.2 - mid],
      [half, FLOOR - 1.2 - mid],
      [half, CEILING - mid],
      [-half, CEILING - mid],
    ]
    const tall = (cx: number, w: number, y0: number, y1: number): Pt[] => {
      const out: Pt[] = [
        [cx - w, y0],
        [cx + w, y0],
      ]
      const spring = y1 - w * 1.9
      for (let i = 0; i <= 10; i++) {
        const t = i / 10
        out.push([cx + w * (1 - Math.pow(t, 2)), spring + (y1 - spring) * t])
      }
      for (let i = 9; i >= 0; i--) {
        const t = i / 10
        out.push([cx - w * (1 - Math.pow(t, 2)), spring + (y1 - spring) * t])
      }
      return out
    }
    const holes = [circle(13.35, 140)]
    for (const s of [-1, 1]) {
      holes.push(tall(s * 17.2, 1.5, -10, 11), tall(s * 21.8, 1.5, -10, 8))
    }
    for (let i = -5; i <= 5; i++) holes.push(tall(i * 4.1, 0.95, 16.2, 22.6))
    parts.wall = plate(outer, holes, { depth: 1.1, bevel: 0.12 })
    parts.wallRing = turn([[13.1, -0.9], [14.2, -0.9], [14.4, -0.5], [14.4, 0.5], [14.2, 0.9], [13.1, 0.9]], { closed: true, segments: 160, chamfer: 0.1 })
  },
  () => {
    const shaft = (length: number, r = 0.56) =>
      turn(
        [
          [0, 0],
          [r * 0.7, 0],
          [r, 0.3],
          [r, length - 0.3],
          [r * 0.7, length],
          [0, length],
        ],
        { segments: 28, chamfer: 0.04 },
      )
    parts.shaft = shaft(1)
    parts.nut = turn([[0.5, -0.5], [1.12, -0.5], [1.12, 0.5], [0.5, 0.5]], { closed: true, segments: 6, chamfer: 0.12 })
    // Hanger: carries an arbor from the ceiling.
    const drop = 12
    const outline: Pt[] = []
    for (let i = 0; i <= 18; i++) {
      const a = Math.PI + (Math.PI * i) / 18
      outline.push([Math.cos(a) * 1.7, Math.sin(a) * 1.7])
    }
    outline.push([2.1, drop * 0.55], [3.6, drop], [-3.6, drop], [-2.1, drop * 0.55])
    parts.hanger = plate(outline, [circle(0.62, 24), [[-1.05, 3], [1.05, 3], [2.1, drop - 1.3], [-2.1, drop - 1.3]]], { depth: 0.7, bevel: 0.08 })
  },
  () => {
    parts.floor = wheel({ teeth: FLOOR_TEETH, module: M, width: 1.4, bevel: 0.075, bore: 1, hub: 4, rim: 1.7, spokes: 12, bar: 1, web: 0.6, tier: 0.5, arch: 0.45, drilled: 42 })
    parts.foot = pinion({ teeth: 20, module: M, width: 2, bevel: 0.07, bore: 0.5, cut: 'mill' })
    parts.high = wheel({ teeth: 36, module: M, width: 1.1, bevel: 0.07, bore: 0.6, hub: 1.6, rim: 0.9, spokes: 5, bar: 0.7, web: 0.5, twist: 0.3 })
    parts.post = turn([[0, 0], [1.4, 0], [1.4, 0.5], [0.52, 0.8], [0.52, CEILING - FLOOR - 0.6], [1.2, CEILING - FLOOR - 0.4], [1.2, CEILING - FLOOR], [0, CEILING - FLOOR]], { segments: 28, chamfer: 0.06 })
  },
  () => {
    // Ladders and rails, sized for a person, so the wheels read as large as they are.
    const L = 36
    const rungs = Array.from({ length: Math.floor(L / 0.42) }, (_, i) => put(turn([[0, -0.36], [0.035, -0.36], [0.035, 0.36], [0, 0.36]], { segments: 6 }), { p: [0, i * 0.42 + 0.3, 0], r: [0, Math.PI / 2, 0] }))
    const rail = slab(0.06, 0.13, 0.015, 1)
    const up = new Vector3(0, 0, 1)
    parts.ladder = weld([
      ...rungs,
      ...[-1, 1].map((s) => sweep([new Vector3(s * 0.38, 0, 0), new Vector3(s * 0.38, L / 2, 0), new Vector3(s * 0.38, L, 0)], rail, up)),
    ])
    parts.baluster = turn([[0, 0], [0.05, 0], [0.05, 1.1], [0, 1.1]], { segments: 6 })
    parts.handrail = turn([[33.04, 1.06], [33.16, 1.06], [33.16, 1.18], [33.04, 1.18]], { closed: true, segments: 160 })
  },
  () => {
    const dish: (readonly [number, number])[] = []
    for (let i = 0; i <= 14; i++) dish.push([(9 * i) / 14, ((9 * i) / 14) ** 2 / (4 * FOCAL)])
    parts.dish = turn([...dish.map(([r, z]) => [r, z] as const)].reverse(), { segments: 96 })
    parts.dishBack = turn([[0, -0.9], [1.6, -0.8], [5, -0.05], [9.2, 0.55], [9.5, 0.6], [9.5, 1.15], [9.1, 1.15], [9.0, 0.76]], { segments: 96, chamfer: 0.05 })
    const yoke = Array.from({ length: 33 }, (_, i) => {
      const a = Math.PI + (Math.PI * i) / 32
      return new Vector3(Math.cos(a) * 10.6, Math.sin(a) * 10.6, 0)
    })
    parts.yoke = weld([
      sweep(yoke, slab(1.1, 0.7, 0.12, 1), new Vector3(0, 0, 1)),
      ...[-1, 1].map((s) => put(turn([[0, -1.1], [0.62, -1.1], [0.62, 1.1], [0, 1.1]], { segments: 20, chamfer: 0.08 }), { p: [s * 10.2, 0, 0], r: [0, Math.PI / 2, 0] })),
    ])
    const p0 = new Vector3(-33, -52.6, 0)
    const p1 = new Vector3(-52, -55, 0)
    const p2 = new Vector3(-62, -52, 0)
    const p3 = new Vector3(MIRROR.x, MIRROR.y - 10.9, 0)
    parts.arm = weld([
      sweep(
        Array.from({ length: 29 }, (_, i) => {
          const t = i / 28
          const u = 1 - t
          return new Vector3().addScaledVector(p0, u ** 3).addScaledVector(p1, 3 * u * u * t).addScaledVector(p2, 3 * u * t * t).addScaledVector(p3, t ** 3)
        }),
        slab(1.5, 2.2, 0.25, 2),
        new Vector3(0, 1, 0.001),
        (t) => 1.25 - 0.55 * t,
      ),
    ])
  },
]

/**
 * Fired enamel in thin panes. It glows when the light behind it points at the eye.
 * Drawn from the key light, the same panes return the colour they let through, which tints the beam and whatever it lands on.
 */
const glass = (color: Color, through: Color) =>
  new ShaderMaterial({
    side: DoubleSide,
    uniforms: { tGrime: sheets.grime, uInk: { value: color }, uPane: { value: through }, uPass: filtering, uLight: { value: 0 }, uSun: { value: MIRROR } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec2 vPart;
      void main() {
        vec4 p = instanceMatrix * vec4(position, 1.);
        vPart = p.xy;
        vec4 w = modelMatrix * p;
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tGrime;
      uniform vec3 uInk, uPane, uSun;
      uniform float uLight, uPass;
      varying vec3 vWorld;
      varying vec2 vPart;
      void main() {
        vec3 ray = normalize(vWorld - cameraPosition);
        float through = max(dot(ray, normalize(uSun - vWorld)), 0.);
        vec4 g = texture2D(tGrime, vPart * .21);
        float fire = .55 + .8 * g.a + .3 * (g.r - .5);
        if (uPass > .5) {
          gl_FragColor = vec4(uPane * fire, 1.);
          return;
        }
        vec3 c = uInk * fire * (.05 + 1.1 * through * through + 2.6 * pow(through, 24.));
        gl_FragColor = vec4(c * uLight, 1.);
      }
    `,
  })

function assemble(): Chapter {
  const root = new Group()
  const brass = metal({ finish: 'turned', patina: 0.55, tarnish: 0.7, roughness: 0.36, scale: 0.1, grain: 0.2 })
  const pale = metal({ color: '#d3b06c', finish: 'sunray', patina: 0.45, tarnish: 0.55, roughness: 0.36, scale: 0.1 })
  const steelWheel = metal({ color: '#3a3d40', finish: 'turned', patina: 0.05, tarnish: 0.35, roughness: 0.38, scale: 0.1, edgeInk: '#b99a62', edge: 0.85 })
  const black = metal({ color: '#1b1d1f', patina: 0.1, tarnish: 0.3, roughness: 0.52, scale: 0.08, edgeInk: '#7a6d55', edge: 0.7 })
  const steel = stock.steel()

  /** A wheel turning about an axis parallel to the nave. */
  const mount = (g: BufferGeometry, m: Parameters<typeof fit>[2], x: number, at: Arbor): Mesh => {
    const seat = new Group()
    seat.position.set(x, at.y, at.z)
    seat.rotation.y = Math.PI / 2
    root.add(seat)
    return fit(seat, g, m)
  }
  const [x1, x2, x3, x4] = ARCHES
  const a60 = mount(parts.a60, steelWheel, x1, A)
  const b72 = mount(parts.b72, brass, x1, B)
  const b66 = mount(parts.b66, pale, x2, B)
  const c66 = mount(parts.c66, brass, x2, C)
  const c54 = mount(parts.c54, steelWheel, x3, C)
  const d78 = mount(parts.d78, brass, x3, D)
  const d44 = mount(parts.d44, pale, x4, D)
  const e24 = mount(parts.e24, steelWheel, x4, E)
  const e16 = mount(parts.e16, brass, ROSE.x, E)
  const rose = mount(parts.rose, brass, ROSE.x, { y: ROSE.y, z: ROSE.z })

  const amber = glass(ink('lamp').multiplyScalar(1.1), new Color(0.3, 0.165, 0.055))
  const green = glass(ink('verdigris').multiplyScalar(1.5), new Color(0.03, 0.17, 0.12))
  const pearl = glass(ink('ivory').multiply(new Color(0.92, 0.72, 0.46)), new Color(0.24, 0.17, 0.09))
  const spin = (n: number, of: number, first = 0): Pose[] => Array.from({ length: n }, (_, i) => ({ r: [0, 0, ((i * (of / n) + first) / of) * TAU] }))
  const quiet = { cast: false, receive: false }
  const panes = [
    fitMany(rose, parts.petal, amber, spin(12, 12), quiet),
    fitMany(rose, parts.lancet, green, spin(12, 24), quiet),
    fitMany(rose, parts.lancet, pearl, spin(12, 24, 1), quiet),
  ]
  for (const p of panes) p.layers.enable(GLASS_LAYER)

  const facing = new Group()
  facing.position.set(ROSE.x - 1.5, ROSE.y, 0)
  facing.rotation.y = Math.PI / 2
  root.add(facing)
  fit(facing, parts.wall, black, { p: [0, 0, -0.6] })
  fit(facing, parts.wallRing, stock.lathe(), { p: [0, 0, -0.4] })

  // Arbors with their hangers and nuts
  const lines: { at: Arbor; from: number; to: number }[] = [
    { at: A, from: x1 - 3, to: x1 + 4.4 },
    { at: B, from: x2 - 3, to: x1 + 3 },
    { at: C, from: x3 - 3, to: x2 + 3 },
    { at: D, from: x4 - 3, to: x3 + 3 },
    { at: E, from: ROSE.x - 0.6, to: x4 + 3 },
  ]
  fitMany(
    root,
    parts.shaft,
    steel,
    lines.map((l): Pose => ({ p: [l.from, l.at.y, l.at.z], r: [0, Math.PI / 2, 0], s: [1, 1, l.to - l.from] })),
  )
  fitMany(root, parts.nut, stock.blued(), lines.flatMap((l): Pose[] => [l.from + 0.9, l.to - 0.9].map((x) => ({ p: [x, l.at.y, l.at.z], r: [0, Math.PI / 2, 0] }))), { cast: false })
  fitMany(
    root,
    parts.hanger,
    black,
    lines.slice(0, 4).flatMap((l): Pose[] =>
      [l.from + 1.9, l.to - 1.9].map((x) => {
        const k = (CEILING - l.at.y) / 12
        return { p: [x, l.at.y, l.at.z], r: [0, Math.PI / 2, 0], s: [1, k, 1] }
      }),
    ),
  )

  // Floor wheel, driven at its rim by two uprights
  const under = upright(root, -48.8)
  under.position.x = FLOOR_X
  const floor = fit(under, parts.floor, brass, { cast: false })
  const posts = [1, -1].map((side) => {
    const g = upright(root, 0)
    g.position.set(FLOOR_X, 0, side * apart(FLOOR_TEETH, 20))
    fit(g, parts.post, steel, { p: [0, 0, FLOOR] })
    const foot = fit(g, parts.foot, brass, { p: [0, 0, -48.8], cast: false })
    const high = fit(g, parts.high, pale, { p: [0, 0, -18.2] })
    // Angles in an upright group run the other way round than world Z.
    return { foot, high, phi: (-side * Math.PI) / 2 }
  })

  // Things at the size of a person
  const spots = [54, 126, 306].flatMap((deg) => around(1, 29.7, FLOOR, deg))
  fitMany(root, parts.ladder, stock.lathe(), spots.map((p): Pose => ({ p: p.p, r: [0, p.r![1] + Math.PI / 2, 0] })), { cast: false })
  fitMany(root, parts.baluster, stock.lathe(), around(120, 33.1, -44.7).map((p): Pose => ({ p: p.p, r: [-Math.PI / 2, 0, 0] })), { cast: false })
  fit(upright(root, -44.7), parts.handrail, stock.lathe(), { cast: false })

  // The mirror outside, between the lamp and the window
  const lamp = MIRROR.clone().negate().normalize()
  const nave = ROSE.clone().sub(MIRROR).normalize()
  const mirror = new Group()
  mirror.position.copy(MIRROR)
  mirror.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), lamp.add(nave).normalize())
  root.add(mirror)
  // Spun silver, ground to focus the lamp on the rose window. From inside the beam the lamp fills the whole face,
  // as it would in a real dish. Once the visitor has passed the window the face is read as flat (uFlat),
  // so it can show the machine itself, with the lantern sliding off the edge.
  const seen = new Reflection()
  const shine = new ShaderMaterial({
    uniforms: { uLight: { value: 0 }, uFlat: { value: 0 }, tGrime: sheets.grime, tSeen: { value: seen.target.texture }, uSeen: { value: seen.matrix } },
    vertexShader: /* glsl */ `
      varying vec3 vP, vWorld;
      void main() {
        vP = position;
        vec4 w = modelMatrix * vec4(position, 1.);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tGrime, tSeen;
      uniform float uLight, uFlat;
      uniform mat4 modelMatrix, uSeen;
      varying vec3 vP, vWorld;
      ${SEEN}
      void main() {
        float d = length(vP.xy);
        float marks = texture2D(tGrime, vec2(d * .19, .37)).b - .5;
        vec4 g = texture2D(tGrime, vP.xy * .1);
        vec2 uneven = vP.xy / max(d, .01) * marks * .0035 + (g.ra - .5) * .0016;
        vec2 slope = -vP.xy * ${(1 / (2 * FOCAL)).toFixed(5)} * (1. - uFlat) + uneven;
        vec3 n = normalize(mat3(modelMatrix) * vec3(slope, 1.));
        vec3 ray = reflect(normalize(vWorld - cameraPosition), n);
        float worn = mix(1., .62, smoothstep(.5, .8, g.r));
        vec3 c = roomSeen(ray) * uLight;
        if (uFlat > 0.) {
          vec4 at = uSeen * vec4(vWorld, 1.);
          // Old silver bends the picture in slow waves. The fine marks only soften it.
          vec2 wave = textureLod(tGrime, vP.xy * .017, 3.).ra - .5;
          c = mix(c, texture2D(tSeen, at.xy / at.w + wave * .012 + uneven * .4).rgb, uFlat);
        }
        // Silver that has tarnished from the rim inward.
        float old = smoothstep(4.5, 9.2, d + (g.b - .5) * 5.);
        c += lampSeen(vWorld, ray) * uLight;
        gl_FragColor = vec4(c * worn * mix(vec3(.96, .93, .86), vec3(.3, .23, .15), old), 1.);
      }
    `,
  })
  fit(mirror, parts.dish, shine, quiet)
  fit(mirror, parts.dishBack, stock.lathe(), { cast: false })
  const yoke = fit(root, parts.yoke, stock.bar(), { p: [MIRROR.x, MIRROR.y, 0], r: [0, Math.PI / 2, 0], cast: false })
  let turnOf = 0
  mirrors.push((gl, scene, camera) => {
    if (!root.parent || !root.visible || shine.uniforms.uFlat.value === 0) return
    // On the slowest machines the picture is renewed every other frame. It stays fixed to the silver in between.
    if (get().tier > 0 || turnOf++ % 2 === 0) seen.draw(gl, scene, camera, mirror, [mirror, yoke])
  })
  fit(root, parts.arm, stock.bar(), { cast: false })

  const step = bearing(D, E)
  return {
    root,
    seen: [
      [-2, 7.4],
      [17.6, 30],
    ],
    update() {
      const c = director.crank
      a60.rotation.z = c * 0.36
      b72.rotation.z = meshed(a60.rotation.z, 60, 72, bearing(A, B))
      b66.rotation.z = b72.rotation.z + 0.1
      c66.rotation.z = meshed(b66.rotation.z, 66, 66, bearing(B, C))
      c54.rotation.z = c66.rotation.z + 0.2
      d78.rotation.z = meshed(c54.rotation.z, 54, 78, bearing(C, D))
      d44.rotation.z = d78.rotation.z
      e24.rotation.z = meshed(d44.rotation.z, 44, 24, step)
      e16.rotation.z = e24.rotation.z
      rose.rotation.z = meshed(e16.rotation.z, 16, 72, bearing(E, { y: ROSE.y, z: ROSE.z }))
      floor.rotation.z = c * 0.12
      for (const p of posts) {
        p.foot.rotation.z = p.high.rotation.z = meshed(floor.rotation.z, FLOOR_TEETH, 20, p.phi)
      }
      const near = smooth(2.2, 3.4, director.s) * (1 - smooth(6.2, 7, director.s))
      const light = director.ignite * mood.lamp
      for (const p of panes) (p.material as ShaderMaterial).uniforms.uLight.value = light * (0.26 + 0.24 * near)
      shine.uniforms.uLight.value = light
      shine.uniforms.uFlat.value = smooth(5.72, 6.02, director.s) * (1 - smooth(7.2, 7.35, director.s))
    },
  }
}

export const cathedral: Plan = { steps, assemble }
