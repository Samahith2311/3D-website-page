import { Color, Group, Matrix4, Mesh, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type BufferGeometry, type InstancedMesh } from 'three'
import { mix } from '../core/path'
import { director } from '../core/director'
import { END_S, LOAD_START } from '../core/stations'
import { knobs, metal, stock } from '../finish/materials'
import { sheets } from '../finish/textures'
import { circle, foil } from '../forge/outline'
import { inset, seat, unroll, wrap } from '../forge/sphere'
import { plate, put, turn, weld } from '../forge/solid'
import type { Chapter, Plan } from './chapter'
import { fit, fitMany } from './fit'
import { place } from './layout'
import { anchor, stand } from './planet'

/** Cinder: a melt inside eight forged plates, held by a brass cage. A governor on top keeps it turning evenly. */

const R = place('cinder').radius
const TAU = Math.PI * 2
const parts: Record<string, BufferGeometry> = {}

const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
const CORNER = new Vector3(1, 1, 1).normalize()

const steps: (() => void)[] = [
  () => {
    const frame = seat(CORNER)
    const rim = inset([X, Z.clone(), Y].reverse(), 0.085)
    const r = R * 0.94
    const outline = unroll(rim, frame, r, { round: 0.16, along: 12, ragged: (_, t) => Math.sin(t * 17) * 0.006 + Math.sin(t * 41 + 1) * 0.004 })
    // Vents: a trefoil in the middle and an eye toward each corner, so the melt shows through.
    const eyes = rim.map((c) => {
      const p = c.clone().lerp(CORNER, 0.36).normalize()
      const at = unroll([p], frame, r)[0]
      return circle(0.15, 18, at[0], at[1])
    })
    const g = wrap(plate(outline, [foil(3, 0.52, 0, 0.02, Math.PI / 2, 12), ...eyes], { depth: 0.24, bevel: 0.045 }), r, 0.17)
    // Mark the faces that look at the melt, so the finish can make them glow.
    const pos = g.getAttribute('position')
    const wear = g.getAttribute('aWear')
    for (let i = 0; i < pos.count; i++) {
      const h = Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i))
      const hot = Math.min(1, Math.max(0, (r + 0.13 - h) / 0.25))
      wear.setY(i, hot)
      if (hot > 0.4) wear.setX(i, 0)
    }
    g.applyMatrix4(frame)
    parts.crust = g
    parts.pins = weld(
      rim.map((c) => {
        const p = c.clone().lerp(CORNER, 0.6).normalize()
        const pin = turn([[0, 0.5], [0.045, 0.5], [0.045, R * 0.95], [0.1, R * 0.95], [0.1, R * 1.03], [0.06, R * 1.05], [0, R * 1.05]], { segments: 12, chamfer: 0.012 })
        return put(pin.applyMatrix4(seat(p)), {})
      }),
    )
  },
  () => {
    const hoop = () =>
      turn([[R * 0.985, -0.13], [R * 1.05, -0.13], [R * 1.075, -0.05], [R * 1.075, 0.05], [R * 1.05, 0.13], [R * 0.985, 0.13]], { closed: true, segments: 128, chamfer: 0.02 })
    const node = () =>
      turn([[0.42, R * 0.98], [0.42, R * 1.07], [0.34, R * 1.11], [0.2, R * 1.13], [0.2, R * 1.17], [0.1, R * 1.19], [0, R * 1.19]], { segments: 32, chamfer: 0.02 })
    const bolt = (a: number) => put(turn([[0, 0], [0.055, 0], [0.055, 0.045], [0.03, 0.07], [0, 0.07]], { segments: 6, chamfer: 0.01 }), { p: [Math.cos(a) * 0.31, Math.sin(a) * 0.31, R * 1.09] })
    parts.cage = weld([
      hoop(),
      put(hoop(), { r: [Math.PI / 2, 0, 0] }),
      put(hoop(), { r: [0, Math.PI / 2, 0] }),
      ...[X, Y, Z].flatMap((a) => [1, -1].map((s) => weld([node(), ...[0, 1, 2, 3].map((k) => bolt((k / 4) * TAU + 0.785))]).applyMatrix4(seat(a.clone().multiplyScalar(s))))),
    ])
  },
  () => {
    parts.spindle = turn(
      [
        [0, 0],
        [0.24, 0],
        [0.24, 0.1],
        [0.075, 0.18],
        [0.075, 1.32],
        [0.17, 1.36],
        [0.17, 1.52],
        [0.06, 1.58],
        [0.06, 1.68],
        [0.11, 1.74],
        [0.06, 1.84],
        [0, 1.88],
      ],
      { segments: 24, chamfer: 0.014 },
    )
    parts.collar = turn([[0.085, -0.09], [0.2, -0.09], [0.2, -0.03], [0.14, 0], [0.2, 0.03], [0.2, 0.09], [0.085, 0.09]], { closed: true, segments: 24, chamfer: 0.012 })
    // Arm with its ball, hanging down from the hinge.
    parts.arm = weld([
      put(turn([[0, 0], [0.03, 0], [0.03, 0.86], [0, 0.86]], { segments: 10 }), { r: [Math.PI / 2, 0, 0] }),
      put(turn([[0, -0.2], [0.08, -0.186], [0.145, -0.14], [0.186, -0.075], [0.2, 0], [0.186, 0.075], [0.145, 0.14], [0.08, 0.186], [0, 0.2]], { segments: 28 }), { p: [0, -0.92, 0], r: [Math.PI / 2, 0, 0] }),
    ])
    parts.link = put(turn([[0, 0], [0.022, 0], [0.022, 0.46], [0, 0.46]], { segments: 8 }), { r: [Math.PI / 2, 0, 0] })
    parts.melt = new SphereGeometry(R * 0.8, 72, 48)
    parts.melt.deleteAttribute('uv')
  },
]

