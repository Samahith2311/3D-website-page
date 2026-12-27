import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  HalfFloatType,
  Matrix4,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three'
import { mood } from '../core/moods'
import { director } from '../core/director'
import { END_S, LOAD_START } from '../core/stations'
import { enamel, metal, stock } from '../finish/materials'
import { SEEN } from '../finish/seen'
import { sheets } from '../finish/textures'
import { meshed, pinion, pitch, wheel } from '../forge/gears'
import { bridge, circle, slab } from '../forge/outline'
import { plate, put, radial, sweep, turn, weld } from '../forge/solid'
import type { Chapter, Plan } from './chapter'
import { fit } from './fit'
import { place } from './layout'
import { allLights, lights } from './lights'
import { anchor, stand, unworn } from './planet'

/**
 * Rime: a watch movement inside a ball of ice glass, cut in eighty facets and held by six claws.
 *
 * The glass bends light twice, once at the facet that faces the eye and once at the facet behind it.
 * For that it needs two small pictures: the movement on its own, and which way the far facets lean.
 */

const R = place('rime').radius
const TAU = Math.PI * 2
/** Only the movement lives on this layer as well, so it can be drawn alone. */
const INNER = 3
const parts: Record<string, BufferGeometry> = {}

/** Half of the globe: forty flat facets. A ball of eighty parts along a true equator, so the halves need no glue. */
function facets(top: boolean): BufferGeometry {
  const ring = (y: number, first: number) =>
    Array.from({ length: 5 }, (_, k) => {
      const a = first + (k / 5) * TAU
      const r = Math.sqrt(1 - y * y)
      return new Vector3(r * Math.cos(a), y, r * Math.sin(a))
    })
  const N = new Vector3(0, 1, 0)
  const S = new Vector3(0, -1, 0)
  const up = ring(1 / Math.sqrt(5), 0)
  const low = ring(-1 / Math.sqrt(5), Math.PI / 5)
  const faces: [Vector3, Vector3, Vector3][] = []
  for (let k = 0; k < 5; k++) {
    const j = (k + 1) % 5
    faces.push([N, up[k], up[j]], [up[k], low[k], up[j]], [low[k], up[j], low[j]], [S, low[k], low[j]])
  }
  const pos: number[] = []
  const nor: number[] = []
  const bary: number[] = []
  const e1 = new Vector3()
  const e2 = new Vector3()
  const n = new Vector3()
  const cut = (a: Vector3, b: Vector3, c: Vector3) => {
    if (a.y + b.y + c.y > 0 !== top) return
    n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize()
    const [p, q] = n.dot(a) > 0 ? [b, c] : [c, b]
    if (n.dot(a) < 0) n.negate()
    ;[a, p, q].forEach((v, i) => {
      pos.push(v.x * R, v.y * R, v.z * R)
      nor.push(n.x, n.y, n.z)
      bary.push(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0)
    })
  }
  for (const [a, b, c] of faces) {
    const ab = a.clone().add(b).normalize()
    const bc = b.clone().add(c).normalize()
    const ca = c.clone().add(a).normalize()
    cut(a, ab, ca)
    cut(b, bc, ab)
    cut(c, ca, bc)
    cut(ab, bc, ca)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('aBary', new BufferAttribute(new Float32Array(bary), 3))
  return g
}

const M = 0.03
const W1 = { x: -0.42, y: -0.38 }
const step1 = pitch(48, M) + pitch(12, M)
const step2 = pitch(44, M) + pitch(11, M)
const A1 = 0.7
const A2 = 2.8
const W2 = { x: W1.x + Math.cos(A1) * step1, y: W1.y + Math.sin(A1) * step1 }
const W3 = { x: W2.x + Math.cos(A2) * step2, y: W2.y + Math.sin(A2) * step2 }
const BAL = { x: 0.6, y: -0.62 }

const steps: (() => void)[] = [
  () => {
    parts.top = facets(true)
    parts.bottom = facets(false)
  },
  () => {
    const hole = (p: { x: number; y: number }, r: number) => circle(r, 20, p.x, p.y)
    parts.plate = weld([
      plate(circle(1.42, 96), [hole(W1, 0.06), hole(W2, 0.06), hole(W3, 0.06), hole(BAL, 0.06), circle(0.34, 40, 0.1, -1.0), circle(0.2, 32, 0.95, 0.72)], { depth: 0.11, bevel: 0.022 }),
      ...[0.5, 2.1, 3.9, 5.4].map((a) => put(turn([[0, 0], [0.085, 0], [0.085, 0.62], [0.05, 0.66], [0, 0.66]], { segments: 18, chamfer: 0.012 }), { p: [Math.cos(a) * 1.28, Math.sin(a) * 1.28, 0] })),
    ])
    parts.w1 = wheel({ teeth: 48, module: M, width: 0.06, bevel: 0.007, bore: 0.03, hub: 0.12, rim: 0.09, spokes: 5, bar: 0.075, cut: 'watch' })
    parts.w2 = weld([
      wheel({ teeth: 44, module: M, width: 0.06, bevel: 0.007, bore: 0.03, hub: 0.12, rim: 0.085, spokes: 5, bar: 0.07, twist: 0.35, cut: 'watch' }),
      put(pinion({ teeth: 12, module: M, width: 0.18, bevel: 0.008, bore: 0.03 }), { p: [0, 0, -0.13] }),
    ])
    parts.w3 = weld([
      wheel({ teeth: 36, module: M, width: 0.06, bevel: 0.007, bore: 0.03, hub: 0.1, rim: 0.08, spokes: 4, bar: 0.065, cut: 'watch' }),
      put(pinion({ teeth: 11, module: M, width: 0.18, bevel: 0.008, bore: 0.03 }), { p: [0, 0, -0.13] }),
    ])
    parts.pivot = turn([[0, -0.42], [0.028, -0.42], [0.028, 0.34], [0, 0.36]], { segments: 14 })
  },
  () => {
    const bosses = [
      [W1.x, W1.y, 0.24],
      [W2.x, W2.y, 0.22],
      [W3.x, W3.y, 0.24],
    ] as const
    const mid = { x: (W1.x + W2.x + W3.x) / 3, y: (W1.y + W2.y + W3.y) / 3 }
    parts.bridge = weld([
      plate(bridge(bosses), [circle(0.07, 20, W1.x, W1.y), circle(0.07, 20, W2.x, W2.y), circle(0.07, 20, W3.x, W3.y), circle(0.17, 32, mid.x, mid.y)], { depth: 0.1, bevel: 0.03 }),
    ])
    // Gold settings around each pivot.
    parts.setting = turn([[0.034, 0], [0.105, 0], [0.105, 0.05], [0.075, 0.062], [0.034, 0.03]], { closed: true, segments: 24, chamfer: 0.008 })
    parts.balance = weld([
      turn([[0.4, -0.035], [0.47, -0.035], [0.47, 0.035], [0.4, 0.035]], { closed: true, segments: 72, chamfer: 0.012 }),
      plate(slab(0.86, 0.06, 0.02, 2), [], { depth: 0.036, bevel: 0.008 }),
      turn([[0, -0.06], [0.09, -0.06], [0.09, 0.05], [0.045, 0.07], [0.045, 0.2], [0, 0.2]], { segments: 20, chamfer: 0.01 }),
      ...Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * TAU + 0.22
        return turn([[0, 0], [0.018, 0], [0.018, 0.03], [0.033, 0.03], [0.033, 0.085], [0, 0.085]], { segments: 10, chamfer: 0.005 }).applyMatrix4(radial(a, 0.46))
      }),
    ])
    const turns = 7
    const spiral = Array.from({ length: 300 }, (_, i) => {
      const t = i / 299
      const a = t * turns * TAU
      const r = 0.07 + 0.27 * t
      return new Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)
    })
    parts.spring = sweep(spiral, slab(0.011, 0.05, 0.002, 1), new Vector3(0, 0, 1))
    // The cock: one long foot that reaches over the balance.
    parts.cock = weld([
      plate(bridge([[0, 0, 0.16], [0.52, -0.3, 0.2]]), [circle(0.05, 18)], { depth: 0.085, bevel: 0.024 }),
      put(turn([[0, -0.6], [0.13, -0.6], [0.13, 0], [0, 0]], { segments: 24, chamfer: 0.014 }), { p: [0.52, -0.3, 0] }),
    ])
  },
  () => {
    const claw = (a: number) => {
      const path = Array.from({ length: 15 }, (_, i) => {
        const lat = -1.02 + (i / 14) * 1.06
        const r = R * (i > 12 ? 1.03 - (i - 12) * 0.012 : 1.045)
        return new Vector3(Math.cos(a) * Math.cos(lat) * r, Math.sin(lat) * r, Math.sin(a) * Math.cos(lat) * r)
      })
      const out = new Vector3(Math.cos(a), 0, Math.sin(a))
      return sweep(path, slab(0.2, 0.1, 0.025, 2), out, (t) => 1.15 - 0.55 * t * t)
    }
    const flat = { r: [-Math.PI / 2, 0, 0] as const }
    parts.seat = weld([
      put(turn([[1.02, -2.2], [1.36, -2.12], [1.46, -1.98], [1.42, -1.84], [1.3, -1.8], [1.2, -1.94], [1.02, -2.02]], { closed: true, segments: 96, chamfer: 0.03 }), flat),
      put(turn([[0, -2.95], [0.3, -2.95], [0.34, -2.8], [0.2, -2.66], [0.22, -2.52], [0.5, -2.36], [1.06, -2.22], [1.06, -2.1], [0.4, -2.2], [0, -2.24]], { segments: 64, chamfer: 0.02 }), flat),
      ...Array.from({ length: 6 }, (_, i) => claw((i / 6) * TAU + 0.26)),
    ])
  },
]

