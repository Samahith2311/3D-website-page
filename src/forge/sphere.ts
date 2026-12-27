import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three'
import type { Pt } from './solid'

/**
 * Plates for globes. A part is drawn flat, cast like any other plate, then bent onto a sphere.
 * This keeps chamfers, holes and wear exactly as they are on flat work.
 */

/** Splits long edges until every triangle is small enough to bend smoothly. */
export function refine(g: BufferGeometry, max: number, passes = 6): BufferGeometry {
  const pos = Array.from(g.getAttribute('position').array)
  const nor = Array.from(g.getAttribute('normal').array)
  const wear = Array.from(g.getAttribute('aWear').array)
  let idx = Array.from(g.getIndex()!.array)
  const limit = max * max

  for (let pass = 0; pass < passes; pass++) {
    const made = new Map<number, number>()
    const split = (a: number, b: number): number => {
      const dx = pos[a * 3] - pos[b * 3]
      const dy = pos[a * 3 + 1] - pos[b * 3 + 1]
      const dz = pos[a * 3 + 2] - pos[b * 3 + 2]
      if (dx * dx + dy * dy + dz * dz <= limit) return -1
      const key = a < b ? a * 4194304 + b : b * 4194304 + a
      const known = made.get(key)
      if (known !== undefined) return known
      const at = pos.length / 3
      let nx = nor[a * 3] + nor[b * 3]
      let ny = nor[a * 3 + 1] + nor[b * 3 + 1]
      let nz = nor[a * 3 + 2] + nor[b * 3 + 2]
      const l = Math.hypot(nx, ny, nz) || 1
      nx /= l
      ny /= l
      nz /= l
      for (let k = 0; k < 3; k++) pos.push((pos[a * 3 + k] + pos[b * 3 + k]) / 2)
      nor.push(nx, ny, nz)
      wear.push((wear[a * 2] + wear[b * 2]) / 2, (wear[a * 2 + 1] + wear[b * 2 + 1]) / 2)
      made.set(key, at)
      return at
    }
    const next: number[] = []
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t]
      const b = idx[t + 1]
      const c = idx[t + 2]
      const ab = split(a, b)
      const bc = split(b, c)
      const ca = split(c, a)
      const code = (ab < 0 ? 0 : 1) | (bc < 0 ? 0 : 2) | (ca < 0 ? 0 : 4)
      if (code === 0) next.push(a, b, c)
      else if (code === 1) next.push(a, ab, c, ab, b, c)
      else if (code === 2) next.push(a, b, bc, a, bc, c)
      else if (code === 4) next.push(a, b, ca, ca, b, c)
      else if (code === 3) next.push(ab, b, bc, a, ab, bc, a, bc, c)
      else if (code === 6) next.push(bc, c, ca, a, b, bc, a, bc, ca)
      else if (code === 5) next.push(a, ab, ca, ab, b, c, ab, c, ca)
      else next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca)
    }
    idx = next
    if (made.size === 0) break
  }

  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  out.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  out.setAttribute('aWear', new BufferAttribute(new Float32Array(wear), 2))
  out.setIndex(pos.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(idx), 1) : new BufferAttribute(new Uint16Array(idx), 1))
  g.dispose()
  return out
}

/** Bends a flat plate onto a sphere of radius `r`. Its origin lands on +Z, and its thickness points outward. */
export function wrap(g: BufferGeometry, r: number, max = r * 0.09): BufferGeometry {
  const out = refine(g, max)
  const p = out.getAttribute('position').array as Float32Array
  const n = out.getAttribute('normal').array as Float32Array
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i]
    const y = p[i + 1]
    const h = r + p[i + 2]
    const flat = Math.hypot(x, y)
    const ux = flat > 1e-7 ? x / flat : 1
    const uy = flat > 1e-7 ? y / flat : 0
    const s = Math.sin(flat / r)
    const c = Math.cos(flat / r)
    p[i] = ux * s * h
    p[i + 1] = uy * s * h
    p[i + 2] = c * h
    const along = n[i] * ux + n[i + 1] * uy
    const side = -n[i] * uy + n[i + 1] * ux
    const up = n[i + 2]
    n[i] = ux * s * up + ux * c * along - uy * side
    n[i + 1] = uy * s * up + uy * c * along + ux * side
    n[i + 2] = c * up - s * along
  }
  return out
}

/** The frame a plate is drawn in: +Z along `mid`, +Y as near to `up` as it can be. */
export function seat(mid: Vector3, up = new Vector3(0, 1, 0)): Matrix4 {
  const z = mid.clone().normalize()
  const x = new Vector3().crossVectors(up, z)
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0)
  x.normalize()
  return new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z)
}

