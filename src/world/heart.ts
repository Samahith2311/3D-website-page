import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type MeshPhysicalMaterial,
} from 'three'
import { controls } from '../core/controls'
import { director } from '../core/director'
import { damp, mix, smooth } from '../core/path'
import { DENSITY } from '../core/quality'
import { END_S, HEART_S } from '../core/stations'
import { get } from '../core/store'
import { metal, stock } from '../finish/materials'
import { sheets } from '../finish/textures'
import { meshed, pinion, pitch, wheel } from '../forge/gears'
import { bridge, circle, drillings, slab, window } from '../forge/outline'
import { seeded } from '../forge/rng'
import { plate, put, radial, sweep, turn, weld, type Pt } from '../forge/solid'
import { sound } from '../sound/engine'
import type { Chapter, Plan } from './chapter'
import { fit } from './fit'
import { HEART_TURN } from './layout'

/**
 * The Heart: the movement inside the lamp. A balance wheel with a blued hairspring stands in front of the ember.
 * It hangs still until the lever is pulled. Then the escapement beats, and everything outside follows.
 *
 * Local +Z faces the visitor. The staff of the balance runs along Z through the ember.
 */

const TAU = Math.PI * 2
const RAD = Math.PI / 180
const M = 0.036
/** Radius of the balance, and the depth at which each part sits. */
const R = 1.5
const AT = { plate: -1.2, spring: 0.8, balance: 1, escape: 1.17, bridge: 1.36 } as const

const polar = (r: number, deg: number, from = { x: 0, y: 0 }) => ({ x: from.x + Math.cos(deg * RAD) * r, y: from.y + Math.sin(deg * RAD) * r })
/** The escapement lies on one line: staff, fork, escape wheel. */
const LINE = -40
const FORK = polar(1.2, LINE)
const ESCAPE = polar(2.02, LINE)
/** Wheels behind the ember. Each entry is teeth, pinion teeth, and the direction to the next arbor. */
const mate = (wheelTeeth: number, pinionTeeth: number) => pitch(wheelTeeth, M) + pitch(pinionTeeth, M)
const W4 = polar(mate(54, 12), 172, ESCAPE)
const W3 = polar(mate(64, 12), 165, W4)
const W2 = polar(mate(78, 12), 100, W3)
const W1 = polar(mate(84, 14), 25, W2)
const FOOT = { x: 2.02, y: 1 }
const FOOT2 = { x: 2.5, y: -0.62 }
const COIL = { r0: 0.17, r1: 1.12, turns: 8.25 }
/** The outer end of the hairspring is held by a stud under the bridge. */
const STUD = Math.atan2(FOOT.y, FOOT.x)

const EMBER = 0.5
const DECK = -1.78
const LEVER = { z: 1.3, long: 1.2, rest: -0.34, pulled: 1 }

const parts: Record<string, BufferGeometry> = {}

/** Club teeth, leaning the way the wheel turns. */
function clubs(count: number, root: number, tip: number): Pt[] {
  const step = TAU / count
  const shape = [
    [0.08, 0],
    [0.42, 0],
    [0.62, 0.14],
    [0.8, 0.5],
    [0.9, 0.8],
    [0.93, 0.92],
    [1.02, 1],
    [1.05, 0.88],
    [1, 0.45],
    [1.02, 0.12],
  ] as const
  return Array.from({ length: count }, (_, i) => shape.map(([a, h]): Pt => [Math.cos((i + a) * step) * mix(root, tip, h), Math.sin((i + a) * step) * mix(root, tip, h), 1 - h])).flat()
}

