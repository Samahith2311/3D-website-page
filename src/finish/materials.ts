import { Color, MeshPhysicalMaterial, type ColorRepresentation, type IUniform, type Material } from 'three'
import { HEX, ink } from './palette'
import { sheets } from './textures'

/**
 * Two families cover almost every solid in the machine: `metal` and `enamel`.
 * Members of a family differ only by uniforms, so they share one compiled program.
 *
 * Both read the part's own coordinates (see forge/solid.ts), so grain and patina stay fixed to a wheel as it turns.
 */

const VERTEX_PARS = /* glsl */ `
  attribute vec2 aWear;
  uniform float uSeed;
  varying vec2 vWear;
  varying vec3 vPartP;
  varying vec3 vPartN;
  varying vec3 vPartX;
  varying vec3 vPartY;
  varying float vSeed;
`

const VERTEX_BODY = /* glsl */ `
  vWear = aWear;
  vPartP = position;
  vPartN = normal;
  vSeed = uSeed;
  mat3 partM = mat3(modelViewMatrix);
  #ifdef USE_INSTANCING
    partM = partM * mat3(instanceMatrix);
    vPartP *= length(instanceMatrix[0].xyz);
    // Taken from the index, so marks stay on a part when it moves.
    vSeed += fract(float(gl_InstanceID) * .7313);
  #endif
  vPartX = partM[0];
  vPartY = partM[1];
`

/** Each letter turns on its own axle, like a louvre. aPivot is the axle's x and y, and the letter's place in line. */
const LOUVRE_PARS = /* glsl */ `
  attribute vec3 aPivot;
  uniform float uTurn;
  float louvreAngle() {
    float t = clamp(uTurn * 1.6 - aPivot.z * .6, 0., 1.);
    return (1. - t * t * (3. - 2. * t)) * 1.5708;
  }
`

const FRAGMENT_PARS = /* glsl */ `
  uniform sampler2D tGrime;
  uniform float uScale;
  varying vec2 vWear;
  varying vec3 vPartP;
  varying vec3 vPartN;
  varying vec3 vPartX;
  varying vec3 vPartY;
  varying float vSeed;
  vec4 wrapped(sampler2D sheet, float s) {
    vec3 w = abs(normalize(vPartN));
    w *= w; w *= w;
    w /= w.x + w.y + w.z;
    return texture2D(sheet, vPartP.yz * s + vSeed) * w.x
         + texture2D(sheet, vPartP.zx * s + vSeed * 1.7) * w.y
         + texture2D(sheet, vPartP.xy * s + vSeed * 2.3) * w.z;
  }
  vec4 nudged(sampler2D sheet, float s, vec3 d) {
    vec3 w = abs(normalize(vPartN));
    w *= w; w *= w;
    w /= w.x + w.y + w.z;
    vec3 p = vPartP + d;
    return texture2D(sheet, p.yz * s + vSeed) * w.x
         + texture2D(sheet, p.zx * s + vSeed * 1.7) * w.y
         + texture2D(sheet, p.xy * s + vSeed * 2.3) * w.z;
  }
`

const METAL_PARS = /* glsl */ `
  uniform sampler2D tRock;
  uniform float uPatina, uTarnish, uGrain, uAniso, uSpot, uEdge;
  uniform int uFinish;
  uniform vec3 uPatinaInk, uEdgeInk, uHeat;
`

const METAL_SURFACE = /* glsl */ `
  vec4 gA = wrapped(tGrime, uScale);
  vec4 gB = wrapped(tGrime, uScale * 5.3);
  float edge = vWear.x;
  float dirt = vWear.y;
  float tarnish = uTarnish * smoothstep(.32, .74, gA.r);
  float pat = smoothstep(.56, .84, gA.a * .7 + gB.a * .3 + dirt * .36 - edge * .5 + (uPatina - 1.) * .3) * step(.001, uPatina);
  diffuseColor.rgb *= 1. - tarnish * vec3(.32, .45, .62);
  diffuseColor.rgb *= 1. - dirt * .5;
  diffuseColor.rgb = mix(diffuseColor.rgb, uPatinaInk * (.55 + gB.b * .7), pat * .88);
  diffuseColor.rgb = mix(diffuseColor.rgb, uEdgeInk, edge * uEdge);
  metalnessFactor *= 1. - pat * .92;
  roughnessFactor += (gA.r - .5) * .2 + gB.g * .14 + gA.g * .12 + tarnish * .1;
  roughnessFactor = mix(roughnessFactor, .9, pat);
  roughnessFactor = mix(roughnessFactor, .2, edge * uEdge);
  roughnessFactor = clamp(roughnessFactor, .08, 1.);
  totalEmissiveRadiance += uHeat * (dirt * dirt * (.35 + 1.3 * gB.a * gA.a * 2.));
`

