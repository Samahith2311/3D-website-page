import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry } from 'three'
import { controls } from '../core/controls'
import { director } from '../core/director'
import { clamp, damp, mix, Spring } from '../core/path'
import { get } from '../core/store'
import { enamel, metal } from '../finish/materials'
import { circle } from '../forge/outline'
import { plate, put, sweep, turn, weld } from '../forge/solid'
import { COPY } from '../page/copy'
import { sound } from '../sound/engine'
import { hang, onHud, page, perPixel } from './lens'
import { cutLetters, lettering } from './lettering'
import { ruby } from './plaque'
import { polish } from './studio'

/**
 * The sound switch: a small speaking horn with a stopper on a chain.
 * With the stopper in, the machine is silent. Pulled out, it hangs beside the horn and the horn moves with every beat.
 */

const LINKS = 9
const MOUTH = new Vector3(-0.28, 0.12, -0.3)
/** The horn opens toward the machine, up and to the right. */
const AIM = [-0.42, 0.98, 0] as const
const bell = (z: number) => 0.075 + (0.6 * (Math.exp(3.1 * z) - 1)) / (Math.exp(3.1) - 1)

const parts: Record<string, BufferGeometry> = {}
const words = (text: string) => ({ text, face: 'router' }) as const

export const hornSteps: (() => void)[] = [
  () => {
    const n = 18
    const wall = 0.02
    const outside = Array.from({ length: n + 1 }, (_, i) => [bell(i / n), i / n] as const)
    parts.bell = turn([...outside, [bell(1) + 0.035, 1.0], [bell(1) + 0.045, 1.03], [bell(1) + 0.02, 1.055], [bell(1) - 0.02, 1.04]], { segments: 72 })
    parts.throat = turn([...outside].reverse().map(([r, z]) => [Math.max(0.01, r - wall), z + 0.012] as const), { segments: 72 })
    // The neck bends from the foot into the back of the bell.
    const path = Array.from({ length: 26 }, (_, i) => {
      const t = i / 25
      const u = 1 - t
      const p = [[-0.12, -0.92, -0.1], [-0.16, -0.42, -0.2], [-0.92, -0.42, -0.62], [0, 0, 0]] as const
      const end = new Vector3(0, 0, -0.02).applyEuler(new Group().rotation.set(...AIM)).add(MOUTH)
      const c = (k: 0 | 1 | 2) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * end.getComponent(k)
      return new Vector3(c(0), c(1), c(2))
    })
    parts.neck = weld([
      sweep(path, circle(0.075, 16), new Vector3(1, 0, 0.2), (t) => 0.72 + 0.32 * t),
      put(turn([[0, -0.1], [0.4, -0.1], [0.4, -0.03], [0.32, 0.0], [0.16, 0.06], [0.1, 0.16], [0.13, 0.2], [0.09, 0.26], [0, 0.26]], { segments: 48, chamfer: 0.014 }), { p: [-0.12, -0.98, -0.1], r: [-Math.PI / 2, 0, 0] }),
    ])
  },
  () => {
    parts.plug = weld([
      turn([[0, -0.2], [0.13, -0.2], [0.2, 0.04], [0.25, 0.06], [0.25, 0.13], [0.21, 0.16], [0.15, 0.16], [0, 0.15]], { segments: 40, chamfer: 0.014 }),
      put(turn([[0.03, -0.01], [0.05, -0.01], [0.05, 0.01], [0.03, 0.01]], { closed: true, segments: 16, chamfer: 0.006 }), { p: [0, -0.23, 0], r: [Math.PI / 2, 0, 0] }),
    ])
    const oval = circle(0.034, 14).map(([x, y]) => [x * 1.5, y] as const)
    parts.link = plate(oval, [circle(0.018, 12).map(([x, y]) => [x * 1.9, y] as const)], { depth: 0.018, bevel: 0.006 })
  },
  () => void cutLetters(words(COPY.sound.on)),
  () => void cutLetters(words(COPY.sound.off)),
]

const RISE = new Vector3()
const a = new Vector3()
const b = new Vector3()
const p = new Vector3()
const z = new Vector3(0, 0, 1)
const x = new Vector3(1, 0, 0)

