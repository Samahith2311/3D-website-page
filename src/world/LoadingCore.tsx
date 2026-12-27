import { useFrame } from '@react-three/fiber'
import { gsap } from 'gsap'
import { useEffect, useMemo, useState } from 'react'
import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry, type MeshPhysicalMaterial } from 'three'
import { director } from '../core/director'
import { isDone, JOBS, onJobDone } from '../core/jobs'
import { damp, Spring } from '../core/path'
import { get, set } from '../core/store'
import { enamel, knobs, metal, stock } from '../finish/materials'
import { rough, roughLight } from '../finish/rough'
import { innerToothing, meshed, toothing, wheel } from '../forge/gears'
import { Iris } from '../forge/iris'
import { bridge, circle, drillings, slab } from '../forge/outline'
import { plate, put, turn, weld } from '../forge/solid'
import { sound } from '../sound/engine'
import { inscribe } from '../type/inscription'
import { separate } from './fit'
import { APPROACH, CORE } from './layout'
import { lights } from './lights'

/**
 * The loading core: a planetary gear set with an open bore.
 * Sun 60, planets 18, ring 96. Twelve planets fit because (60 + 96) / 12 is a whole number.
 * Each planet wheel is one loading job, and it seats only when that job has finished.
 */
const SUN = 60
const PLANET = 18
const RING = 96
const M = 0.05
const ORBIT = ((SUN + PLANET) * M) / 2
const COUNT = JOBS.length
const STEP = (Math.PI * 2) / 10

const hour = (i: number) => Math.PI / 2 - ((i + 1) / COUNT) * Math.PI * 2

interface Seat {
  out: number
  z: number
  spin: number
  jewel: number
  here: boolean
  home: boolean
}

