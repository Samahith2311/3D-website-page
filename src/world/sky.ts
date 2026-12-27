import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Points, ShaderMaterial, Vector2, Vector3 } from 'three'
import { director } from '../core/director'
import { smooth } from '../core/path'
import { DENSITY } from '../core/quality'
import { END_S } from '../core/stations'
import { get } from '../core/store'
import { seeded } from '../forge/rng'
import type { Chapter, Plan } from './chapter'
import { centre, place } from './layout'
import { orbits } from './orbits'

/**
 * The Winding Key. The sky is empty until the lever is pulled. Then the dust of Remnant rises,
 * goes once around the machine and settles as stars.
 *
 * Every point travels on its own curve, worked out on the graphics card from the scroll position alone,
 * so the visitor can draw the constellation forward and take it apart again.
 */

const COUNT = 62000
const TAU = Math.PI * 2
const SLICE = 5000

/** Stars of the figure, in key lengths. The bow is on the left and the socket is on the right. */
const STARS: readonly (readonly [x: number, y: number, size: number])[] = [
  // Upper wing
  [-0.42, 0.05, 1.5], // 0
  [-0.5, 0.29, 1],
  [-0.68, 0.43, 1.25],
  [-0.89, 0.37, 0.95],
  [-0.95, 0.17, 1.15],
  [-0.71, 0.08, 0.8],
  // Lower wing
  [-0.43, -0.06, 1.1], // 6
  [-0.52, -0.31, 1.15],
  [-0.73, -0.42, 0.9],
  [-0.92, -0.33, 1.3],
  [-0.94, -0.13, 0.85],
  [-0.7, -0.09, 0.95],
  // Collar, shaft
  [-0.3, 0.105, 0.8], // 12
  [-0.29, -0.11, 0.8],
  [-0.05, 0.012, 1.1],
  [0.2, -0.014, 0.85],
  [0.46, 0.01, 1.2],
  // Socket
  [0.68, 0.105, 1], // 17
  [0.97, 0.1, 1.35],
  [0.98, -0.11, 0.95],
  [0.69, -0.1, 1.15],
]
const LINES: readonly (readonly [number, number])[] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
  [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 6],
  [0, 12], [6, 13], [12, 13], [12, 14], [13, 14], [14, 15], [15, 16],
  [16, 17], [16, 20], [17, 18], [18, 19], [19, 20], [17, 20],
]

/** Half length of the key in world units, where it hangs, and how far it leans. */
const LONG = 176
const AT = new Vector3(0, 139, -230)
const LEAN = 0.13

let geometry: BufferGeometry | null = null