export function horn() {
  const root = new Group()
  const body = new Group()
  root.add(body)
  const brass = polish(metal({ scale: 0.8, patina: 0.18, tarnish: 0.5, roughness: 0.28 }))
  const inside = polish(enamel({ color: '#1d4a41', scale: 0.8, rim: 0, roughness: 0.3 }), 0.8)
  const steel = polish(metal({ color: '#1d1f21', scale: 0.8, roughness: 0.42, patina: 0, tarnish: 0.2, edgeInk: '#9a8a68' }))
  const mouth = new Group()
  mouth.position.copy(MOUTH)
  mouth.rotation.set(...AIM)
  body.add(mouth, new Mesh(parts.neck, brass))
  mouth.add(new Mesh(parts.bell, brass), new Mesh(parts.throat, inside))
  const plug = new Group()
  plug.add(new Mesh(parts.plug, steel))
  const gem = ruby()
  gem.position.z = 0.15
  gem.scale.setScalar(0.15)
  plug.add(gem)
  body.add(plug)
  const chain = new InstancedMesh(parts.link, brass, LINKS)
  chain.frustumCulled = false
  body.add(chain)

  const says = { on: lettering(words(COPY.sound.on)), off: lettering(words(COPY.sound.off)) }
  root.add(says.on.mesh, says.off.mesh)
  onHud(root)

  let rise = 0
  let hot = 0
  let press = 0
  let out = 0
  const sway = new Spring(0, 6)
  const seated = new Vector3(0, 0, 0.74).applyEuler(mouth.rotation).add(MOUTH)
  const drawn = new Vector3(0, 0, 1.5).applyEuler(mouth.rotation).add(MOUTH)
  const hook = new Vector3(-0.1, -0.68, 0)
  const hung = new Vector3(0.52, -0.86, 0.1)
  const aim = new Quaternion().setFromEuler(mouth.rotation)
  const down = new Quaternion().setFromAxisAngle(x, 0.5)
  const m = new Matrix4()
  const q = new Quaternion()
  const one = new Vector3(1, 1, 1)

  controls.part('sound', (c) => {
    if (get().phase !== 'live' || rise < 0.8 || (get().atlas && page.tall > 0.5)) return 0
    root.localToWorld(c.set(0.02, -0.12, 0))
    return root.scale.x * 1.12
  })

  return {
    root,
    update(dt: number, time: number) {
      const { phase, sound: on, hot: at, focus, reduced, atlas } = get()
      const { pointer } = director
      // On a tall page the open astrolabe needs this corner.
      const wanted = phase === 'live' && !(atlas && page.tall > 0.5)
      rise = damp(rise, wanted ? 1 : 0, wanted ? 2.4 : 7, dt)
      root.visible = rise > 0.01
      if (!root.visible) return
      const { visible, tall, left, bottom } = page
      const size = mix(clamp(visible * 0.046, 34, 54), 29, tall)
      const edge = mix(30, 18, tall)
      const u = perPixel()
      hang(root.position, left + edge + size * 1.02, visible - bottom - edge - size * 1.02 + (1 - rise) * size * 4)
      root.scale.setScalar(size * u)

      const pointed = at === 'sound' || focus === 'sound'
      hot = damp(hot, pointed ? 1 : 0, 10, dt)
      press = damp(press, pointed && pointer.down ? 1 : 0, 24, dt)
      body.scale.setScalar(1 + hot * 0.07 - press * 0.08)
      body.rotation.y = damp(body.rotation.y, pointed && !reduced ? pointer.x * 0.12 + 0.1 : 0, 6, dt)
      // The horn itself moves with each beat.
      sound.beat = damp(sound.beat, 0, 12, dt)
      mouth.scale.setScalar(1 + 0.06 * sound.beat)

      out = reduced ? (on ? 1 : 0) : damp(out, on ? 1 : 0, 4.2, dt)
      // Out along the axis first, then down on its chain.
      const pull = clamp(out / 0.45)
      const drop = clamp((out - 0.4) / 0.6)
      const k = drop * drop * (3 - 2 * drop)
      sway.step(clamp(director.speed * 0.3, -0.5, 0.5) * k, dt)
      RISE.copy(hung)
      RISE.x += Math.sin(time * 1.3) * 0.012 + sway.x * 0.35
      plug.position.lerpVectors(seated, drawn, pull * (2 - pull)).lerp(RISE, k)
      plug.quaternion.copy(aim).slerp(q.copy(down), k)
      gem.material.emissiveIntensity = 0.35 + hot * 1.2

      a.copy(hook)
      b.set(0, 0, -0.24).applyQuaternion(plug.quaternion).add(plug.position)
      const slack = Math.max(0.02, 0.62 - a.distanceTo(b) * 0.42)
      for (let i = 0; i < LINKS; i++) {
        const t = (i + 0.5) / LINKS
        p.lerpVectors(a, b, t)
        p.y -= slack * 4 * t * (1 - t) * 0.6
        const slope = ((b.y - a.y) - slack * 2.4 * (1 - 2 * t)) / Math.max(0.05, b.x - a.x)
        q.setFromAxisAngle(z, Math.atan(slope))
        q.multiply(new Quaternion().setFromAxisAngle(x, i % 2 ? Math.PI / 2 : 0))
        chain.setMatrixAt(i, m.compose(p, q, one))
      }
      chain.instanceMatrix.needsUpdate = true

      const em = mix(clamp(visible * 0.0205, 16, 22), 16, tall) / size
      for (const [l, mine] of [
        [says.on, on],
        [says.off, !on],
      ] as const) {
        l.turn.value = damp(l.turn.value, pointed && mine && get().pointing === 'mouse' ? 1 : 0, 12, dt)
        l.mesh.visible = l.turn.value > 0.01
        l.mesh.position.set(1.18, -0.2 + (l.cap / 2) * em, 0)
        l.mesh.scale.setScalar(em)
      }
    },
  }
}
