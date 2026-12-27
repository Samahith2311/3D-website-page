import { Color, DoubleSide, Group, Matrix4, Quaternion, ShaderMaterial, Vector3, type BufferGeometry } from 'three'
import { damp, smooth } from '../core/path'
import { director } from '../core/director'
import { END_S, HEART_S, LOAD_START } from '../core/stations'
import { get } from '../core/store'
import { metal, stock } from '../finish/materials'
import { sheets } from '../finish/textures'
import { slab } from '../forge/outline'
import { Mold, sweep, turn, weld, type Pt } from '../forge/solid'
import type { Chapter, Plan } from './chapter'
import { fit, fitMany, upright } from './fit'
import { hush } from './lights'
import { GLOBE_R, HEART_TURN } from './layout'

/**
 * The lamp globe: twelve pierced gores with horn panes behind the tracery.
 * Two gores slide aside to let the visitor in. When the machine runs, all twelve open like a flower.
 */

const R = GLOBE_R
const COUNT = 12
const RAD = Math.PI / 180
const HALF = 14.1
const TOP = 73
const HINGE = new Vector3(Math.sin((90 - TOP) * RAD) * R, -Math.cos((90 - TOP) * RAD) * R, 0)

/** A point on the globe. Longitude is measured from +X. */
const on = (lon: number, lat: number, r = R) =>
  new Vector3(Math.cos(lat * RAD) * Math.cos(lon * RAD) * r, Math.sin(lat * RAD) * r, Math.cos(lat * RAD) * Math.sin(lon * RAD) * r)

/** A bar that follows the globe, with its depth along the radius. */
function rail(points: Vector3[], section: readonly Pt[]): BufferGeometry {
  // The section's Y axis must point along the radius, which changes along the path, so short pieces are swept and joined.
  const parts: BufferGeometry[] = []
  const step = 4
  for (let i = 0; i < points.length - 1; i += step) {
    const piece = points.slice(i, Math.min(points.length, i + step + 1))
    parts.push(sweep(piece, section, piece[Math.floor(piece.length / 2)].clone().normalize()))
  }
  return weld(parts)
}

function gore(): BufferGeometry {
  const line = (n: number, f: (t: number) => Vector3) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
  const heavy = slab(0.2, 0.3, 0.05, 1)
  const light = slab(0.11, 0.2, 0.03, 1)
  const fine = slab(0.075, 0.15, 0.02, 1)
  const parts: BufferGeometry[] = []
  for (const side of [-1, 1]) parts.push(rail(line(40, (t) => on(side * HALF, -TOP + 2 * TOP * t)), heavy))
  const levels = [-TOP, -48, -14, 14, 48, TOP]
  for (const lat of levels) parts.push(rail(line(8, (t) => on(-HALF + 2 * HALF * t, lat)), Math.abs(lat) === TOP ? heavy : light))
  // Pointed arches rise from the middle band and hang from it.
  const ogive = (from: number, to: number, w: number, centre = 0, section = light) => {
    for (const side of [-1, 1]) parts.push(rail(line(12, (t) => on(centre + side * w * (1 - Math.pow(t, 2.1)), from + (to - from) * t)), section))
  }
  for (const s of [-1, 1]) {
    ogive(s * 14, s * 46, HALF - 0.6)
    ogive(s * 14, s * 33, HALF * 0.46, -HALF * 0.48, fine)
    ogive(s * 14, s * 33, HALF * 0.46, HALF * 0.48, fine)
    ogive(s * 48, s * 71, HALF - 1.2)
    parts.push(rail(line(16, (t) => on(Math.cos(t * Math.PI * 2) * 3.4, s * 34.5 + Math.sin(t * Math.PI * 2) * 3.1)), fine))
  }
  // A quatrefoil in the middle band.
  parts.push(
    rail(
      line(48, (t) => {
        const a = t * Math.PI * 2
        const r = 7.4 + 3.1 * Math.cos(4 * a)
        return on(Math.cos(a) * r, Math.sin(a) * r)
      }),
      light,
    ),
  )
  return weld(parts)
}

function pane(): BufferGeometry {
  const m = new Mold()
  const nx = 6
  const ny = 28
  // The horn sits in the middle of the bars, so the tracery stands out on both sides.
  const r = R - 0.01
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const p = on(-HALF - 0.3 + ((2 * HALF + 0.6) * i) / nx, -TOP + (2 * TOP * j) / ny, r)
      m.vertex(p.x, p.y, p.z, p.x / r, p.y / r, p.z / r)
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i
      m.quad(a, a + nx + 1, a + nx + 2, a + 1)
    }
  return m.cast()
}