/** How the tool moved across the face. Highlights stretch across the grooves it left. */
const METAL_GRAIN = /* glsl */ `
  float flatFace = smoothstep(.86, .97, abs(normalize(vPartN).z)) * (1. - vWear.x);
  vec2 q = vPartP.xy;
  vec2 across = vec2(1., 0.);
  float streak = .5;
  vec2 spot = q / uSpot;
  float spotWidth = max(fwidth(spot.x), fwidth(spot.y));
  vec2 qx = dFdx(q), qy = dFdy(q);
  if (uFinish == 1) {
    float r = length(q) + 1e-5;
    across = q / r;
    streak = textureGrad(tGrime, vec2(r * uScale * 3.7 + vSeed, vSeed), vec2(dot(qx, across) * uScale * 3.7, 0.), vec2(dot(qy, across) * uScale * 3.7, 0.)).b;
  } else if (uFinish == 2) {
    float r2 = dot(q, q) + 1e-5;
    vec2 side = vec2(-q.y, q.x);
    across = side / sqrt(r2);
    float dx = dot(qx, side) / r2, dy = dot(qy, side) / r2;
    streak = textureGrad(tGrime, vec2(atan(q.y, q.x) * 1.9099, vSeed), vec2(dx, 0.) * 1.9099, vec2(dy, 0.) * 1.9099).b;
  } else if (uFinish == 3) {
    vec2 cell = floor(spot), centre = spot;
    float top = -1e6;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 id = cell + vec2(i, j);
      vec2 c = id + vec2(.5 + .5 * mod(id.y, 2.), .5);
      float order = id.y * 512. + id.x;
      if (distance(spot, c) < .78 && order > top) { top = order; centre = c; }
    }
    vec2 d = spot - centre;
    across = normalize(d + 1e-4);
    streak = textureGrad(tGrime, vec2(length(d) * .6, top * .137), qx / uSpot * .6, qy / uSpot * .6).b;
    flatFace *= 1. - smoothstep(.18, .5, spotWidth);
  } else if (uFinish == 4) {
    float s = spot.x;
    across = vec2(cos(s * 3.1416), .35);
    across = normalize(across);
    streak = .5 + (fract(s) - .5) * .9 * (1. - smoothstep(.2, .6, spotWidth));
  } else if (uFinish == 5) {
    across = vec2(0., 1.);
    streak = textureGrad(tGrime, vec2(q.x * uScale * .09, q.y * uScale * 3.7) + vSeed, vec2(qx.x * .09, qx.y * 3.7) * uScale, vec2(qy.x * .09, qy.y * 3.7) * uScale).b;
  } else if (uFinish == 6) {
    // Hammer marks: shallow bowls that overlap. Height differences across the screen give the slope.
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
    vec3 sx = cross(py, normal), sy = cross(normal, px);
    float det = dot(px, sx);
    vec3 ax = dFdx(vPartP), ay = dFdy(vPartP);
    float h = wrapped(tRock, uSpot).g;
    float hx = nudged(tRock, uSpot, ax).g - h, hy = nudged(tRock, uSpot, ay).g - h;
    normal = normalize(abs(det) * normal - sign(det) * (hx * sx + hy * sy) * uGrain);
    flatFace = 0.;
  } else flatFace = 0.;
  vec3 grainT = normalize(vPartX) * across.x + normalize(vPartY) * across.y;
  normal = normalize(normal + grainT * (streak - .5) * uGrain * flatFace);
  grainT = normalize(grainT - normal * dot(grainT, normal) + 1e-5);
`

const METAL_BRDF = /* glsl */ `
  material.anisotropy = uAniso * flatFace * (1. - pat);
  material.alphaT = mix(pow2(material.roughness), 1., pow2(material.anisotropy));
  material.anisotropyT = grainT;
  material.anisotropyB = cross(normal, grainT);
`

const ENAMEL_PARS = /* glsl */ `
  uniform sampler2D tRock;
  uniform float uMottle, uCrackle, uRim, uGlow, uDeep, uMap;
  uniform vec3 uRimInk, uDeepInk, uMapInk;
`