const steps: (() => void)[] = [
  () => {
    const screw = () => turn([[0, 0], [0.04, 0], [0.04, 0.06], [0.082, 0.06], [0.082, 0.17], [0, 0.17]], { segments: 14, chamfer: 0.012 })
    parts.balance = weld([
      turn([[R - 0.17, -0.09], [R, -0.09], [R, 0.09], [R - 0.17, 0.09]], { closed: true, segments: 144, chamfer: 0.028 }),
      ...[0, Math.PI].map((a) => put(plate(bridge([[0, 0, 0.17], [R - 0.12, 0, 0.09]]), [circle(0.07, 20), slab(0.62, 0.09, 0.045, 5).map(([x, y]) => [x + 0.72, y] as const)], { depth: 0.09, bevel: 0.022 }), { r: [0, 0, a] })),
      turn([[0.05, -0.13], [0.17, -0.13], [0.17, 0.13], [0.05, 0.13]], { closed: true, segments: 36, chamfer: 0.02 }),
      ...Array.from({ length: 18 }, (_, i) => screw().applyMatrix4(radial(((i + 0.5) / 18) * TAU, R - 0.01))),
    ])
    parts.staff = weld([
      turn([[0, 0.62], [0.045, 0.66], [0.045, 1.42], [0, 1.44]], { segments: 18 }),
      // The roller, with the pin that takes the push.
      turn([[0.045, 1.1], [0.2, 1.1], [0.2, 1.135], [0.045, 1.135]], { closed: true, segments: 40, chamfer: 0.01 }),
      put(turn([[0, 0], [0.03, 0], [0.03, 0.12], [0, 0.12]], { segments: 12, chamfer: 0.008 }), { p: [Math.cos(LINE * RAD) * 0.165, Math.sin(LINE * RAD) * 0.165, 1.12] }),
    ])
  },
  () => {
    const spiral = Array.from({ length: 760 }, (_, i) => {
      const t = i / 759
      const a = STUD - (1 - t) * COIL.turns * TAU
      const r = mix(COIL.r0, COIL.r1, t)
      return new Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)
    })
    parts.spring = sweep(spiral, slab(0.018, 0.12, 0.004, 1), new Vector3(0, 0, 1))
  },
  () => {
    parts.escape = weld([
      plate(clubs(15, 0.47, 0.685), [circle(0.32, 48)], { depth: 0.06, bevel: 0.012 }),
      plate(circle(0.36, 48), [circle(0.05, 18), ...Array.from({ length: 4 }, (_, i) => window({ r1: 0.12, r2: 0.31, count: 4, index: i, bar: 0.055, round: 0.03 }))], { depth: 0.045, bevel: 0.01 }),
      turn([[0, -1.6], [0.04, -1.6], [0.04, 0.2], [0, 0.22]], { segments: 14 }),
    ])
    parts.fork = weld([
      plate(
        [
          [-0.1, -0.055],
          [0.77, -0.034],
          [0.85, -0.085],
          [1.03, -0.09],
          [1.05, -0.038],
          [0.93, -0.034],
          [0.93, 0.034],
          [1.05, 0.038],
          [1.03, 0.09],
          [0.85, 0.085],
          [0.77, 0.034],
          [-0.1, 0.055],
        ],
        [circle(0.032, 14)],
        { depth: 0.06, bevel: 0.012 },
      ),
      ...[1, -1].map((s) => plate(bridge([[0, 0, 0.1], [-0.2, s * 0.48, 0.055]]), [], { depth: 0.054, bevel: 0.012 })),
      ...[1, -1].map((s) => put(plate(slab(0.17, 0.062, 0.008, 1), [], { depth: 0.09, bevel: 0.01 }), { p: [-0.25, s * 0.45, 0], r: [0, 0, s * -0.68] })),
      turn([[0, -0.07], [0.036, -0.07], [0.036, 0.2], [0, 0.22]], { segments: 14 }),
    ])
  },
  () => {
    const go = (teeth: number, small: number, rim: number, spokes: number) =>
      weld([
        wheel({ teeth, module: M, width: 0.075, bevel: 0.01, bore: 0.05, hub: 0.17, rim, spokes, bar: 0.1, cut: 'watch' }),
        put(pinion({ teeth: small, module: M, width: 0.24, bevel: 0.01, bore: 0.04 }), { p: [0, 0, -0.17] }),
        turn([[0, -0.5], [0.04, -0.5], [0.04, 0.24], [0, 0.26]], { segments: 14 }),
      ])
    parts.w4 = go(54, 12, 0.1, 5)
    parts.w3 = go(64, 12, 0.12, 5)
    parts.w2 = go(78, 14, 0.14, 6)
    parts.w1 = wheel({ teeth: 84, module: M, width: 0.09, bevel: 0.012, bore: 0.06, hub: 0.24, rim: 0.17, spokes: 6, bar: 0.13, cut: 'watch' })
    parts.small = pinion({ teeth: 12, module: M, width: 0.3, bevel: 0.01, bore: 0.04 })
  },
  () => {
    const web = Array.from({ length: 8 }, (_, i) => window({ r1: 1.02, r2: 2.5, count: 8, index: i + 0.5, bar: 0.24, barOuter: 0.34, round: 0.14, arch: 0.42 }))
    parts.back = plate(circle(2.86, 160), [circle(0.62, 64), ...web, ...drillings(40, 2.68, 0.045, 12)], { depth: 0.16, bevel: 0.035 })
    parts.bridge = weld([
      plate(bridge([[0, 0, 0.13], [FOOT.x, FOOT.y, 0.27]]), [circle(0.055, 20), slab(1.2, 0.11, 0.055, 6).map(([x, y]): Pt => {
        const c = Math.cos(STUD)
        const s = Math.sin(STUD)
        return [x * c - y * s + FOOT.x * 0.47, x * s + y * c + FOOT.y * 0.47]
      })], { depth: 0.1, bevel: 0.03 }),
      plate(bridge([[FORK.x, FORK.y, 0.12], [FOOT.x, FOOT.y, 0.2]]), [circle(0.045, 18, FORK.x, FORK.y)], { depth: 0.078, bevel: 0.024 }),
      plate(bridge([[ESCAPE.x, ESCAPE.y, 0.14], [FOOT2.x, FOOT2.y, 0.24]]), [circle(0.05, 18, ESCAPE.x, ESCAPE.y)], { depth: 0.09, bevel: 0.026 }),
      // Stud that holds the outer end of the hairspring.
      put(plate(slab(0.16, 0.12, 0.02, 2), [], { depth: 0.5, bevel: 0.014 }), { p: [Math.cos(STUD) * COIL.r1, Math.sin(STUD) * COIL.r1, -0.32], r: [0, 0, STUD] }),
    ])
    const pillar = (p: { x: number; y: number }) =>
      put(turn([[0, 0], [0.24, 0], [0.24, 0.1], [0.13, 0.16], [0.13, 1.1], [0.18, 1.16], [0.18, 1.3], [0.13, 1.36], [0.13, 2.4], [0.2, 2.46], [0.2, 2.52], [0, 2.52]], { segments: 28, chamfer: 0.02 }), { p: [p.x, p.y, AT.plate] })
    parts.pillars = weld([pillar(FOOT), pillar(FOOT2)])
    const head = () => weld([turn([[0, 0], [0.12, 0], [0.12, 0.06], [0.09, 0.085], [0, 0.085]], { segments: 24, chamfer: 0.012 })])
    parts.heads = weld([FOOT, FOOT2].map((p) => put(head(), { p: [p.x, p.y, AT.bridge + 0.05] })))
    const cap = (p: { x: number; y: number }, r: number) => put(turn([[0.03, 0], [r, 0], [r, 0.045], [r * 0.7, 0.06], [0.04, 0.035], [0, 0.03]], { segments: 28, chamfer: 0.008 }), { p: [p.x, p.y, AT.bridge + 0.045] })
    parts.caps = weld([cap({ x: 0, y: 0 }, 0.095), cap(FORK, 0.08), cap(ESCAPE, 0.095)])
  },
  () => {
    // Four claws carry the ember and meet in front of it, where the staff begins.
    const claw = (a: number) => {
      const path = Array.from({ length: 26 }, (_, i) => {
        const b = -Math.PI / 2 + (i / 25) * Math.PI
        const r = EMBER * 1.24
        const flat = Math.max(0.07, Math.cos(b) * r)
        return new Vector3(Math.cos(a) * flat, Math.sin(a) * flat, Math.sin(b) * r * 1.02)
      })
      return sweep(path, slab(0.07, 0.05, 0.014, 1), new Vector3(Math.cos(a), Math.sin(a), 0.001), (t) => 1.25 - 0.5 * t)
    }
    parts.claws = weld([
      ...Array.from({ length: 4 }, (_, i) => claw(((i + 0.5) / 4) * TAU)),
      turn([[0, 0.56], [0.11, 0.56], [0.13, 0.62], [0.11, 0.7], [0, 0.72]], { segments: 24, chamfer: 0.012 }),
      turn([[0, AT.plate], [0.36, AT.plate], [0.36, AT.plate + 0.12], [0.2, AT.plate + 0.2], [0.14, -0.72], [0.2, -0.64], [0, -0.58]], { segments: 36, chamfer: 0.018 }),
    ])
    parts.ember = new SphereGeometry(EMBER, 48, 32)
  },
  () => {
    // The ledge at the visitor's feet, and the column under the whole movement.
    const edge: Pt[] = []
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI
      edge.push([Math.cos(a) * 3, 0.55 + Math.pow(Math.sin(a), 0.7) * 1.35])
    }
    edge.push([-3, -1.15], [3, -1.15])
    parts.deck = plate(edge, [], { depth: 0.14, bevel: 0.035 })
    parts.rail = sweep(
      Array.from({ length: 61 }, (_, i) => {
        const a = (i / 60) * Math.PI
        return new Vector3(Math.cos(a) * 2.9, 0.55 + Math.pow(Math.sin(a), 0.7) * 1.25, 0.1)
      }),
      circle(0.035, 10),
      new Vector3(0, 0, 1),
    )
    parts.column = turn([[0, -6.3], [1.2, -6.3], [1.2, -6.1], [0.62, -5.8], [0.5, -5.5], [0.42, -3.2], [0.6, -2.95], [0.6, -2.7], [0.3, -2.5], [0, -2.5]], { segments: 48, chamfer: 0.03 })
  },
  () => {
    // Lever: two cheeks with a notched edge, a tapered arm, and the ruby.
    const outline: Pt[] = [[-0.5, 0], [0.62, 0], [0.62, 0.1]]
    const n = 44
    for (let i = 0; i <= n; i++) {
      const a = (16 + (i / n) * 116) * RAD
      const notch = i % 4 === 2 && i > 6 && i < n - 4 ? 0.022 : 0
      outline.push([Math.cos(a) * (0.6 - notch), 0.06 + Math.sin(a) * (0.6 - notch)])
    }
    outline.push([-0.5, 0.1])
    const cheek = () => plate(outline, [circle(0.05, 18, 0, 0.12), circle(0.085, 22, 0.3, 0.24), circle(0.085, 22, -0.2, 0.3), circle(0.07, 20, 0.1, 0.44)], { depth: 0.055, bevel: 0.014 })
    parts.cheeks = weld([
      ...[-0.1, 0.1].map((x) => put(cheek(), { p: [x, 0, 0], r: [0, -Math.PI / 2, 0] })),
      put(plate(slab(0.52, 1.24, 0.1, 5), [], { depth: 0.07, bevel: 0.02 }), { p: [0, 0, 0.02], r: [-Math.PI / 2, 0, 0] }),
      put(turn([[0, -0.17], [0.07, -0.17], [0.07, 0.17], [0, 0.17]], { segments: 20, chamfer: 0.014 }), { p: [0, 0.12, 0], r: [0, Math.PI / 2, 0] }),
    ])
    const L = LEVER.long
    parts.arm = put(
      turn([[0, -0.16], [0.07, -0.16], [0.075, 0.1], [0.046, 0.22], [0.036, L - 0.3], [0.055, L - 0.24], [0.075, L - 0.2], [0.075, L - 0.14], [0.05, L - 0.11], [0, L - 0.1]], { segments: 24, chamfer: 0.01 }),
      { r: [-Math.PI / 2, 0, 0] },
    )
    parts.knob = put(
      turn(Array.from({ length: 19 }, (_, i) => [Math.cos(-Math.PI / 2 + (i / 18) * Math.PI) * 0.165, L + Math.sin(-Math.PI / 2 + (i / 18) * Math.PI) * 0.18] as const), { segments: 36 }),
      { r: [-Math.PI / 2, 0, 0] },
    )
  },
]