/** Thin horn: it passes light softly, brightest where the flame is right behind it. */
export const horn = new ShaderMaterial({
  side: DoubleSide,
  uniforms: {
    tGrime: sheets.grime,
    uInk: { value: new Color('#ff9a3c') },
    uHot: { value: new Color('#ffd9a0') },
    uGlow: { value: 1 },
    uInside: { value: 0 },
    uFlame: { value: 1 },
    uBloom: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec3 vWorld;
    varying vec3 vPart;
    varying vec3 vNorm;
    void main() {
      vPart = position;
      vNorm = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
      vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
      vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `,
  defines: { TURN_C: Math.cos(HEART_TURN).toFixed(5), TURN_S: Math.sin(HEART_TURN).toFixed(5) },
  fragmentShader: /* glsl */ `
    uniform sampler2D tGrime;
    uniform vec3 uInk, uHot;
    uniform float uGlow, uInside, uFlame, uBloom;
    varying vec3 vWorld;
    varying vec3 vPart;
    varying vec3 vNorm;
    void main() {
      vec3 ray = normalize(vWorld - cameraPosition);
      // Distance from the line of sight to the flame at the origin.
      float miss = length(cross(cameraPosition, ray));
      float behind = step(0., dot(ray, -vWorld));
      float hot = exp(-miss * miss * .16) * behind;
      float wide = .16 + .5 * exp(-miss * .3);
      vec2 uv = vec2(atan(vPart.z, vPart.x) * 1.1, vPart.y * .13);
      vec4 g = texture2D(tGrime, uv), h = texture2D(tGrime, uv * 3.3 + .4);
      float veins = .62 + .55 * g.a + .25 * (h.r - .5) - .3 * h.g;
      vec3 outer = uInk * wide * veins + uHot * hot * 2.4;
      // From the inside, the flame throws the tracery of the movement's back plate onto the walls behind it.
      vec3 d = normalize(vWorld);
      d = vec3(d.x * TURN_C - d.z * TURN_S, d.y, d.x * TURN_S + d.z * TURN_C);
      vec2 hit = d.xy * (1.2 / max(-d.z, .02));
      float r = length(hit);
      float bar = abs(fract(atan(hit.y, hit.x) * 1.27324) - .5) * 2.;
      float half1 = 1. - .42 / max(r, .6);
      float pane = smoothstep(half1 + .16, half1 - .16, bar) * smoothstep(.9, 1.25, r) * smoothstep(2.62, 2.2, r + .22 * bar * bar);
      float lit = max(pane, smoothstep(2.7, 3.7, r));
      lit = mix(1., lit, smoothstep(.0, .12, -d.z));
      vec3 inner = uInk * (.012 + .105 * lit) * (.75 + .3 * d.y) * veins * veins;
      // An open leaf is lit by its distance from the flame and by the angle it is held at.
      float reach = 38. / dot(vWorld, vWorld);
      float facing = abs(dot(normalize(vNorm), normalize(vWorld)));
      outer *= mix(1., reach * (.18 + .95 * facing * facing), uBloom);
      // A wall is seen from the inside when the line of sight leaves the globe through it.
      float within = smoothstep(-.4, .4, dot(vWorld, ray)) * uInside;
      gl_FragColor = vec4(mix(outer * uGlow, inner * uFlame, within), 1.);
    }
  `,
})

const parts: Record<string, BufferGeometry> = {}

const steps: (() => void)[] = [
  () => (parts.gore = gore()),
  () => (parts.pane = pane()),
  () => {
    const y = Math.sin(TOP * RAD) * R
    parts.collar = turn(
      [
        [1.25, y - 0.12],
        [1.95, y - 0.2],
        [2.05, y - 0.02],
        [1.98, y + 0.2],
        [1.7, y + 0.3],
        [1.25, y + 0.3],
      ],
      { closed: true, segments: 72, chamfer: 0.04 },
    )
    parts.crown = turn(
      [
        [0, y + 0.18],
        [1.6, y + 0.24],
        [1.52, y + 0.5],
        [1.0, y + 0.95],
        [0.55, y + 1.2],
        [0.4, y + 1.5],
        [0.62, y + 1.72],
        [0.62, y + 1.9],
        [0.3, y + 2.1],
        [0.2, y + 2.8],
        [0.34, y + 3.05],
        [0.34, y + 3.3],
        [0.12, y + 3.6],
        [0.06, y + 4.8],
        [0, y + 5],
      ],
      { segments: 48, chamfer: 0.03 },
    )
    // Four thin ribs hold the crown up when the leaves are open. None of them crosses the way in.
    parts.ribs = weld(
      [45, 135, 225, 315].map((lon) => {
        const heading = 90 - lon - (HEART_TURN * 180) / Math.PI
        return rail(Array.from({ length: 41 }, (_, i) => on(heading, -TOP + 2 * TOP * (i / 40), R - 0.34)), slab(0.1, 0.16, 0.03, 1))
      }),
    )
    parts.knuckle = turn([[0, -0.26], [0.16, -0.26], [0.16, 0.26], [0, 0.26]], { segments: 14, chamfer: 0.03 })
  },
]

function assemble(): Chapter {
  const root = new Group()
  const bright = metal({ patina: 0.4, tarnish: 0.6, roughness: 0.3, scale: 0.3 })
  const gores = fitMany(root, parts.gore, bright, Array.from({ length: COUNT }, () => new Matrix4()))
  const panes = fitMany(root, parts.pane, horn, Array.from({ length: COUNT }, () => new Matrix4()), { cast: false, receive: false })
  gores.frustumCulled = panes.frustumCulled = false
  fit(root, parts.ribs, bright)
  const up = upright(root)
  fit(up, parts.collar, bright)
  fit(up, parts.collar, bright, { r: [Math.PI, 0, 0] })
  fit(up, parts.crown, stock.lathe())
  const pins = Array.from({ length: COUNT }, (_, i) => {
    const a = ((i + 0.5) / COUNT) * Math.PI * 2 + HEART_TURN
    return { p: [Math.sin(a) * HINGE.x, HINGE.y, Math.cos(a) * HINGE.x] as const, r: [0, a + Math.PI / 2, 0] as const }
  })
  fitMany(root, parts.knuckle, stock.steel(), pins)

  const m = new Matrix4()
  const t = new Matrix4()
  const q = new Quaternion()
  const y = new Vector3(0, 1, 0)
  const z = new Vector3(0, 0, 1)
  const one = new Vector3()
  const state = { door: -1, bloom: -1 }
  let bloom = 0

  const pose = (door: number, open: number) => {
    if (Math.abs(door - state.door) < 1e-4 && Math.abs(open - state.bloom) < 1e-4) return
    state.door = door
    state.bloom = open
    for (let i = 0; i < COUNT; i++) {
      // Gore 0 and the last one meet on the visitor's line of approach.
      const side = i === 0 ? 1 : i === COUNT - 1 ? -1 : 0
      const slide = side * door * 30.5 * RAD
      const heading = HEART_TURN + ((i + 0.5) / COUNT) * Math.PI * 2 + slide
      const wave = 0.5 + 0.5 * Math.cos((i / COUNT) * Math.PI * 4)
      const lean = open * (0.86 + 0.1 * wave)
      // Gores are cast around +X, and heading is measured from +Z toward +X.
      m.makeRotationFromQuaternion(q.setFromAxisAngle(y, heading - Math.PI / 2))
      m.multiply(t.makeTranslation(HINGE.x, HINGE.y, 0))
      m.multiply(t.makeRotationFromQuaternion(q.setFromAxisAngle(z, -lean)))
      m.multiply(t.makeTranslation(-HINGE.x, -HINGE.y, 0))
      m.scale(one.setScalar(1 - Math.abs(side) * smooth(0, 0.3, door) * 0.045))
      gores.setMatrixAt(i, m)
      panes.setMatrixAt(i, m)
    }
    gores.instanceMatrix.needsUpdate = panes.instanceMatrix.needsUpdate = true
  }
  pose(0, 0)

  return {
    root,
    seen: [[LOAD_START, END_S + 1]],
    update(dt) {
      const { s, ignite, runSpeed } = director
      bloom = damp(bloom, get().running ? 1 : 0, get().running ? 0.9 : 1.6, dt)
      const away = smooth(HEART_S + 0.1, HEART_S + 0.7, s)
      pose(smooth(15.5, 16.2, s), bloom * Math.max(away, 0.12))
      horn.uniforms.uInside.value = smooth(14.9, 15.4, s) * (1 - smooth(HEART_S + 0.35, HEART_S + 0.7, s))
      horn.uniforms.uBloom.value = smooth(0, 0.5, bloom * away)
      horn.uniforms.uFlame.value = ignite * (1 + 0.6 * runSpeed + 3 * director.flare)
      const far = 1 - 0.45 * smooth(14.9, 16, s) * (1 - away)
      horn.uniforms.uGlow.value = ignite * far * (1 + 0.5 * runSpeed) * hush
    },
  }
}

export const lantern: Plan = { steps, assemble }