function build() {
  const brass = metal({ finish: 'turned', scale: 0.9, patina: 0.35, tarnish: 0.6, roughness: 0.32 })
  const frameBrass = metal({ scale: 0.8, patina: 0.5, tarnish: 0.7, roughness: 0.34 })
  const black = metal({ color: '#1d1f21', finish: 'perlage', spot: 0.17, scale: 0.8, roughness: 0.44, patina: 0, tarnish: 0.25, edgeInk: '#a58a55', edge: 0.8, anisotropy: 0.8 })
  const doorSteel = metal({ color: '#26282a', finish: 'sunray', scale: 0.8, roughness: 0.4, patina: 0, tarnish: 0.2, edgeInk: '#c8994b', edge: 0.95 })
  const ivory = enamel({ scale: 0.7, rim: 0, crackle: 0.25, mottle: 0.16, roughness: 0.4 })
  const ink = metal({ color: '#0f1011', roughness: 0.55, patina: 0, tarnish: 0, edge: 0 })

  const root = new Group()
  root.position.copy(CORE)
  root.lookAt(CORE.clone().add(APPROACH))

  const add = (g: BufferGeometry, m: Mesh['material'], parent: Group = root) => {
    const mesh = new Mesh(g, m)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  // Back plate, with a hole for every arbor.
  add(put(plate(circle(2.78, 128), [circle(1.24, 80), ...drillings(COUNT, ORBIT, 0.09, 14, hour(0))], { depth: 0.14, bevel: 0.022 }), { p: [0, 0, -0.32] }), black)
  // Bore, long enough to feel like a passage.
  add(
    turn(
      [
        [1.18, -1.42],
        [1.42, -1.42],
        [1.42, -1.24],
        [1.31, -1.2],
        [1.31, -0.52],
        [1.42, -0.46],
        [1.42, -0.4],
        [1.18, -0.4],
        [1.18, -0.62],
        [1.22, -0.66],
        [1.22, -0.8],
        [1.18, -0.84],
      ],
      { closed: true, segments: 96, chamfer: 0.02 },
    ),
    frameBrass,
  )
  // Outer bezel.
  add(
    turn(
      [
        [2.8, -0.42],
        [3.0, -0.42],
        [3.06, -0.3],
        [3.06, 0.1],
        [2.98, 0.24],
        [2.84, 0.24],
        [2.8, 0.16],
      ],
      { closed: true, segments: 144, chamfer: 0.018 },
    ),
    frameBrass,
  )
  const ticks = new InstancedMesh(plate(slab(0.014, 0.08, 0.005, 2), [], { depth: 0.02, bevel: 0.003 }), ink, 60)
  const m4 = new Matrix4()
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2
    const big = i % 5 === 0
    m4.makeRotationZ(a - Math.PI / 2).setPosition(Math.cos(a) * 2.91, Math.sin(a) * 2.91, 0.24)
    m4.scale(new Vector3(big ? 2.4 : 1, big ? 1.25 : 0.8, 1))
    ticks.setMatrixAt(i, m4)
  }
  root.add(ticks)

  const ring = add(plate(circle(2.79, 144), [innerToothing({ teeth: RING, module: M })], { depth: 0.24, bevel: 0.018 }), brass)
  const sun = add(
    weld([
      plate(toothing({ teeth: SUN, module: M }), [circle(1.19, 96), ...drillings(30, 1.325, 0.034, 12)], { depth: 0.26, bevel: 0.018 }),
      put(
        turn(
          [
            [1.19, 0],
            [1.25, 0],
            [1.25, 0.05],
            [1.19, 0.05],
          ],
          { closed: true, segments: 96, chamfer: 0.012 },
        ),
        { p: [0, 0, 0.13] },
      ),
    ]),
    brass,
  )

  const wheels = new InstancedMesh(
    wheel({ teeth: PLANET, module: M, width: 0.22, bevel: 0.013, bore: 0.04, hub: 0.13, rim: 0.055, spokes: 5, bar: 0.05, web: 0.5 }),
    brass,
    COUNT,
  )
  const pins = new InstancedMesh(
    turn(
      [
        [0, -0.5],
        [0.05, -0.5],
        [0.05, 0.15],
        [0.034, 0.18],
        [0, 0.18],
      ],
      { segments: 20, chamfer: 0.008 },
    ),
    stock.steel(),
    COUNT,
  )
  const jewels = new InstancedMesh(
    turn(
      [
        [0, 0],
        [0.062, 0],
        [0.066, 0.02],
        [0.052, 0.045],
        [0.026, 0.058],
        [0, 0.061],
      ],
      { segments: 24 },
    ),
    stock.ruby(),
    COUNT,
  )
  for (const x of [wheels, pins, jewels]) {
    x.castShadow = true
    x.receiveShadow = true
    x.frustumCulled = false
    root.add(x)
  }
  for (let i = 0; i < COUNT; i++) {
    const a = hour(i)
    pins.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * ORBIT, Math.sin(a) * ORBIT, 0))
  }

  const iris = new Iris(9, 1.2, metal({ color: '#232527', finish: 'straight', scale: 0.8, roughness: 0.4, patina: 0, tarnish: 0.25, edgeInk: '#b08d52', edge: 0.9 }), 0.02)
  iris.mesh.position.z = -1.24
  root.add(iris.mesh)

  // The door carries the number drums behind a window, and swings on a hinge at its left edge.
  const hinge = new Group()
  hinge.position.set(-1.24, 0, 0.34)
  root.add(hinge)
  const door = new Group()
  door.position.set(1.24, 0, 0)
  hinge.add(door)
  add(plate(circle(1.165, 96), [slab(1.56, 0.5, 0.06)], { depth: 0.11, bevel: 0.02 }), doorSteel, door)
  // Raised brass frame around the window.
  add(put(plate(slab(1.7, 0.64, 0.1), [slab(1.54, 0.48, 0.05)], { depth: 0.05, bevel: 0.014 }), { p: [0, 0, 0.075] }), frameBrass, door)
  const barrel = put(turn([[0, -0.11], [0.075, -0.11], [0.075, 0.11], [0, 0.11]], { segments: 24, chamfer: 0.015 }), { r: [Math.PI / 2, 0, 0], s: [1, 1, 1] })
  const knuckles = new InstancedMesh(barrel, frameBrass, 2)
  knuckles.setMatrixAt(0, m4.makeTranslation(0, 0.34, 0))
  knuckles.setMatrixAt(1, m4.makeTranslation(0, -0.34, 0))
  hinge.add(knuckles)
  const bolts = new InstancedMesh(put(turn([[0, 0], [0.042, 0], [0.042, 0.3], [0, 0.3]], { segments: 18, chamfer: 0.012 }), { r: [0, Math.PI / 2, 0] }), stock.steel(), 6)
  bolts.frustumCulled = false
  door.add(bolts)

  const drumR = 0.74
  const side = drumR * Math.tan(Math.PI / 10) * 2
  const facet: [number, number][] = Array.from({ length: 10 }, (_, i) => {
    // Flat faces, not corners, must point at the window (90 degrees from the first corner).
    const a = i * STEP
    const r = drumR / Math.cos(Math.PI / 10)
    return [Math.sin(a) * r, Math.cos(a) * r]
  })
  const drumBody = put(plate(facet, [circle(0.2, 24)], { depth: 0.475, bevel: 0.014 }), { r: [0, Math.PI / 2, 0] })
  const digits = weld(
    Array.from({ length: 10 }, (_, d) => {
      const size = (side * 0.74) / 0.703
      const g = inscribe({ text: String(d), face: 'router', align: 'center', depth: 0.05, bevel: 0.012, tolerance: 0.0015 }).geometry
      put(g, { p: [0, 0.703 / 2, 0], s: 1 })
      put(g, { s: size })
      put(g, { p: [0, 0, drumR + 0.004] })
      return put(g, { r: [-d * STEP, 0, 0] })
    }),
  )
  const drums = [-0.5, 0, 0.5].map((x) => {
    const g = new Group()
    g.position.set(x, 0, 0.02 - drumR)
    add(drumBody, ivory, g)
    add(digits, ink, g)
    door.add(g)
    return g
  })
  // The counter runs on one axle between two posts, with a carrying wheel on each end. The open door shows it from the side.
  const carrier = put(wheel({ teeth: 40, module: 0.034, width: 0.07, bevel: 0.01, bore: 0.06, hub: 0.17, rim: 0.08, spokes: 5, bar: 0.07 }), { r: [0, Math.PI / 2, 0] })
  add(carrier, brass, drums[0]).position.x = -0.28
  add(carrier, brass, drums[2]).position.x = 0.28
  const axle = turn([[0, -0.98], [0.07, -0.98], [0.07, 0.98], [0, 0.98]], { segments: 24, chamfer: 0.02 })
  add(put(axle, { p: [0, 0, 0.02 - drumR], r: [0, Math.PI / 2, 0] }), stock.steel(), door)
  const post = plate(bridge([[0, 0, 0.15], [0.62, 0, 0.11]]), [circle(0.07, 24)], { depth: 0.08, bevel: 0.014 })
  for (const x of [-0.87, 0.87]) add(put(post.clone(), { p: [x, 0, 0.02 - drumR], r: [0, -Math.PI / 2, 0] }), frameBrass, door)

  const word = new Mesh(inscribe({ text: 'percent', face: 'router', align: 'center', depth: 0.06, bevel: 0.01 }).geometry, enamel({ scale: 1, glow: 0.3, louvre: true }))
  word.scale.setScalar(0.19)
  word.position.set(0, -0.44, 0.07)
  door.add(word)

  const status = new Status()
  root.add(status.mesh)

  separate(root)
  const polished: [Mesh, MeshPhysicalMaterial][] = []
  root.traverse((o) => {
    if (o instanceof Mesh) polished.push([o, o.material])
  })
  /** Until its shaders are compiled the core is shown unpolished. */
  const dress = (done: boolean) => {
    for (const [mesh, m] of polished) mesh.material = done ? m : rough(m)
  }
  dress(false)

  return { root, ring, sun, wheels, jewels, iris, hinge, bolts, drums, status, dress }
}