/** Winds the hairspring for real: the inner end turns with the balance, the outer end stays on its stud. */
function winding(m: MeshPhysicalMaterial) {
  const turn = { value: 0 }
  const compile = m.onBeforeCompile
  m.onBeforeCompile = (shader, gl) => {
    compile(shader, gl)
    shader.uniforms.uWind = turn
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform float uWind;
        vec2 wound(vec2 p, float r) {
          float a = uWind * (1. - clamp((r - ${COIL.r0.toFixed(3)}) / ${(COIL.r1 - COIL.r0).toFixed(3)}, 0., 1.));
          float c = cos(a), s = sin(a);
          return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
        }`,
      )
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.xy = wound(objectNormal.xy, length(position.xy));')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xy = wound(transformed.xy, length(position.xy));')
  }
  m.customProgramCacheKey = () => 'orrery-hairspring'
  return turn
}

const coal = () =>
  new ShaderMaterial({
    uniforms: { tRock: sheets.rock, uTime: { value: 0 }, uFire: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vP, vN, vV;
      void main() {
        vP = position;
        vec4 v = modelViewMatrix * vec4(position, 1.);
        vN = normalMatrix * normal;
        vV = -v.xyz;
        gl_Position = projectionMatrix * v;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tRock;
      uniform float uTime, uFire;
      varying vec3 vP, vN, vV;
      void main() {
        vec3 n = normalize(vP);
        vec3 w = n * n; w *= w; w /= w.x + w.y + w.z;
        vec2 drift = vec2(uTime * .009, uTime * -.006);
        vec4 a = texture2D(tRock, n.zy * .34 + drift) * w.x + texture2D(tRock, n.xz * .34 + drift) * w.y + texture2D(tRock, n.xy * .34 + drift) * w.z;
        vec4 b = texture2D(tRock, n.zy * .8 - drift * 1.7) * w.x + texture2D(tRock, n.xz * .8 - drift * 1.7) * w.y + texture2D(tRock, n.xy * .8 - drift * 1.7) * w.z;
        // Bright grains with darker seams between them, like the skin of a star.
        float grain = smoothstep(.0, .2, a.b) * (.55 + .45 * smoothstep(0., .22, b.b));
        float edge = pow(1. - clamp(dot(normalize(vN), normalize(vV)), 0., 1.), 1.6);
        vec3 c = mix(vec3(1., .13, .008), vec3(1., .4, .075), grain) * (.9 + 1.9 * grain);
        c = mix(c, vec3(1., .17, .012) * 1.5, edge * .8);
        gl_FragColor = vec4(c * uFire, 1.);
      }
    `,
  })