/** Places every point, a few thousand at a time, so loading never stalls. */
function* scatter() {
  const rng = seeded(2311)
  const from = new Float32Array(COUNT * 3)
  const to = new Float32Array(COUNT * 3)
  const seed = new Float32Array(COUNT * 4)
  /** 1 for points of the figure, 0 for the sky behind it. The figure is fitted to the window, the sky is not. */
  const kind = new Float32Array(COUNT)
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(TAU * rng.next())
  const c = Math.cos(LEAN)
  const s = Math.sin(LEAN)
  const planet = centre(place('remnant'))

  const lengths = LINES.map(([a, b]) => Math.hypot(STARS[a][0] - STARS[b][0], STARS[a][1] - STARS[b][1]))
  const all = lengths.reduce((a, b) => a + b, 0)
  const pick = () => {
    let t = rng.next() * all
    let i = 0
    while (t > lengths[i]) t -= lengths[i++]
    return [LINES[i], t / lengths[i]] as const
  }

  // Points are written in a shuffled order, so a lower quality tier can simply draw fewer of them.
  const order = Array.from({ length: COUNT }, (_, i) => i)
  for (let i = COUNT - 1; i > STARS.length; i--) {
    const j = STARS.length + Math.floor(rng.next() * (i - STARS.length + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }

  for (let n = 0; n < COUNT; n++) {
    if (n % SLICE === SLICE - 1) yield
    const i = order[n]
    let x: number
    let y: number
    let z = gauss() * 7
    let size: number
    let figure = 1
    const share = n / COUNT
    if (n < STARS.length) {
      ;[x, y, size] = STARS[n]
      size = 9 + 7 * size
      z = 0
    } else if (share < 0.05) {
      // A few companions around each named star.
      const [sx, sy, big] = STARS[n % STARS.length]
      const r = Math.pow(rng.next(), 1.7) * 0.05 * big
      const a = rng.range(0, TAU)
      x = sx + Math.cos(a) * r
      y = sy + Math.sin(a) * r
      size = 0.8 + 1.6 * Math.pow(rng.next(), 5)
    } else if (share < 0.42) {
      const [[a, b], t] = pick()
      const wide = 0.0022 + 0.0085 * Math.pow(rng.next(), 4)
      x = STARS[a][0] + (STARS[b][0] - STARS[a][0]) * t + gauss() * wide
      y = STARS[a][1] + (STARS[b][1] - STARS[a][1]) * t + gauss() * wide
      size = 0.85 + 1.2 * Math.pow(rng.next(), 6)
    } else if (share < 0.52) {
      // Thin dust inside the wings and along the shaft gives the figure a body.
      const [[a, b], t] = pick()
      x = STARS[a][0] + (STARS[b][0] - STARS[a][0]) * t + gauss() * 0.05
      y = STARS[a][1] + (STARS[b][1] - STARS[a][1]) * t + gauss() * 0.05
      size = 0.75
    } else {
      // The rest of the sky, with one denser river of dust across it.
      figure = 0
      const river = rng.next() < 0.6
      x = rng.range(-2.9, 2.9)
      y = river ? 0.1 + x * 0.34 + gauss() * (0.2 + 0.08 * Math.sin(x * 3)) : rng.range(-1.9, 1.5)
      z = rng.range(-160, -20)
      size = 0.7 + 3.4 * Math.pow(rng.next(), 16)
    }
    const spin = figure ? 1 : 0
    const px = spin ? x * c - y * s : x
    const py = spin ? x * s + y * c : y
    to.set([px * LONG, py * LONG, z], i * 3)
    const out = Math.cbrt(rng.next()) * 5.5 + 1.5
    const a = rng.range(0, TAU)
    const h = rng.range(-1, 1)
    const flat = Math.sqrt(1 - h * h)
    from.set([planet.x + Math.cos(a) * flat * out, planet.y + h * out, planet.z + Math.sin(a) * flat * out], i * 3)
    seed.set([rng.next(), size, rng.next(), rng.next()], i * 4)
    kind[i] = figure
  }
  geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(to, 3))
  geometry.setAttribute('aFrom', new BufferAttribute(from, 3))
  geometry.setAttribute('aSeed', new BufferAttribute(seed, 4))
  geometry.setAttribute('aKind', new BufferAttribute(kind, 1))
}

function assemble(): Chapter {
  const root = new Group()
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uRise: { value: 0 },
      uTime: { value: 0 },
      uPx: { value: 900 },
      uFine: { value: 1 },
      uOrbit: { value: new Vector2(1, 0) },
      uHome: { value: new Vector3().copy(AT) },
      uFit: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aFrom;
      attribute vec4 aSeed;
      attribute float aKind;
      uniform float uRise, uTime, uPx, uFine, uFit;
      uniform vec2 uOrbit;
      uniform vec3 uHome;
      varying vec3 vInk;
      varying float vCore;
      void main() {
        float t = clamp(uRise * 1.5 - aSeed.x * .5, 0., 1.);
        float k = t * t * (3. - 2. * t);
        vec3 a = vec3(aFrom.x * uOrbit.x + aFrom.z * uOrbit.y, aFrom.y, aFrom.z * uOrbit.x - aFrom.x * uOrbit.y);
        vec3 b = uHome + position * mix(1., uFit, aKind);
        // Up and once around the machine on the way.
        vec3 out1 = normalize(vec3(a.x, 0., a.z));
        vec3 side = vec3(-out1.z, 0., out1.x);
        vec3 c1 = a + side * (46. + 40. * aSeed.z) + vec3(0., 26. + 46. * aSeed.w, 0.);
        vec3 c2 = vec3(-out1.x * 62., 78. + 46. * aSeed.z, -40. - 70. * aSeed.w);
        float u = 1. - k;
        vec3 p = u * u * u * a + 3. * u * u * k * c1 + 3. * u * k * k * c2 + k * k * k * b;
        float way = sin(3.14159 * k);
        p += way * 5. * vec3(sin(p.y * .11 + aSeed.z * 9.), sin(p.x * .09 + aSeed.w * 9.), cos(p.y * .08 + aSeed.x * 9.));

        vec4 v = modelViewMatrix * vec4(p, 1.);
        float dist = max(-v.z, .1);
        gl_Position = projectionMatrix * v;
        // In flight a grain has a real size. As a star it is a point of light, sized in pixels.
        float grain = (.05 + .09 * aSeed.w) * uPx / dist;
        float star = aSeed.y * uFine;
        float size = mix(min(grain, 7. * uFine), star, k);
        gl_PointSize = max(size, 1.);
        float twinkle = 1. - (.1 + .22 * aSeed.w) * k * (.5 + .5 * sin(uTime * (.6 + 1.9 * aSeed.z) + aSeed.x * 50.));
        vec3 amber = vec3(1., .5, .18);
        vec3 pale = mix(vec3(1., .78, .52), vec3(.8, .95, .94), smoothstep(.25, .95, aSeed.w));
        float bright = mix(1.1, aSeed.y > 5. ? 3.4 : mix(.32, .62, aKind), k);
        vInk = mix(amber, pale, k * k) * bright * twinkle * min(size, 1.) * smoothstep(0., .02, t);
        vCore = step(5., aSeed.y) * k;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vInk;
      varying float vCore;
      void main() {
        vec2 q = gl_PointCoord * 2. - 1.;
        float d = dot(q, q);
        float soft = max(exp(-d * 2.6) - .074, 0.);
        float star = exp(-d * 26.) * 1.5 + max(exp(-d * 4.) - .018, 0.) * .22;
        gl_FragColor = vec4(vInk * mix(soft, star, vCore), 1.);
      }
    `,
  })
  const points = new Points(geometry!, material)
  points.frustumCulled = false
  root.add(points)
  const u = material.uniforms

  return {
    root,
    seen: [[17.5, END_S + 1]],
    update(_, time) {
      const { s, aspect, height, fov, ratio } = director
      u.uRise.value = smooth(17.6, 20.3, s)
      u.uTime.value = time % 1000
      u.uPx.value = (height * ratio) / (2 * Math.tan((fov * Math.PI) / 360))
      u.uFine.value = (height * ratio) / 1080
      const a = orbits.remnant
      u.uOrbit.value.set(Math.cos(a), Math.sin(a))
      // The key is made to fit the window, so a phone sees all of it.
      const { half, tall } = director.still(END_S, aspect)
      const wide = half * aspect * (186 - AT.z)
      u.uFit.value = Math.min(1, (wide * 0.86) / LONG)
      // On a wide page the key keeps clear of the words. On a tall page the picture is shifted up, so it hangs a little lower.
      ;(u.uHome.value as Vector3).set(26 * (1 - tall), AT.y * (half / 0.466) * 0.82 + 19 - 0.156 * tall * half * (186 - AT.z), AT.z)
      points.geometry.setDrawRange(0, Math.round(COUNT * DENSITY[get().tier]))
    },
  }
}

let work: Generator<undefined, void> | null = null
const steps = Array.from({ length: Math.floor(COUNT / SLICE) + 1 }, () => () => {
  work ??= scatter()
  work.next()
})

export const sky: Plan = { steps, assemble }