export type Core = ReturnType<typeof build>

/** The line under the core: what is being made right now. */
class Status {
  readonly mesh: Mesh = new Mesh(undefined, enamel({ glow: 0.34, louvre: true, scale: 1 }))
  private shown = ''
  private readonly turnKnob = knobs(this.mesh.material as MeshPhysicalMaterial).uTurn

  constructor() {
    this.mesh.scale.setScalar(0.27)
    this.mesh.position.set(0, -3.42, 0.2)
    this.turnKnob.value = 0
    this.mesh.frustumCulled = false
  }

  step(label: string, dt: number) {
    const k = this.turnKnob
    if (label !== this.shown) {
      k.value = Math.max(0, k.value - dt * 7)
      if (k.value === 0) {
        this.shown = label
        this.mesh.geometry.dispose()
        this.mesh.visible = label !== ''
        if (label) this.mesh.geometry = inscribe({ text: label, face: 'router', align: 'center', depth: 0.06, bevel: 0.01 }).geometry
      }
    } else k.value = Math.min(1, k.value + dt * 3)
  }
}

export function LoadingCore({ onBuilt, onOpen }: { onBuilt: (core: Core) => void; onOpen: () => void }) {
  const core = useMemo(build, [])
  const [gone, setGone] = useState(false)

  const state = useMemo(
    () => ({
      seats: Array.from({ length: COUNT }, (): Seat => ({ out: 3.4, z: 3.8, spin: 5, jewel: 0, here: false, home: false })),
      shown: new Spring(0, 10),
      sun: 0,
      kick: 0,
      bolt: 0,
      swing: 0,
      iris: 0,
      opening: false,
      label: '',
    }),
    [],
  )

  useEffect(() => onBuilt(core), [core, onBuilt])

  useEffect(() => {
    const seat = (i: number, wait = 0) => {
      const w = state.seats[i]
      if (w.here) return
      const quick = get().reduced
      w.here = true
      gsap
        .timeline({ delay: wait })
        .to(w, { out: 0, z: 0.75, spin: 0.6, duration: quick ? 0.01 : 0.55, ease: 'power2.out' })
        .to(w, { z: 0, spin: 0, duration: quick ? 0.01 : 0.17, ease: 'power3.in' })
        .add(() => {
          w.home = true
          sound.clack(0.5 + i / COUNT)
        })
        .to(w, { z: 0.045, duration: 0.06, ease: 'power1.out' })
        .to(w, { z: 0, duration: 0.09, ease: 'power1.in' })
        .to(w, { jewel: 1, duration: 0.3, ease: 'back.out(2.2)' }, '-=0.1')
    }
    let queued = 0
    for (let i = 0; i < COUNT; i++) if (isDone(i)) seat(i, 0.12 * queued++)
    return onJobDone((i) => seat(i))
  }, [state])

  const tmp = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), p: new Vector3(), s: new Vector3(), z: new Vector3(0, 0, 1) }), [])

  useFrame((_, dt) => {
    if (gone) return
    dt = Math.min(dt, 0.05)
    const { progress, reduced, phase, job } = get()
    const { seats } = state
    const { m, q, p, s, z } = tmp

    // The drums trail the true value because they have mass. They never pass it.
    const truth = progress * 100
    let shown = Math.min(truth, state.shown.step(truth, dt))
    if (truth >= 100 && shown > 99.6) shown = 100
    // A drum turns only while every drum to its right passes from nine to zero.
    const ones = shown % 10
    const tens = Math.floor(shown / 10) % 10
    const carry = Math.max(0, ones - 9)
    core.drums[2].rotation.x = ones * STEP
    core.drums[1].rotation.x = (tens + carry) * STEP
    core.drums[0].rotation.x = (Math.floor(shown / 100) + (tens === 9 ? carry : 0)) * STEP

    // The train turns with progress. A slow drift shows it is alive during long jobs.
    if (!reduced) state.sun += dt * 0.09
    const a = state.sun + (shown / 100) * Math.PI * 1.5 + state.kick
    core.sun.rotation.z = a
    for (let i = 0; i < COUNT; i++) {
      const w = seats[i]
      const phi = hour(i)
      const r = ORBIT + w.out
      const swirl = phi - w.out * 0.22
      p.set(Math.cos(swirl) * r, Math.sin(swirl) * r, w.z)
      q.setFromAxisAngle(z, meshed(a, SUN, PLANET, phi) + w.spin)
      core.wheels.setMatrixAt(i, m.compose(p, q, s.setScalar(w.here ? 1 : 0)))
      core.jewels.setMatrixAt(i, m.compose(p.set(Math.cos(phi) * ORBIT, Math.sin(phi) * ORBIT, 0.13), q.identity(), s.setScalar(Math.max(0, w.jewel))))
    }
    core.wheels.instanceMatrix.needsUpdate = true
    core.jewels.instanceMatrix.needsUpdate = true
    // The ring is driven by the planets.
    const phi = hour(0)
    core.ring.rotation.z = phi - ((phi - meshed(a, SUN, PLANET, phi)) * PLANET - Math.PI) / RING

    for (let i = 0; i < 6; i++) {
      const b = (i / 6) * Math.PI * 2 + Math.PI / 6
      q.setFromAxisAngle(z, b)
      const reach = 0.95 - state.bolt * 0.32
      core.bolts.setMatrixAt(i, m.compose(p.set(Math.cos(b) * reach, Math.sin(b) * reach, 0.1), q, s.setScalar(1)))
    }
    core.bolts.instanceMatrix.needsUpdate = true
    core.hinge.rotation.y = -state.swing
    core.iris.set(state.iris)
    core.status.step(state.opening ? '' : job, dt)
    roughLight.uLit.value = damp(roughLight.uLit.value, 1, 6, dt)
    roughLight.uLamp.value.copy(lights.key.position)

    if (!state.opening && phase === 'loading' && shown === 100 && seats.every((w) => w.home)) {
      state.opening = true
      set({ phase: 'unlocking' })
      const quick = reduced ? 0.5 : 1
      gsap
        .timeline({ delay: 0.1 })
        .to(state, { kick: Math.PI / 3, duration: 1.2 * quick, ease: 'power3.inOut' }, 0)
        .to(state, { bolt: 1, duration: 0.3, ease: 'power2.in', onStart: () => sound.clunk(0.7) }, 0.15 * quick)
        .to(state, { swing: 2.05, duration: 1.6 * quick, ease: 'power2.inOut' }, 0.35 * quick)
        .to(state, { iris: 1, duration: 1.3 * quick, ease: 'power2.inOut', onStart: () => sound.clunk(1) }, 0.8 * quick)
        .add(onOpen, 0.7 * quick)
    }
    if (phase === 'live' || (phase === 'unlocking' && director.s > -0.9)) {
      core.root.visible = false
      setGone(true)
    }
  })

  useEffect(() => {
    if (!gone) return
    core.root.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose()
    })
  }, [gone, core])

  return gone ? null : <primitive object={core.root} />
}