const ENAMEL_SURFACE = /* glsl */ `
  vec4 gA = wrapped(tGrime, uScale);
  float metalPart = smoothstep(.35, .65, vWear.x) * uRim;
  float crack = uCrackle > 0. ? (1. - smoothstep(.0, .09, wrapped(tRock, uScale * 1.4).b)) * uCrackle : 0.;
  diffuseColor.rgb = mix(diffuseColor.rgb, uDeepInk, vWear.y * uDeep);
  if (uMap > 0.) {
    // A painted globe: second enamel for the land, and a wire along the coast that keeps the two apart.
    float land = wrapped(tGrime, uMap).a + (wrapped(tGrime, uMap * 3.1).a - .5) * .22;
    float wire = fwidth(land) + .006;
    diffuseColor.rgb = mix(diffuseColor.rgb, uMapInk, smoothstep(-wire * .5, wire * .5, land - .54));
    metalPart = max(metalPart, 1. - smoothstep(wire * .6, wire * 1.5, abs(land - .54)));
  }
  diffuseColor.rgb *= 1. + (gA.r - .5) * uMottle;
  diffuseColor.rgb *= 1. - crack * .55 - smoothstep(.7, 1., gA.g) * .08;
  diffuseColor.rgb = mix(diffuseColor.rgb, uRimInk, metalPart);
  metalnessFactor = mix(metalnessFactor, 1., metalPart);
  roughnessFactor = mix(roughnessFactor + (gA.b - .5) * .06, .24 + gA.r * .12, metalPart);
  totalEmissiveRadiance += diffuseColor.rgb * uGlow * (1. - metalPart);
`

const ENAMEL_BRDF = /* glsl */ `
  #ifdef USE_CLEARCOAT
    material.clearcoat *= 1. - metalPart;
  #endif
`

const FINISH = { plain: 0, turned: 1, sunray: 2, perlage: 3, stripes: 4, straight: 5, hammered: 6 } as const
export type Finish = keyof typeof FINISH

export interface MetalSpec {
  color?: ColorRepresentation
  roughness?: number
  finish?: Finish
  /** 0 is freshly made, 1 is centuries of neglect. */
  patina?: number
  tarnish?: number
  /** Depth of tool marks, and how strongly they stretch highlights. */
  grain?: number
  anisotropy?: number
  /** Size of a perlage spot or stripe, in local units. */
  spot?: number
  /** How bright chamfers are rubbed, and the metal that shows there. */
  edge?: number
  edgeInk?: ColorRepresentation
  /** Texture repeats per local unit. Small parts need a larger number. */
  scale?: number
  /** Light given off where the casting marks dirt, for steel that touches fire. */
  heat?: Color
}

type Uniforms = Record<string, IUniform>

export function metal(spec: MetalSpec = {}): MeshPhysicalMaterial {
  const color = new Color(spec.color ?? HEX.brass)
  const m = new MeshPhysicalMaterial({ color, metalness: 1, roughness: spec.roughness ?? 0.36, anisotropy: 0.5 })
  const uniforms: Uniforms = {
    tGrime: sheets.grime,
    tRock: sheets.rock,
    uHeat: { value: spec.heat ?? new Color(0, 0, 0) },
    uSeed: { value: 0 },
    uScale: { value: spec.scale ?? 0.11 },
    uPatina: { value: spec.patina ?? 0.35 },
    uTarnish: { value: spec.tarnish ?? 0.6 },
    uGrain: { value: spec.grain ?? 0.16 },
    uAniso: { value: spec.anisotropy ?? 0.72 },
    uSpot: { value: spec.spot ?? 1 },
    uEdge: { value: spec.edge ?? 0.8 },
    uFinish: { value: FINISH[spec.finish ?? 'plain'] },
    uPatinaInk: { value: ink('verdigris').multiplyScalar(0.75) },
    uEdgeInk: { value: new Color(spec.edgeInk ?? color).lerp(new Color('#ffffff'), spec.edgeInk ? 0 : 0.16) },
  }
  m.userData.uniforms = uniforms
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_BODY}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}\n${METAL_PARS}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${METAL_SURFACE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${METAL_GRAIN}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${METAL_BRDF}`)
  }
  m.customProgramCacheKey = () => 'orrery-metal'
  return m
}

export interface EnamelSpec {
  color?: ColorRepresentation
  roughness?: number
  /** Uneven colour from the firing. */
  mottle?: number
  crackle?: number
  /** 1 leaves chamfers and side walls as bare metal, the way champlevé enamel sits in brass. */
  rim?: number
  rimInk?: ColorRepresentation
  /** Second colour, laid where the casting marks depth. */
  deep?: ColorRepresentation
  /** Paints a map in a third colour. The number sets the size of the land. */
  map?: number
  mapInk?: ColorRepresentation
  /** Self light, so letters stay readable in the dark. */
  glow?: number
  clearcoat?: number
  scale?: number
  /** Letters that turn like louvres. */
  louvre?: boolean
}

export function enamel(spec: EnamelSpec = {}): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: spec.color ?? HEX.ivory,
    metalness: 0,
    roughness: spec.roughness ?? 0.42,
    clearcoat: spec.clearcoat ?? 0.9,
    clearcoatRoughness: 0.08,
  })
  const uniforms: Uniforms = {
    tGrime: sheets.grime,
    tRock: sheets.rock,
    uSeed: { value: 0 },
    uScale: { value: spec.scale ?? 0.2 },
    uMottle: { value: spec.mottle ?? 0.22 },
    uCrackle: { value: spec.crackle ?? 0 },
    uRim: { value: spec.rim ?? 1 },
    uRimInk: { value: new Color(spec.rimInk ?? HEX.brass) },
    uGlow: { value: spec.glow ?? 0 },
    uDeep: { value: spec.deep === undefined ? 0 : 1 },
    uDeepInk: { value: new Color(spec.deep ?? HEX.ivory) },
    uMap: { value: spec.map ?? 0 },
    uMapInk: { value: new Color(spec.mapInk ?? HEX.verdigris) },
    uTurn: { value: 1 },
  }
  m.userData.uniforms = uniforms
  const louvre = spec.louvre ?? false
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}${louvre ? LOUVRE_PARS : ''}`)
      .replace(
        '#include <beginnormal_vertex>',
        louvre
          ? /* glsl */ `#include <beginnormal_vertex>
            float louvreA = louvreAngle(), louvreC = cos(louvreA), louvreS = sin(louvreA);
            objectNormal = vec3(objectNormal.x * louvreC + objectNormal.z * louvreS, objectNormal.y, objectNormal.z * louvreC - objectNormal.x * louvreS);`
          : '#include <beginnormal_vertex>',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${VERTEX_BODY}${
          louvre
            ? /* glsl */ `
            float louvreX = transformed.x - aPivot.x;
            // Fully closed letters collapse to nothing, so an edge-on line never lingers.
            float louvreK = smoothstep(1.5707, 1.35, louvreA);
            transformed.x = aPivot.x + (louvreX * louvreC + transformed.z * louvreS) * louvreK;
            transformed.y = aPivot.y + (transformed.y - aPivot.y) * louvreK;
            transformed.z = (transformed.z * louvreC - louvreX * louvreS) * louvreK;`
            : ''
        }`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}\n${ENAMEL_PARS}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${ENAMEL_SURFACE}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${ENAMEL_BRDF}`)
  }
  m.customProgramCacheKey = () => (louvre ? 'orrery-louvre' : 'orrery-enamel')
  return m
}