/** Dust that hangs in the lamplight. */
function motes(count: number) {
  const rng = seeded(17)
  const pos = new Float32Array(count * 3)
  const seed = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, TAU)
    const y = rng.range(-1, 1)
    const flat = Math.sqrt(1 - y * y)
    const r = Math.cbrt(rng.range(0.02, 1)) * 5.4
    pos.set([Math.cos(a) * flat * r, y * r, Math.sin(a) * flat * r], i * 3)
    seed.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('aSeed', new BufferAttribute(seed, 4))
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: 900 }, uFire: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime, uPx, uFire;
      varying vec3 vInk;
      void main() {
        float a = uTime * (.012 + .02 * aSeed.x);
        vec3 p = vec3(position.x * cos(a) - position.z * sin(a), position.y + .25 * sin(uTime * .11 * (1. + aSeed.y) + aSeed.z * 40.), position.x * sin(a) + position.z * cos(a));
        float size = .008 + .012 * aSeed.w;
        vec4 v = modelViewMatrix * vec4(p, 1.);
        float dist = max(-v.z, .01);
        gl_Position = projectionMatrix * v;
        gl_PointSize = clamp(size * uPx / dist, 1., 26.);
        // Specks that come too close to the lens fade, and specks smaller than a pixel grow faint.
        vInk = vec3(1., .62, .3) * uFire * (.15 + .85 * aSeed.w) * 2.1 / (1. + dot(p, p) * .55) * smoothstep(.25, 1.2, dist) * min(1., size * uPx / dist);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vInk;
      void main() {
        vec2 q = gl_PointCoord * 2. - 1.;
        gl_FragColor = vec4(vInk * max(exp(-dot(q, q) * 3.4) - .034, 0.), 1.);
      }
    `,
  })
  const points = new Points(g, m)
  points.frustumCulled = false
  return { mesh: points, uniforms: m.uniforms }
}

/** Sparks thrown when the lever is pulled. Each one is drawn as the short streak it leaves on film. */
function sparkle(count: number) {
  const rng = seeded(91)
  const dir = new Float32Array(count * 3)
  const seed = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, TAU)
    const y = rng.range(-1, 1)
    const flat = Math.sqrt(1 - y * y)
    dir.set([Math.cos(a) * flat, y, Math.sin(a) * flat], i * 3)
    seed.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4)
  }
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('aDir', new InstancedBufferAttribute(dir, 3))
  g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4))
  g.instanceCount = count
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { uSince: { value: -1 }, uPx: { value: 900 } },
    vertexShader: /* glsl */ `
      attribute vec3 aDir;
      attribute vec4 aSeed;
      uniform float uSince, uPx;
      varying vec3 vInk;
      varying vec3 vAt;
      vec3 flight(float t) {
        float speed = 1.2 + 13. * aSeed.y * aSeed.y;
        float r = ${(EMBER * 0.9).toFixed(2)} + speed * (1. - exp(-.95 * t)) / .95;
        float a = (aSeed.z - .5) * 1.6 * t / (1. + .5 * t);
        vec3 p = vec3(aDir.x * cos(a) - aDir.z * sin(a), aDir.y, aDir.x * sin(a) + aDir.z * cos(a)) * r;
        // Hot air lifts them, and the finest ones wander.
        p.y += .22 * t * t * aSeed.z;
        p += .07 * t * vec3(sin(t * 3.1 + aSeed.x * 40.), sin(t * 2.3 + aSeed.w * 40.), cos(t * 2.7 + aSeed.z * 40.));
        return p;
      }
      void main() {
        float t = max(uSince - aSeed.x * aSeed.x * .9, 0.);
        vec4 a = modelViewMatrix * vec4(flight(max(t - .04, 0.)), 1.);
        vec4 b = modelViewMatrix * vec4(flight(t), 1.);
        float dist = max(-b.z, .05);
        float wide = .0055 + .01 * aSeed.w;
        // Never thinner than a pixel. What it gains in width it loses in light.
        float real = wide * uPx / dist;
        wide *= max(1., 1.1 / real);
        vec2 way = b.xy - a.xy;
        float far = length(way);
        way = far > 1e-5 ? way / far : vec2(1., 0.);
        vec2 side = vec2(-way.y, way.x);
        vec4 v = mix(a, b, position.x);
        v.xy += side * position.y * wide + way * (position.x * 2. - 1.) * wide;
        float life = step(.001, t) * exp(-t * (.55 + 1.1 * aSeed.w));
        float heat = exp(-t * 1.1);
        vInk = mix(vec3(1., .2, .015), vec3(1., .56, .17), heat) * life * min(1., real) * (1.2 + 5. * heat) * smoothstep(.3, 1.3, dist);
        vAt = vec3(position.xy, far / wide);
        gl_Position = projectionMatrix * v;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vInk;
      varying vec3 vAt;
      void main() {
        // A capsule: distance to the line between the two ends.
        float x = vAt.x * (vAt.z + 2.) - 1.;
        float over = max(max(-x, x - vAt.z), 0.);
        float d = over * over + vAt.y * vAt.y;
        // The tail has had less time on the film.
        gl_FragColor = vec4(vInk * max(exp(-d * 3.2) - .04, 0.) * mix(.25, 1., vAt.x), 1.);
      }
    `,
  })
  const mesh = new Mesh(g, m)
  mesh.frustumCulled = false
  return { mesh, geometry: g, uniforms: m.uniforms }
}

function assemble(): Chapter {
  const root = new Group()
  root.rotation.y = HEART_TURN
  const gilt = metal({ color: '#d2a052', finish: 'turned', patina: 0.12, tarnish: 0.35, roughness: 0.28, scale: 0.5, grain: 0.14 })
  const wheels = metal({ finish: 'turned', patina: 0.4, tarnish: 0.6, roughness: 0.34, scale: 0.4, grain: 0.16 })
  const barred = metal({ finish: 'straight', patina: 0.25, tarnish: 0.5, roughness: 0.32, scale: 0.5, grain: 0.12 })
  const dark = metal({ color: '#26282a', finish: 'perlage', spot: 0.2, scale: 0.4, roughness: 0.4, patina: 0.05, tarnish: 0.25, grain: 0.05, anisotropy: 0.35, edgeInk: '#b08d52', edge: 0.95 })
  const pale = metal({ color: '#b9bdbd', patina: 0, tarnish: 0.15, roughness: 0.36, scale: 0.8, edgeInk: '#e8ebea' })
  const steel = stock.steel()

  fit(root, parts.back, dark, { p: [0, 0, AT.plate] })
  fit(root, parts.column, stock.lathe(), { p: [0, 0, AT.plate], r: [-Math.PI / 2, 0, 0] })
  const w = {
    w1: fit(root, parts.w1, wheels, { p: [W1.x, W1.y, -0.95] }),
    w2: fit(root, parts.w2, wheels, { p: [W2.x, W2.y, -0.74] }),
    w3: fit(root, parts.w3, wheels, { p: [W3.x, W3.y, -0.52] }),
    w4: fit(root, parts.w4, wheels, { p: [W4.x, W4.y, -0.3] }),
    small: fit(root, parts.small, steel, { p: [ESCAPE.x, ESCAPE.y, -0.3], cast: false }),
  }
  const claws = fit(root, parts.claws, stock.black(), { cast: false })
  claws.castShadow = false
  const ember = coal()
  root.add(new Mesh(parts.ember, ember))

  const balance = new Group()
  root.add(balance)
  fit(balance, parts.balance, gilt, { p: [0, 0, AT.balance] })
  fit(balance, parts.staff, pale, { cast: false })
  const blue = metal({ color: '#2f68c4', patina: 0, tarnish: 0, roughness: 0.2, edge: 0, scale: 1 })
  const wind = winding(blue)
  fit(root, parts.spring, blue, { p: [0, 0, AT.spring], cast: false }).frustumCulled = false
  const escape = fit(root, parts.escape, pale, { p: [ESCAPE.x, ESCAPE.y, AT.escape] })
  const fork = fit(root, parts.fork, pale, { p: [FORK.x, FORK.y, AT.escape], r: [0, 0, (LINE + 180) * RAD] })
  fit(root, parts.bridge, barred, { p: [0, 0, AT.bridge] })
  fit(root, parts.pillars, barred)
  fit(root, parts.heads, stock.blued(), { cast: false })
  fit(root, parts.caps, gilt, { cast: false })
  const floor = metal({ color: '#2a2c2e', finish: 'sunray', scale: 0.4, roughness: 0.42, patina: 0.05, tarnish: 0.3, grain: 0.12, anisotropy: 0.6, edgeInk: '#b08d52', edge: 0.95 })
  fit(root, parts.deck, floor, { p: [0, DECK, 0], r: [Math.PI / 2, 0, 0] })
  fit(root, parts.rail, barred, { p: [0, DECK, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, -1] })

  const stand = new Group()
  stand.position.set(0, DECK + 0.08, LEVER.z)
  root.add(stand)
  fit(stand, parts.cheeks, barred)
  const arm = new Group()
  arm.position.y = 0.12
  stand.add(arm)
  fit(arm, parts.arm, pale)
  const knob = fit(arm, parts.knob, stock.ruby())

  const dust = motes(900)
  const sparks = sparkle(2600)
  root.add(dust.mesh, sparks.mesh)

  controls.part('lever', (centre) => {
    if (get().running || director.s < HEART_S - 0.55 || director.s > HEART_S + 0.4) return 0
    knob.localToWorld(centre.set(0, LEVER.long, 0))
    return 0.3
  })

  let swing = 0
  let phase = 0
  let beat = 0
  let step = 0
  let wheelAt = 0
  let lean = 1
  let leaned = 1
  let started = false

  return {
    root,
    seen: [[15.2, END_S + 1]],
    update(dt, time) {
      const { s, lever, since, flare } = director
      const { running, tier } = get()
      if (running && !started) {
        // The first push.
        swing = 1.6
        phase = 0
      }
      started = running
      swing = damp(swing, running ? 4.3 : 0, running ? 0.8 : 1.1, dt)
      if (swing > 0.004) phase += dt * TAU * 1.1
      // Before the pull, the lever already leans on the spring.
      const angle = swing * Math.sin(phase) + (running ? 0 : lever * 0.5)
      balance.rotation.z = angle
      wind.value = angle

      const beats = Math.floor(phase / Math.PI)
      if (beats !== beat) {
        beat = beats
        if (swing > 0.5) {
          step++
          lean = -lean
          // Heard everywhere the heart can be seen, fainter from far away.
          sound.tick(mix(0.75, 0.2, smooth(HEART_S + 0.4, END_S - 0.6, s)))
        }
      }
      wheelAt = damp(wheelAt, (step * TAU) / 30, 24, dt)
      escape.rotation.z = w.small.rotation.z = wheelAt
      leaned = damp(leaned, lean, 30, dt)
      fork.rotation.z = (LINE + 180) * RAD + leaned * 0.1
      w.w4.rotation.z = meshed(wheelAt, 12, 54, 172 * RAD)
      w.w3.rotation.z = meshed(w.w4.rotation.z, 12, 64, 165 * RAD)
      w.w2.rotation.z = meshed(w.w3.rotation.z, 12, 78, 100 * RAD)
      w.w1.rotation.z = meshed(w.w2.rotation.z, 14, 84, 25 * RAD)

      arm.rotation.x = mix(LEVER.rest, LEVER.pulled, lever)

      const fire = director.ignite * (1 + 0.5 * director.runSpeed + 2.6 * flare)
      ember.uniforms.uTime.value = time % 1000
      ember.uniforms.uFire.value = fire
      // Pixels per world unit at one unit of distance.
      const px = (director.height * director.ratio) / (2 * Math.tan((director.fov * RAD) / 2))
      dust.uniforms.uTime.value = time % 1000
      dust.uniforms.uFire.value = fire
      dust.uniforms.uPx.value = sparks.uniforms.uPx.value = Math.min(px, 2400)
      sparks.uniforms.uSince.value = since
      dust.mesh.visible = s < HEART_S + 0.8
      sparks.mesh.visible = since >= 0 && since < 9
      dust.mesh.geometry.setDrawRange(0, Math.round(900 * DENSITY[tier]))
      sparks.geometry.instanceCount = Math.round(2600 * DENSITY[tier])
    },
  }
}

export const heart: Plan = { steps, assemble }
