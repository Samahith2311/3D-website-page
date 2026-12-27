import { BufferAttribute, BufferGeometry, Euler, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three'

/**
 * Every part of the machine is cast here.
 *
 * Convention: anything turned on a lathe or cut from plate has its axis along local +Z.
 * Two extra numbers travel with each vertex in `aWear`:
 *   x  edge   1 on chamfers, which are rubbed bright
 *   y  dirt   1 in recesses and tooth roots, where verdigris collects
 */

/** A contour point. The optional third value is dirt. */
export type Pt = readonly [x: number, y: number, dirt?: number]

const CREASE = Math.cos((32 * Math.PI) / 180)

export class Mold {
  private pos: number[] = []
  private nor: number[] = []
  private wear: number[] = []
  private idx: number[] = []

  get count() {
    return this.pos.length / 3
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, edge = 0, dirt = 0): number {
    this.pos.push(x, y, z)
    this.nor.push(nx, ny, nz)
    this.wear.push(edge, dirt)
    return this.pos.length / 3 - 1
  }

  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c)
  }

  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, a, c, d)
  }

  cast(): BufferGeometry {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3))
    g.setAttribute('aWear', new BufferAttribute(new Float32Array(this.wear), 2))
    g.setIndex(this.count > 65535 ? new BufferAttribute(new Uint32Array(this.idx), 1) : new BufferAttribute(new Uint16Array(this.idx), 1))
    return g
  }
}

function signedArea(loop: readonly Pt[]): number {
  let a = 0
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) a += loop[j][0] * loop[i][1] - loop[i][0] * loop[j][1]
  return a
}

const wind = (loop: readonly Pt[], ccw: boolean): readonly Pt[] => (signedArea(loop) > 0 === ccw ? loop : [...loop].reverse())

export interface PlateOptions {
  depth: number
  /** Width of the 45 degree chamfer. */
  bevel?: number
  /** Centre of the plate along Z. */
  z?: number
  /** Edge value for the side walls. 1 makes the whole rim read as bare metal. */
  side?: number
  /** Dirt value for the flat faces. */
  dirt?: number
  back?: boolean
}

/** Cuts a plate: an outline with holes, given thickness and a polished chamfer on every edge. */
export function plate(outer: readonly Pt[], holes: readonly (readonly Pt[])[], o: PlateOptions): BufferGeometry {
  const m = new Mold()
  addPlate(m, outer, holes, o)
  return m.cast()
}

export function addPlate(m: Mold, outer: readonly Pt[], holes: readonly (readonly Pt[])[], o: PlateOptions) {
  const bevel = o.bevel ?? 0
  const z0 = o.z ?? 0
  const h = o.depth / 2
  const back = o.back ?? true
  const side = o.side ?? 0
  const faceDirt = o.dirt ?? 0
  const loops = [wind(outer, true), ...holes.map((l) => wind(l, false))]
  const inset: Vector2[][] = []
  const S = Math.SQRT1_2

  for (const loop of loops) {
    const n = loop.length
    const ex = new Float64Array(n)
    const ey = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      const p = loop[i]
      const q = loop[(i + 1) % n]
      const dx = q[0] - p[0]
      const dy = q[1] - p[1]
      const len = Math.hypot(dx, dy) || 1
      ex[i] = dy / len
      ey[i] = -dx / len
    }
    const shrunk: Vector2[] = []
    // For each vertex: the vertex index used by the edge arriving at it, and by the edge leaving it, on each row.
    const arrive: number[][] = []
    const leave: number[][] = []
    for (let i = 0; i < n; i++) {
      const j = (i - 1 + n) % n
      const [x, y, dirt = 0] = loop[i]
      const dot = ex[j] * ex[i] + ey[j] * ey[i]
      let mx = ex[j] + ex[i]
      let my = ey[j] + ey[i]
      const miter = bevel / Math.max(0.35, 1 + dot)
      const qx = x - mx * miter
      const qy = y - my * miter
      shrunk.push(new Vector2(qx, qy))
      const rows = (nx: number, ny: number) => {
        const r: number[] = []
        if (bevel > 0) {
          r.push(m.vertex(qx, qy, z0 + h, nx * S, ny * S, S, 1, 0))
          r.push(m.vertex(x, y, z0 + h - bevel, nx * S, ny * S, S, 1, 0))
        }
        r.push(m.vertex(x, y, z0 + h - bevel, nx, ny, 0, side, dirt))
        r.push(m.vertex(x, y, z0 - h + (back ? bevel : 0), nx, ny, 0, side, dirt))
        if (bevel > 0 && back) {
          r.push(m.vertex(x, y, z0 - h + bevel, nx * S, ny * S, -S, 1, 0))
          r.push(m.vertex(qx, qy, z0 - h, nx * S, ny * S, -S, 1, 0))
        }
        return r
      }
      if (dot > CREASE) {
        const len = Math.hypot(mx, my) || 1
        mx /= len
        my /= len
        const r = rows(mx, my)
        arrive.push(r)
        leave.push(r)
      } else {
        arrive.push(rows(ex[j], ey[j]))
        leave.push(rows(ex[i], ey[i]))
      }
    }
    inset.push(shrunk)
    for (let i = 0; i < n; i++) {
      const a = leave[i]
      const b = arrive[(i + 1) % n]
      if (bevel > 0) m.quad(a[1], b[1], b[0], a[0])
      const w = bevel > 0 ? 2 : 0
      m.quad(a[w + 1], b[w + 1], b[w], a[w])
      if (bevel > 0 && back) m.quad(a[5], b[5], b[4], a[4])
    }
  }

  const faces = ShapeUtils.triangulateShape(inset[0], inset.slice(1))
  const flat = inset.flat()
  const cap = (z: number, up: 1 | -1) => {
    const base = m.count
    for (const p of flat) m.vertex(p.x, p.y, z, 0, 0, up, 0, faceDirt)
    for (const [a, b, c] of faces) {
      const pa = flat[a]
      const pb = flat[b]
      const pc = flat[c]
      const turn = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x)
      if (turn > 0 === up > 0) m.tri(base + a, base + b, base + c)
      else m.tri(base + a, base + c, base + b)
    }
  }
  cap(z0 + h, 1)
  if (back) cap(z0 - h, -1)
}