/**
 * A copy that shares the original's uniforms. three.js builds one program for single parts and another for repeated
 * ones, and picks again every time one material goes from the first kind to the second. A twin ends that.
 */
export function twin<T extends Material>(m: T): T {
  const data = m.userData
  m.userData = {}
  const t = m.clone() as T
  m.userData = t.userData = data
  t.onBeforeCompile = m.onBeforeCompile
  t.customProgramCacheKey = m.customProgramCacheKey
  if (m instanceof MeshPhysicalMaterial && t instanceof MeshPhysicalMaterial) t.envMapRotation = m.envMapRotation
  return t
}

/** Typed access to a material's own uniforms. */
export const knobs = (m: { userData: Record<string, unknown> }) => m.userData.uniforms as Uniforms

const lazy = <T>(make: () => T) => {
  let v: T | undefined
  return () => (v ??= make())
}

/** The stock room. Chapters share these, so the same brass is the same brass everywhere. */
export const stock = {
  /** Wheel faces: concentric tool marks. */
  wheel: lazy(() => metal({ finish: 'turned', patina: 0.55, tarnish: 0.7, roughness: 0.38 })),
  /** Long parts and frames: straight grain. */
  bar: lazy(() => metal({ finish: 'straight', patina: 0.6, tarnish: 0.75, roughness: 0.42 })),
  /** Turned pillars, collars and rings. */
  lathe: lazy(() => metal({ patina: 0.5, tarnish: 0.65, roughness: 0.34 })),
  /** Main plates. */
  plate: lazy(() => metal({ finish: 'perlage', patina: 0.45, tarnish: 0.6, roughness: 0.36, spot: 1.6, anisotropy: 0.8 })),
  steel: lazy(() => metal({ color: '#4a4d50', roughness: 0.42, patina: 0, tarnish: 0.35, finish: 'straight', edgeInk: '#9a9a96', edge: 0.7 })),
  black: lazy(() => metal({ color: '#1d1f21', roughness: 0.5, patina: 0.12, tarnish: 0.3, edgeInk: '#6d6a62', edge: 0.65 })),
  blued: lazy(() => metal({ color: HEX.blued, roughness: 0.22, patina: 0, tarnish: 0.1, edgeInk: '#5f7fb8', edge: 0.6, scale: 0.8 })),
  ivory: lazy(() => enamel({ crackle: 0.5 })),
  ruby: lazy(() => {
    const m = new MeshPhysicalMaterial({ color: HEX.ruby, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, emissive: HEX.ruby, emissiveIntensity: 0.35 })
    return m
  }),
}