/** Moves every side of a spherical polygon inward by an angle. Corners must run counter-clockwise seen from outside. */
export function inset(corners: readonly Vector3[], angle: number): Vector3[] {
  const n = corners.length
  const sides = corners.map((c, i) => new Vector3().crossVectors(c, corners[(i + 1) % n]).normalize())
  return corners.map((c, i) => {
    const a = sides[(i - 1 + n) % n]
    const b = sides[i]
    const push = Math.sin(angle) / (1 + a.dot(b))
    const shift = a.clone().add(b).multiplyScalar(push)
    return c
      .clone()
      .multiplyScalar(Math.sqrt(Math.max(0.05, 1 - shift.lengthSq())))
      .add(shift)
      .normalize()
  })
}

export interface UnrollOptions {
  /** Distance from each corner at which it starts to round, as an angle. */
  round?: number
  /** Points along each side. */
  along?: number
  /** Moves points along a side in or out, for sawn or broken edges. */
  ragged?: (side: number, t: number) => number
}

/** Draws a spherical polygon flat, in the frame from `seat`, ready for `plate` and `wrap`. */
export function unroll(corners: readonly Vector3[], frame: Matrix4, r: number, o: UnrollOptions = {}): Pt[] {
  const n = corners.length
  const x = new Vector3().setFromMatrixColumn(frame, 0)
  const y = new Vector3().setFromMatrixColumn(frame, 1)
  const z = new Vector3().setFromMatrixColumn(frame, 2)
  const along = o.along ?? 8
  const out: Pt[] = []
  const p = new Vector3()
  const lay = (v: Vector3) => {
    const d = Math.acos(Math.min(1, v.dot(z)))
    const a = v.dot(x)
    const b = v.dot(y)
    const l = Math.hypot(a, b) || 1
    out.push([(a / l) * d * r, (b / l) * d * r])
  }
  for (let i = 0; i < n; i++) {
    const before = corners[(i - 1 + n) % n]
    const c = corners[i]
    const after = corners[(i + 1) % n]
    const l0 = c.angleTo(before)
    const l1 = c.angleTo(after)
    const round = Math.min(o.round ?? 0, l0 * 0.45, l1 * 0.45)
    const from = c.clone().lerp(before, round / l0).normalize()
    const to = c.clone().lerp(after, round / l1).normalize()
    if (round > 0) {
      for (let k = 0; k <= 4; k++) {
        const t = k / 4
        p.set(0, 0, 0)
          .addScaledVector(from, (1 - t) ** 2)
          .addScaledVector(c, 2 * t * (1 - t))
          .addScaledVector(to, t * t)
          .normalize()
        lay(p)
      }
    } else lay(c)
    const next = corners[(i + 2) % n]
    const l2 = Math.min(o.round ?? 0, l1 * 0.45, after.angleTo(next) * 0.45)
    const end = after.clone().lerp(c, l2 / l1).normalize()
    const side = new Vector3().crossVectors(c, after).normalize()
    for (let k = 1; k < along; k++) {
      const t = k / along
      p.copy(to).lerp(end, t).normalize()
      if (o.ragged) p.addScaledVector(side, o.ragged(i, t)).normalize()
      lay(p)
    }
  }
  return out
}

/** The region of a sphere closest to one of several points: a spherical Voronoi cell, counter-clockwise. */
export function cell(points: readonly Vector3[], index: number, reach = 1.2): Vector3[] {
  const c = points[index]
  const frame = seat(c)
  const x = new Vector3().setFromMatrixColumn(frame, 0)
  const y = new Vector3().setFromMatrixColumn(frame, 1)
  let poly = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2
    return c
      .clone()
      .multiplyScalar(Math.cos(reach))
      .addScaledVector(x, Math.cos(a) * Math.sin(reach))
      .addScaledVector(y, Math.sin(a) * Math.sin(reach))
  })
  const cut = new Vector3()
  for (let j = 0; j < points.length; j++) {
    if (j === index) continue
    cut.subVectors(c, points[j])
    const next: Vector3[] = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]
      const b = poly[(i + 1) % poly.length]
      const da = a.dot(cut)
      const db = b.dot(cut)
      if (da >= 0) next.push(a)
      if (da >= 0 !== db >= 0) next.push(a.clone().multiplyScalar(-db).addScaledVector(b, da).multiplyScalar(da >= 0 ? 1 : -1).normalize())
    }
    poly = next
  }
  // Corners that almost touch make needles when they are chamfered.
  return poly.filter((p, i) => p.angleTo(poly[(i + 1) % poly.length]) > 0.03)
}