export interface TurnOptions {
  segments?: number
  /** Chamfer cut into every hard corner of the profile. */
  chamfer?: number
  /** Closed profiles make rings. Open profiles run from one end of the axis to the other. */
  closed?: boolean
  start?: number
  sweep?: number
}

/**
 * Turns a profile of [radius, z] pairs around Z.
 * Open profiles run upward in z. Closed profiles run counter-clockwise in the (radius, z) plane.
 */
export function turn(profile: readonly (readonly [r: number, z: number])[], o: TurnOptions = {}): BufferGeometry {
  const seg = o.segments ?? 48
  const sweep = o.sweep ?? Math.PI * 2
  const start = o.start ?? 0
  const closed = o.closed ?? false
  const pts = chamferProfile(closed && profileArea(profile) < 0 ? [...profile].reverse() : profile, o.chamfer ?? 0, closed)
  const n = pts.length
  const edges = closed ? n : n - 1
  const nr: number[] = []
  const nz: number[] = []
  for (let i = 0; i < edges; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    const dr = b.r - a.r
    const dz = b.z - a.z
    const len = Math.hypot(dr, dz) || 1
    nr.push(dz / len)
    nz.push(-dr / len)
  }
  const m = new Mold()
  const cos: number[] = []
  const sin: number[] = []
  for (let s = 0; s <= seg; s++) {
    cos.push(Math.cos(start + (sweep * s) / seg))
    sin.push(Math.sin(start + (sweep * s) / seg))
  }
  const blend = (i: number, j: number): [number, number] => {
    if (j < 0 || j >= edges || nr[i] * nr[j] + nz[i] * nz[j] < CREASE) return [nr[i], nz[i]]
    const x = nr[i] + nr[j]
    const y = nz[i] + nz[j]
    const len = Math.hypot(x, y) || 1
    return [x / len, y / len]
  }
  const concave = (i: number) => {
    const p = closed ? (i - 1 + edges) % edges : i - 1
    if (p < 0 || i >= edges) return 0
    return nr[p] * nz[i] - nz[p] * nr[i] < -0.35 ? 1 : 0
  }
  for (let i = 0; i < edges; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    const [ar, az] = blend(i, closed ? (i - 1 + edges) % edges : i - 1)
    const [br, bz] = blend(i, closed ? (i + 1) % edges : i + 1)
    const da = concave(i)
    const db = concave(closed ? (i + 1) % edges : i + 1)
    const row = (r: number, z: number, vr: number, vz: number, dirt: number) => {
      const first = m.count
      for (let s = 0; s <= seg; s++) m.vertex(r * cos[s], r * sin[s], z, vr * cos[s], vr * sin[s], vz, a.edge, dirt)
      return first
    }
    const lo = row(a.r, a.z, ar, az, da)
    const hi = row(b.r, b.z, br, bz, db)
    for (let s = 0; s < seg; s++) {
      if (a.r > 1e-6) m.tri(lo + s, lo + s + 1, hi + s + 1)
      if (b.r > 1e-6) m.tri(lo + s, hi + s + 1, hi + s)
    }
  }
  return m.cast()
}