/** Glowing rock. Slow plates of dark skin drift apart and show the heat below. */
const lava = () =>
  new ShaderMaterial({
    uniforms: { tRock: sheets.rock, tGrime: sheets.grime, uTime: { value: 0 }, uFire: { value: 1 } },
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
      uniform sampler2D tRock, tGrime;
      uniform float uTime, uFire;
      varying vec3 vP, vN, vV;
      vec4 around(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.yz) * w.x + texture2D(t, p.zx) * w.y + texture2D(t, p.xy) * w.z; }
      void main() {
        vec3 n = normalize(vP);
        vec3 w = pow(abs(n), vec3(5.));
        w /= w.x + w.y + w.z;
        vec4 slow = around(tGrime, vP * .16 + vec3(uTime * .006, uTime * .004, 0.), w);
        vec3 bend = vP + (slow.rga - .5) * .85;
        vec4 skin = around(tRock, bend * .24 + vec3(0., uTime * .007, uTime * .004), w);
        vec4 fine = around(tRock, bend * .71 - vec3(uTime * .009, 0., uTime * .006), w);
        float seam = 1. - smoothstep(0., .3, skin.b);
        float vein = 1. - smoothstep(0., .22, fine.b);
        float heat = clamp(seam * 1.05 + vein * .34 + (slow.a - .42) * 1.5, 0., 1.45);
        float face = clamp(dot(normalize(vN), normalize(vV)), 0., 1.);
        vec3 c = mix(vec3(.055, .008, .002), vec3(1.05, .13, .012), smoothstep(.05, .5, heat));
        c = mix(c, vec3(3.4, .95, .12), smoothstep(.42, .95, heat));
        c = mix(c, vec3(6.2, 3.1, .9), smoothstep(.92, 1.4, heat));
        c *= .55 + .45 * fine.r + .35 * pow(1. - face, 2.);
        gl_FragColor = vec4(c * uFire, 1.);
      }
    `,
  })

function assemble(): Chapter {
  const { root, near, far, pose } = stand('cinder')
  const crust = metal({
    color: '#3b3734',
    finish: 'hammered',
    spot: 0.34,
    grain: 0.32,
    patina: 0,
    tarnish: 0.5,
    roughness: 0.4,
    scale: 0.3,
    edge: 0.7,
    edgeInk: '#a08d78',
    heat: new Color(1.5, 0.19, 0.018),
  })
  const brass = metal({ patina: 0.5, tarnish: 0.6, roughness: 0.3, scale: 0.34 })
  const melt = lava()

  const tilt = new Group()
  tilt.rotation.set(0.2, 0, -0.16)
  near.add(tilt)
  const spin = new Group()
  tilt.add(spin)
  fit(spin, parts.melt, melt, { cast: false, receive: false })
  fit(spin, parts.cage, brass)
  // The eight corners of a cube, reached by turning one casting.
  const turns = Array.from({ length: 8 }, (_, i) => {
    const q = new Quaternion().setFromAxisAngle(Y, (i % 4) * (Math.PI / 2))
    if (i > 3) q.multiply(new Quaternion().setFromAxisAngle(X, Math.PI))
    return q
  })
  const poses = turns.map((q): Matrix4 => new Matrix4().makeRotationFromQuaternion(q))
  const plates = fitMany(spin, parts.crust, crust, poses)
  const pins = fitMany(spin, parts.pins, stock.steel(), poses, { cast: false })

  const governor = new Group()
  governor.position.y = R * 1.17
  tilt.add(governor)
  const whirl = new Group()
  governor.add(whirl)
  fit(whirl, parts.spindle, stock.steel(), { r: [-Math.PI / 2, 0, 0] })
  const collar = fit(whirl, parts.collar, brass, { r: [-Math.PI / 2, 0, 0] })
  const arms = [0, 1, 2].map((k) => {
    const g = new Group()
    g.rotation.y = (k / 3) * TAU
    whirl.add(g)
    const hinge = new Group()
    hinge.position.set(0.12, 1.44, 0)
    g.add(hinge)
    fit(hinge, parts.arm, brass)
    const link = fit(g, parts.link, stock.steel(), { cast: false })
    return { hinge, link }
  })

  const ember = new Mesh(new SphereGeometry(R, 20, 14), melt)
  far.add(ember)

  const crustAt = anchor('cinder', spin, 0, 0, 0)
  anchor('cinder', tilt, -R * 0.74, R * 0.74, 0.3)
  anchor('cinder', tilt, 0.5, -0.4, R * 0.7)
  anchor('cinder', governor, 0.5, 0.9, 0)

  const m = new Matrix4()
  const q = new Quaternion()
  const p = new Vector3()
  const one = new Vector3(1, 1, 1)
  const twist = new Quaternion()
  const out = turns.map((t) => CORNER.clone().applyQuaternion(t))
  const heat = knobs(crust).uHeat.value as Color
  let shown = -1
  let speed = 0
  let named = 0
  const wanted = new Vector3()

  const spread = (mesh: InstancedMesh, k: number, by: number) => {
    turns.forEach((t, i) => {
      twist.setFromAxisAngle(out[i], k * 0.12)
      m.compose(p.copy(out[i]).multiplyScalar(k * by), q.copy(twist).multiply(t), one)
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
  }

  return {
    root,
    seen: [[LOAD_START, END_S + 1]],
    update(dt, time) {
      const k = pose()
      melt.uniforms.uTime.value = time
      melt.uniforms.uFire.value = director.ignite
      if (!near.visible) return
      spin.rotation.y = 0.42 + director.crank * 0.22
      if (k !== shown) {
        // The label belongs to the plate that is up and to the right when the visitor opens the planet.
        if (shown <= 0) {
          wanted.set(0.7, 0.55, 0.45).applyAxisAngle(Y, -spin.rotation.y)
          named = out.reduce((best, d, i) => (d.dot(wanted) > out[best].dot(wanted) ? i : best), 0)
        }
        crustAt.position.copy(out[named]).multiplyScalar(R * 1.02 + k * 1.55)
        shown = k
        spread(plates, k, 1.55)
        spread(pins, k, 1.55)
        // Away from the melt, the plates cool.
        heat.setRGB(1.5, 0.19, 0.018).multiplyScalar(1 - 0.86 * k)
        governor.position.y = R * 1.17 + k * 0.5
      }
      // The faster it turns, the higher the balls swing.
      speed = mix(speed, Math.min(1, Math.abs(director.speed) * 0.7 + director.runSpeed * 0.8 + k * 0.35), 1 - Math.exp(-dt * 2.2))
      whirl.rotation.y += dt * (0.5 + speed * 9)
      const a = mix(0.42, 1.18, speed)
      const slide = 1.44 - 2 * 0.46 * Math.cos(a)
      collar.position.y = slide
      for (const { hinge, link } of arms) {
        hinge.rotation.z = a
        // The link runs from the middle of the arm back to the sliding collar.
        const mx = 0.12 + Math.sin(a) * 0.46
        const my = 1.44 - Math.cos(a) * 0.46
        link.position.set(mx, my, 0)
        link.rotation.z = -a
      }
    },
  }
}

export const cinder: Plan = { steps, assemble }