const target = () => new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 2 })

function glass(inner: WebGLRenderTarget, backs: WebGLRenderTarget) {
  return new ShaderMaterial({
    uniforms: {
      tInner: { value: inner.texture },
      tBacks: { value: backs.texture },
      tGrime: sheets.grime,
      tRock: sheets.rock,
      uRes: { value: new Vector2(1, 1) },
      uMid: { value: new Vector3() },
      uView: { value: new Matrix4() },
      uLamp: { value: 1 },
      uKey: { value: new Vector3() },
      uKeyInk: { value: new Vector3() },
      uTurn: { value: 0 },
      uOpen: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aBary;
      varying vec3 vBary, vWorld, vP;
      varying vec3 vFlat, vRound;
      void main() {
        vBary = aBary;
        vP = position;
        vec4 w = modelMatrix * vec4(position, 1.);
        vWorld = w.xyz;
        vFlat = mat3(modelMatrix) * normal;
        vRound = mat3(modelMatrix) * position;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tInner, tBacks, tGrime, tRock;
      uniform vec2 uRes;
      uniform vec3 uMid, uKey, uKeyInk;
      uniform mat4 uView;
      uniform float uLamp, uTurn, uOpen;
      varying vec3 vBary, vWorld, vP, vFlat, vRound;
      ${SEEN}

      vec2 onScreen(vec3 p) {
        vec4 c = uView * vec4(p, 1.);
        return c.xy / c.w * .5 + .5;
      }

      /** Soft boxes of the studio, for reflections on the facets. */
      vec3 studio(vec3 d) {
        float a = atan(d.x, d.z) + uTurn;
        float strip = smoothstep(.12, .05, abs(mod(a - .9, 6.28318) - 3.14159)) * smoothstep(.95, .7, abs(d.y));
        float strip2 = smoothstep(.2, .1, abs(mod(a - 3.4, 6.28318) - 3.14159)) * smoothstep(.9, .6, abs(d.y));
        float box = smoothstep(.82, .9, dot(d, normalize(vec3(-.6, .7, .35))));
        return vec3(1., .86, .68) * (strip * 2.6 + box * 1.1) + vec3(.5, .74, .7) * strip2 * .8 + vec3(.03, .05, .05) * (d.y * .5 + .5);
      }

      void main() {
        vec3 view = normalize(vWorld - cameraPosition);
        float e = min(vBary.x, min(vBary.y, vBary.z));
        float fine = fwidth(e);
        float bevel = 1. - smoothstep(.012, .034 + fine, e);
        vec4 g = texture2D(tGrime, vP.xy * .31 + vP.z * .17);
        vec3 n = normalize(mix(normalize(vFlat), normalize(vRound), bevel * .8) + (g.rab - .5) * .035);

        vec3 past = vec3(0.);
        vec3 held = vec3(0.);
        float seen = 0.;
        vec3 a = vWorld - uMid;
        float r2 = dot(vRound, vRound);
        for (int k = 0; k < 3; k++) {
          // Red, green and blue bend by slightly different amounts, so cut edges break light into colour.
          float ior = 1.3 + float(k) * .006;
          vec3 d1 = refract(view, n, 1. / ior);
          float b = dot(a, d1);
          float t = -b + sqrt(max(b * b - dot(a, a) + r2, 0.));
          vec3 out1 = vWorld + d1 * t;
          vec2 uvBack = onScreen(out1);
          vec3 lean = texture2D(tBacks, uvBack).xyz * 2. - 1.;
          vec3 n2 = dot(lean, lean) > .2 ? normalize(lean) : normalize(out1 - uMid);
          vec3 d2 = refract(d1, -n2, ior);
          if (dot(d2, d2) < .01) d2 = reflect(d1, -n2);
          vec3 beyond = lampSeen(out1, d2) * uLamp + roomSeen(d2) + studio(d2) * .1;
          // Thick ice swallows red first.
          past[k] = (beyond * exp(-vec3(.115, .036, .045) * t))[k];
          if (k == 1) {
            float tm = max(dot(uMid - vWorld, view) / max(dot(d1, view), .2), 0.);
            vec4 movement = texture2D(tInner, onScreen(vWorld + d1 * tm));
            seen = movement.a * (1. - smoothstep(.1, .9, uOpen));
            held = movement.rgb * 1.7 * exp(-vec3(.07, .03, .04) * tm);
          }
        }
        // Keep the glints, not the rainbow: where one colour escapes and another is trapped, only a hint is left.
        float grey = dot(past, vec3(.3, .55, .15));
        float spread = max(past.r, max(past.g, past.b)) - min(past.r, min(past.g, past.b));
        past = mix(vec3(grey) * vec3(1.05, 1., .92), past, min(.75, .42 * grey / max(spread, 1e-3)));
        // Magenta appears when green alone is trapped. No lamp in this room could make it.
        past.g = max(past.g, min(past.r, past.b));
        vec3 light = mix(past, held, seen);
        // Ice is never quite clear. It holds some of the light that passes through it.
        light += vec3(.012, .02, .019) * (.3 + 2. * pow(1. - abs(dot(n, view)), 1.6)) * (.5 + dot(uKeyInk, vec3(.5)));

        // Frozen flaws: a veil of cracks at two depths, brightest where the lamp stands behind them.
        vec3 in1 = refract(view, n, .76);
        vec3 deep = vP + in1 * .5;
        float crack = 1. - smoothstep(0., .035, texture2D(tRock, deep.xy * .13 + deep.z * .07).b);
        float crack2 = 1. - smoothstep(0., .02, texture2D(tRock, vP.zy * .2 + vP.x * .11 + .3).b);
        float veil = (crack * .55 + crack2 * .3) * (.3 + g.a);
        float behind = pow(max(dot(normalize(-vWorld), view), 0.), 3.);
        light += veil * (vec3(.10, .15, .145) + vec3(1., .66, .36) * behind * .5 * uLamp);

        vec3 bounce = reflect(view, n);
        float f = .035 + .965 * pow(1. - clamp(dot(n, -view), 0., 1.), 5.);
        vec3 shine = studio(bounce) + lampSeen(vWorld, bounce) * uLamp;
        light = mix(light, shine, clamp(f * 1.6 + bevel * .1, 0., 1.));
        light += uKeyInk * pow(max(dot(bounce, uKey), 0.), 420.) * 7.;
        light += bevel * vec3(.16, .2, .19) * (.25 + pow(max(dot(n, uKey), 0.), 2.));
        // Frost settles where the glass is worn, and thins toward the middle of a facet.
        float frost = smoothstep(.55, .95, g.r + bevel * .3 - e * .6);
        light = mix(light, vec3(.34, .43, .41) * (.12 + max(dot(n, uKey), 0.) * dot(uKeyInk, vec3(.4))), frost * .32);
        gl_FragColor = vec4(light, 1.);
      }
    `,
  })
}

const leaning = () =>
  new ShaderMaterial({
    side: 1,
    vertexShader: /* glsl */ `varying vec3 vN; void main() { vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `varying vec3 vN; void main() { gl_FragColor = vec4(normalize(vN) * .5 + .5, 1.); }`,
  })

function assemble(): Chapter {
  const { root, near, far, pose } = stand('rime')
  const inner = target()
  const backs = target()
  const ice = glass(inner, backs)

  const globe = new Group()
  globe.rotation.set(0.12, 0.35, 0.1)
  near.add(globe)
  const top = fit(globe, parts.top, ice, { cast: false, receive: false })
  const bottom = fit(globe, parts.bottom, ice, { cast: false, receive: false })
  // Same halves again, drawn only into the small picture of the far side.
  const lean = leaning()
  const far1 = fit(globe, parts.top, lean, { cast: false, receive: false })
  const far2 = fit(globe, parts.bottom, lean, { cast: false, receive: false })
  for (const m of [far1, far2]) m.layers.set(INNER + 1)
  fit(near, parts.seat, metal({ patina: 0.4, tarnish: 0.5, roughness: 0.3, scale: 0.36 }))

  const movement = new Group()
  movement.rotation.x = -0.42
  near.add(movement)
  const small = { scale: 0.7, patina: 0.12, tarnish: 0.35, roughness: 0.3 } as const
  const gilt = metal({ ...small, color: '#d8a957', finish: 'turned' })
  const base = fit(movement, parts.plate, metal({ ...small, roughness: 0.42, color: '#c79a4e', finish: 'perlage', spot: 0.11, anisotropy: 0.5 }))
  const train = new Group()
  movement.add(train)
  const w1 = fit(train, parts.w1, gilt, { p: [W1.x, W1.y, 0.2] })
  const w2 = fit(train, parts.w2, gilt, { p: [W2.x, W2.y, 0.33] })
  const w3 = fit(train, parts.w3, gilt, { p: [W3.x, W3.y, 0.46] })
  for (const p of [W1, W2, W3]) fit(train, parts.pivot, stock.steel(), { p: [p.x, p.y, 0.3], cast: false })
  const over = new Group()
  movement.add(over)
  fit(over, parts.bridge, metal({ ...small, color: '#cfc3ae', finish: 'stripes', spot: 0.12, grain: 0.07, anisotropy: 0.35, roughness: 0.38, edgeInk: '#e6cf9d' }), { p: [0, 0, 0.66] })
  for (const p of [W1, W2, W3]) fit(over, parts.setting, gilt, { p: [p.x, p.y, 0.7], cast: false })
  const swing = new Group()
  movement.add(swing)
  const balance = fit(swing, parts.balance, gilt, { p: [BAL.x, BAL.y, 0] })
  const spring = fit(swing, parts.spring, metal({ color: '#2a5fb4', patina: 0, tarnish: 0, roughness: 0.18, edge: 0, scale: 1 }), { p: [BAL.x, BAL.y, 0.12], cast: false })
  fit(swing, parts.cock, metal({ ...small, color: '#cfc3ae', finish: 'stripes', spot: 0.12, grain: 0.07, anisotropy: 0.35, roughness: 0.38, edgeInk: '#e6cf9d' }), { p: [BAL.x, BAL.y, 0.27] })
  movement.traverse((o) => o.layers.enable(INNER))
  for (const l of allLights) l.layers.enable(INNER)

  const pale = enamel({ color: '#a9c4bc', rim: 0, glow: 0.1, crackle: 0.5, scale: 0.3 })
  far.add(new Mesh(parts.top, pale), new Mesh(parts.bottom, pale))
  // The stand-in shares the flat halves.
  for (const g of [parts.top, parts.bottom]) unworn(g)

  anchor('rime', top, -0.75, 1.75, 1.0)
  anchor('rime', train, W3.x, W3.y, 0.5)
  anchor('rime', swing, BAL.x + 0.2, BAL.y - 0.1, 0.14)
  anchor('rime', near, -1.35, -1.9, 0.5)

  // Both small pictures are drawn just before the glass, once per frame, with the visitor's own camera.
  const size = new Vector2()
  const clear = new Color()
  let drawn = -1
  const paint = (gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) => {
    const frame = gl.info.render.frame
    if (drawn === frame) return
    drawn = frame
    gl.getDrawingBufferSize(size)
    const w = Math.max(4, Math.round(size.x * 0.75))
    const h = Math.max(4, Math.round(size.y * 0.75))
    if (inner.width !== w || inner.height !== h) {
      inner.setSize(w, h)
      backs.setSize(Math.round(w / 2), Math.round(h / 2))
    }
    const mask = camera.layers.mask
    const was = gl.getRenderTarget()
    const alpha = gl.getClearAlpha()
    const auto = scene.matrixWorldAutoUpdate
    gl.getClearColor(clear)
    gl.setClearColor(0x000000, 0)
    scene.matrixWorldAutoUpdate = false
    const show = (rt: WebGLRenderTarget, layer: number) => {
      camera.layers.set(layer)
      gl.setRenderTarget(rt)
      gl.clear()
      gl.render(scene, camera)
    }
    // The cold light from behind would shine through the ice at full strength and turn the brass green.
    const rim = lights.rim.intensity
    lights.rim.intensity *= 0.25
    show(inner, INNER)
    lights.rim.intensity = rim
    show(backs, INNER + 1)
    camera.layers.mask = mask
    scene.matrixWorldAutoUpdate = auto
    gl.setClearColor(clear, alpha)
    gl.setRenderTarget(was)
    drawn = gl.info.render.frame
    ice.uniforms.uView.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    ice.uniforms.uRes.value.copy(size)
  }
  for (const m of [top, bottom]) m.onBeforeRender = (gl, scene, camera) => paint(gl, scene as Scene, camera as PerspectiveCamera)

  let shown = -1
  let phase = 0
  return {
    root,
    seen: [[LOAD_START, END_S + 1]],
    update(dt) {
      const k = pose()
      if (!near.visible) return
      if (k !== shown) {
        shown = k
        top.position.y = far1.position.y = k * 2.6
        bottom.position.y = far2.position.y = 0
        // Turned aside, so the layers stand apart like a drawing in a watchmaker's book.
        movement.position.set(0, k * 0.75, k * 0.2)
        movement.rotation.set(-0.42 + k * 0.2, -0.95 * k, 0)
        movement.scale.setScalar(1 + k * 0.16)
        base.position.z = -k * 0.95
        over.position.z = k * 0.75
        swing.position.z = 0.62 + k * 1.45
      }
      const c = director.crank * 0.8
      w1.rotation.z = c
      w2.rotation.z = meshed(w1.rotation.z, 48, 12, A1)
      w3.rotation.z = meshed(w2.rotation.z, 44, 11, A2)
      // The balance swings wider while the machine is being driven.
      const life = 0.35 + Math.min(1, Math.abs(director.speed) + director.runSpeed) * 1.6
      phase += dt * TAU * 1.25
      const turned = Math.sin(phase) * life
      balance.rotation.z = turned
      spring.rotation.z = turned * 0.5
      const breathe = 1 - turned * 0.05
      spring.scale.set(breathe, breathe, 1)

      const u = ice.uniforms
      globe.getWorldPosition(u.uMid.value as Vector3)
      u.uLamp.value = director.ignite * mood.lamp * (1 - 0.72 * k)
      u.uOpen.value = k
      u.uTurn.value = mood.turn
      ;(u.uKey.value as Vector3).set(mood.kx, mood.ky, mood.kz).sub(u.uMid.value as Vector3).normalize()
      ;(u.uKeyInk.value as Vector3).set(mood.r, mood.g, mood.b).multiplyScalar(mood.key * 0.4)
    },
  }
}

export const rime: Plan = { steps, assemble }