function profileArea(p: readonly (readonly [number, number])[]): number {
  return signedArea(p)
}

interface ProfilePoint {
  r: number
  z: number
  /** Edge value of the segment that starts here. */
  edge: number
}

function chamferProfile(p: readonly (readonly [number, number])[], c: number, closed: boolean): ProfilePoint[] {
  const n = p.length
  const out: ProfilePoint[] = []
  for (let i = 0; i < n; i++) {
    const [r, z] = p[i]
    const prev = closed || i > 0 ? p[(i - 1 + n) % n] : null
    const next = closed || i < n - 1 ? p[(i + 1) % n] : null
    if (!prev || !next || c <= 0) {
      out.push({ r, z, edge: 0 })
      continue
    }
    const l1 = Math.hypot(r - prev[0], z - prev[1])
    const l2 = Math.hypot(next[0] - r, next[1] - z)
    const ax = (r - prev[0]) / l1
    const az = (z - prev[1]) / l1
    const bx = (next[0] - r) / l2
    const bz = (next[1] - z) / l2
    const convex = ax * bz - az * bx
    if (ax * bx + az * bz > 0.86 || convex < 0) {
      out.push({ r, z, edge: 0 })
      continue
    }
    const k = Math.min(c, l1 * 0.4, l2 * 0.4)
    out.push({ r: r - ax * k, z: z - az * k, edge: 1 })
    out.push({ r: r + bx * k, z: z + bz * k, edge: 0 })
  }
  return out
}

/** Sweeps a closed section along a path. The section's Y axis follows `up` as closely as the path allows. */
export function sweep(path: readonly Vector3[], section: readonly Pt[], up: Vector3, scale: (t: number) => number = () => 1): BufferGeometry {
  const loop = wind(section, true)
  const n = loop.length
  const m = new Mold()
  const T = new Vector3()
  const N = new Vector3()
  const B = new Vector3()
  const normals: [number, number, number, number][] = []
  for (let i = 0; i < n; i++) {
    const p = loop[(i - 1 + n) % n]
    const c = loop[i]
    const q = loop[(i + 1) % n]
    const a = [c[1] - p[1], -(c[0] - p[0])]
    const b = [q[1] - c[1], -(q[0] - c[0])]
    const la = Math.hypot(a[0], a[1]) || 1
    const lb = Math.hypot(b[0], b[1]) || 1
    a[0] /= la
    a[1] /= la
    b[0] /= lb
    b[1] /= lb
    if (a[0] * b[0] + a[1] * b[1] > CREASE) {
      const s = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1
      const x = (a[0] + b[0]) / s
      const y = (a[1] + b[1]) / s
      normals.push([x, y, x, y])
    } else normals.push([a[0], a[1], b[0], b[1]])
  }
  const last = path.length - 1
  const arrive: number[][] = []
  const leave: number[][] = []
  for (let k = 0; k <= last; k++) {
    T.subVectors(path[Math.min(last, k + 1)], path[Math.max(0, k - 1)]).normalize()
    N.crossVectors(up, T).normalize()
    B.crossVectors(T, N).normalize()
    const s = scale(k / last)
    const inRow: number[] = []
    const outRow: number[] = []
    for (let i = 0; i < n; i++) {
      const [x, y, dirt = 0] = loop[i]
      const px = path[k].x + (N.x * x + B.x * y) * s
      const py = path[k].y + (N.y * x + B.y * y) * s
      const pz = path[k].z + (N.z * x + B.z * y) * s
      const [ax, ay, bx, by] = normals[i]
      const put = (u: number, v: number) => m.vertex(px, py, pz, N.x * u + B.x * v, N.y * u + B.y * v, N.z * u + B.z * v, 0, dirt)
      const a = put(ax, ay)
      inRow.push(a)
      outRow.push(ax === bx && ay === by ? a : put(bx, by))
    }
    arrive.push(inRow)
    leave.push(outRow)
  }
  for (let k = 0; k < last; k++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      m.quad(leave[k][i], arrive[k][j], arrive[k + 1][j], leave[k + 1][i])
    }
  }
  const flat = loop.map((p) => new Vector2(p[0], p[1]))
  const faces = ShapeUtils.triangulateShape(flat, [])
  for (const end of [0, last]) {
    T.subVectors(path[Math.min(last, end + 1)], path[Math.max(0, end - 1)]).normalize()
    N.crossVectors(up, T).normalize()
    B.crossVectors(T, N).normalize()
    const s = scale(end / last)
    const d = end === 0 ? -1 : 1
    const base = m.count
    for (const p of flat)
      m.vertex(
        path[end].x + (N.x * p.x + B.x * p.y) * s,
        path[end].y + (N.y * p.x + B.y * p.y) * s,
        path[end].z + (N.z * p.x + B.z * p.y) * s,
        T.x * d,
        T.y * d,
        T.z * d,
      )
    for (const [a, b, c] of faces) {
      const t = (flat[b].x - flat[a].x) * (flat[c].y - flat[a].y) - (flat[b].y - flat[a].y) * (flat[c].x - flat[a].x)
      if (t > 0 === d > 0) m.tri(base + a, base + b, base + c)
      else m.tri(base + a, base + c, base + b)
    }
  }
  return m.cast()
}

