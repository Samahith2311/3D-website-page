import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three'

/** Noise that wraps, so every baked sheet tiles without a seam. */
const NOISE = /* glsl */ `
  vec2 hash2(vec2 p, float per) {
    p = mod(p, per);
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
  }
  float hash1(vec2 p, float per) { return hash2(p, per).x; }
  float value(vec2 p, float per) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
    return mix(mix(hash1(i, per), hash1(i + vec2(1, 0), per), u.x),
               mix(hash1(i + vec2(0, 1), per), hash1(i + vec2(1, 1), per), u.x), u.y);
  }
  float gradient(vec2 p, float per) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
    #define G(o) dot(normalize(hash2(i + o, per) * 2. - 1. + 1e-4), f - o)
    return mix(mix(G(vec2(0, 0)), G(vec2(1, 0)), u.x), mix(G(vec2(0, 1)), G(vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p, float per, int oct) {
    float s = 0., a = .5;
    for (int i = 0; i < oct; i++) { s += a * gradient(p, per); p = p * 2. + 17.; per *= 2.; a *= .5; }
    return s;
  }
  // x: distance to the nearest cell centre, y: distance to the nearest cell border.
  vec2 cells(vec2 p, float per) {
    vec2 i = floor(p), f = fract(p), mr, mg; float d = 8.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y), r = g + hash2(i + g, per) - f; float e = dot(r, r);
      if (e < d) { d = e; mr = r; mg = g; }
    }
    float b = 8.;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      vec2 g = mg + vec2(x, y), r = g + hash2(i + g, per) - f;
      if (dot(mr - r, mr - r) > 1e-5) b = min(b, dot(.5 * (mr + r), normalize(r - mr)));
    }
    return vec2(sqrt(d), b);
  }
`

/**
 * Workshop grime for metal and enamel.
 * R broad smudges, G fine scratches, B grain, A blotches where patina starts.
 */
const GRIME = /* glsl */ `
  float scratches(vec2 uv, float n, float seed, float width) {
    vec2 p = uv * n, i = floor(p); float s = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y);
      vec2 h = hash2(i + g + seed, n), k = hash2(i + g + seed + 7.3, n);
      float a = h.x * 6.2831; vec2 dir = vec2(cos(a), sin(a));
      vec2 q = p - (i + g + k); float len = .25 + .7 * h.y;
      float along = dot(q, dir), off = abs(dot(q, vec2(-dir.y, dir.x)) + .06 * along * along);
      s = max(s, (1. - smoothstep(width * .3, width, off)) * smoothstep(len, len * .2, abs(along)) * (.35 + .65 * k.x));
    }
    return s;
  }
  vec4 sheet(vec2 uv) {
    vec2 w = vec2(fbm(uv * 4., 4., 4), fbm(uv * 4. + 9., 4., 4));
    float smudge = .5 + .9 * fbm(uv * 5. + w * .9, 5., 5);
    float s = max(scratches(uv, 7., 0., .012), max(scratches(uv, 16., 3., .02) * .8, scratches(uv, 34., 5., .035) * .55));
    float grain = .5 + .5 * gradient(uv * 256., 256.) + .25 * (hash1(floor(uv * 512.), 512.) - .5);
    float blotch = .5 + .75 * fbm(uv * 9. + w * 1.6, 9., 5);
    blotch = mix(blotch, 1. - cells(uv * 14. + w * .5, 14.).x, .28);
    return vec4(smudge, s, grain, blotch);
  }
`

/** Broken surfaces: rock crust, ice and fracture faces. R height, G cell distance, B cell borders, A ridges. */
const ROCK = /* glsl */ `
  vec4 sheet(vec2 uv) {
    vec2 w = vec2(fbm(uv * 5., 5., 4), fbm(uv * 5. + 4., 5., 4));
    float h = .5 + .85 * fbm(uv * 6. + w, 6., 6);
    vec2 c = cells(uv * 8. + w * .8, 8.);
    float r = 0., a = .5, per = 5.; vec2 p = uv * 5. + w * .6;
    for (int i = 0; i < 6; i++) { r += a * (1. - abs(gradient(p, per)) * 2.); p = p * 2. + 5.; per *= 2.; a *= .5; }
    return vec4(h, c.x, clamp(c.y * 2.4, 0., 1.), r);
  }
`

async function bake(gl: WebGLRenderer, body: string, size: number): Promise<Texture> {
  const target = new WebGLRenderTarget(size, size, {
    format: RGBAFormat,
    type: UnsignedByteType,
    colorSpace: NoColorSpace,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    anisotropy: Math.min(8, gl.capabilities.getMaxAnisotropy()),
  })
  const material = new ShaderMaterial({
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; ${NOISE} ${body} void main() { gl_FragColor = sheet(vUv); }`,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const scene = new Scene().add(quad)
  const eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  gl.setRenderTarget(target)
  const ready = gl.compileAsync(scene, eye)
  gl.setRenderTarget(null)
  await ready
  gl.setRenderTarget(target)
  gl.render(scene, eye)
  gl.setRenderTarget(null)
  quad.geometry.dispose()
  material.dispose()
  return target.texture
}

/** Uniform holders shared by every material, so sheets can be baked before or after a material exists. */
export const sheets = {
  grime: { value: null as Texture | null },
  rock: { value: null as Texture | null },
}

export async function bakeGrime(gl: WebGLRenderer) {
  sheets.grime.value ??= await bake(gl, GRIME, 1024)
}

export async function bakeRock(gl: WebGLRenderer) {
  sheets.rock.value ??= await bake(gl, ROCK, 1024)
}