const M = new Matrix4()
const Q = new Quaternion()
const E = new Euler()
const P = new Vector3()
const K = new Vector3()

export interface Pose {
  p?: readonly [number, number, number]
  /** Euler angles in radians, XYZ order. */
  r?: readonly [number, number, number]
  s?: number | readonly [number, number, number]
}

export function matrix(pose: Pose, target = new Matrix4()): Matrix4 {
  const { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = pose
  P.set(p[0], p[1], p[2])
  Q.setFromEuler(E.set(r[0], r[1], r[2]))
  if (typeof s === 'number') K.setScalar(s)
  else K.set(s[0], s[1], s[2])
  return target.compose(P, Q, K)
}

/** Stands a casting on its end at radius `r`, pointing outward from the Z axis at angle `a`. */
export function radial(a: number, r: number, z = 0): Matrix4 {
  return new Matrix4()
    .makeRotationZ(a)
    .multiply(new Matrix4().makeTranslation(r, 0, z))
    .multiply(new Matrix4().makeRotationY(Math.PI / 2))
}

/** Moves a casting. Changes the geometry in place and returns it. */
export function put(g: BufferGeometry, pose: Pose): BufferGeometry {
  return g.applyMatrix4(matrix(pose, M))
}

/** Joins castings into one draw call. The parts are consumed. */
export function weld(parts: BufferGeometry[]): BufferGeometry {
  let verts = 0
  let tris = 0
  for (const g of parts) {
    verts += g.getAttribute('position').count
    tris += g.getIndex()!.count
  }
  const pos = new Float32Array(verts * 3)
  const nor = new Float32Array(verts * 3)
  const wear = new Float32Array(verts * 2)
  const idx = verts > 65535 ? new Uint32Array(tris) : new Uint16Array(tris)
  let v = 0
  let t = 0
  for (const g of parts) {
    pos.set(g.getAttribute('position').array as Float32Array, v * 3)
    nor.set(g.getAttribute('normal').array as Float32Array, v * 3)
    const w = g.getAttribute('aWear')
    if (w) wear.set(w.array as Float32Array, v * 2)
    const src = g.getIndex()!.array
    for (let i = 0; i < src.length; i++) idx[t + i] = src[i] + v
    t += src.length
    v += g.getAttribute('position').count
    g.dispose()
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('normal', new BufferAttribute(nor, 3))
  g.setAttribute('aWear', new BufferAttribute(wear, 2))
  g.setIndex(new BufferAttribute(idx, 1))
  return g
}

/** Sets one wear value on a whole casting, for parts that are all bright or all dirty. */
export function rub(g: BufferGeometry, edge: number, dirt = 0): BufferGeometry {
  const w = g.getAttribute('aWear')
  for (let i = 0; i < w.count; i++) w.setXY(i, edge, dirt)
  return g
}
