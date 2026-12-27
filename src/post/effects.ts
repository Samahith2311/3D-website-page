import { Effect, EffectAttribute, Pass, ShaderPass } from 'postprocessing'
import { HalfFloatType, Matrix4, NearestFilter, ShaderMaterial, Uniform, Vector3, WebGLRenderTarget, type Camera, type Scene, type Texture, type WebGLRenderer } from 'three'
import { sheets } from '../finish/textures'
import { FILM } from './film'

/** Interface parts live on this layer. They are drawn after depth of field, lit by the same lights. */
export const HUD_LAYER = 1

/** Air is only looked at this far. Beyond it, all distances count as equal. */
const FAR = '96.'

/**
 * Follows the key light through its real shadow map, so spokes and tracery slice the beams.
 *
 * Drawn at half size. Every three by three pixels share nine sets of steps, each a ninth of a step apart,
 * and the mixing below averages exactly three by three of them. What is left is smooth, with no pattern in it.
 */
const MARCH = /* glsl */ `
  uniform sampler2DShadow uShadow;
  uniform sampler2D tDepth, tGrime, uGlass;
  uniform mat4 uShadowM, uInvProj, uCamWorld;
  uniform vec3 uKeyP, uKeyD, uKeyInk;
  uniform float uShaft, uMouth, uSlope, uReach, uTime;
  varying vec2 vUv;

  void main() {
    vec4 v = uInvProj * vec4(vec3(vUv, textureLod(tDepth, vUv, 0.).r) * 2. - 1., 1.);
    vec3 ro = uCamWorld[3].xyz;
    vec3 rd = (uCamWorld * vec4(v.xyz / v.w, 1.)).xyz - ro;
    float d = length(rd);
    rd /= d;
    d = min(d, ${FAR});
    float dt = d / float(STEPS);
    vec2 cell = mod(floor(gl_FragCoord.xy), 3.);
    float jitter = (cell.x * 3. + mod(cell.y * 2. + cell.x, 3.) + .5) / 9.;
    vec3 sum = vec3(0.);
    for (int i = 0; i < STEPS; i++) {
      vec3 p = ro + rd * dt * (float(i) + jitter);
      vec3 l = p - uKeyP;
      float ld = length(l);
      float way = dot(l, uKeyD);
      float wide = uMouth + way * uSlope;
      float inside = step(0., way) * smoothstep(wide, wide * .72, length(l - uKeyD * way));
      // Light from a wide mouth runs side by side instead of spreading from a point.
      l = normalize(l + uKeyD * uMouth * 40.);
      vec4 sc = uShadowM * vec4(p, 1.);
      sc.xyz /= sc.w;
      // Only a part of a wide mouth is covered by the shadow map. The rest is open air.
      vec2 on = step(abs(sc.xy - .5), vec2(.5));
      float known = on.x * on.y;
      float lit = mix(1., textureLod(uShadow, vec3(sc.xy, sc.z - .0004), 0.), known);
      vec3 tint = mix(vec3(1.), textureLod(uGlass, sc.xy, 0.).rgb, known);
      float mote = textureLod(tGrime, p.zy * .021 + vec2(uTime * .013, 0.), 2.).a;
      // Dust throws light mostly forward, so a beam is brightest when it comes toward the eye.
      float ahead = 1.49 + 1.2 * dot(l, rd);
      float phase = .3 + .72 / (ahead * sqrt(ahead));
      float spread = min(uReach / ld, 1.6);
      sum += tint * (lit * inside * (.35 + mote * 1.1) * phase * spread * spread);
    }
    vec3 beam = uKeyInk * sum * (dt * uShaft * .0105);
    // Thick light saturates instead of growing without end, so shapes stay readable inside it.
    float most = max(max(beam.r, max(beam.g, beam.b)), 1e-4);
    gl_FragColor = vec4(beam * (1. - exp(-most / .8)) * .8 / most, d);
  }
`

/**
 * Air in the workshop.
 *
 * Lamp glow uses the closed-form in-scatter of a point light, cut off at the first solid surface.
 * Beams from the key light are mixed in from the half size picture above, but never across an edge in depth.
 */
export class HazeEffect extends Effect {
  private readonly beam = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false })
  private readonly march: ShaderPass

  constructor() {
    super(
      'HazeEffect',
      /* glsl */ `
      uniform sampler2D tBeam;
      uniform mat4 uInvProj, uCamWorld;
      uniform vec3 uLampInk;
      uniform float uHaze, uShaft;

      float glow(vec3 ro, vec3 rd, float d) {
        float b = dot(rd, ro);
        float s = inversesqrt(max(dot(ro, ro) - b * b, 9.));
        return s * (atan((d + b) * s) - atan(b * s));
      }

      vec3 beams(vec2 uv, float d) {
        ivec2 last = textureSize(tBeam, 0) - 1;
        // A window three texels wide, centred on this pixel.
        vec2 edge = uv * vec2(last + 1) - 1.5;
        ivec2 from = ivec2(floor(edge));
        vec2 f = fract(edge);
        vec3 sum = vec3(0.);
        float all = 0.;
        for (int y = 0; y < 4; y++) {
          for (int x = 0; x < 4; x++) {
            vec4 s = texelFetch(tBeam, clamp(from + ivec2(x, y), ivec2(0), last), 0);
            float off = (s.a - d) / d * 28.;
            float w = (x == 0 ? 1. - f.x : x == 3 ? f.x : 1.) * (y == 0 ? 1. - f.y : y == 3 ? f.y : 1.);
            w *= 1e-4 + 1. / (1. + off * off);
            sum += s.rgb * w;
            all += w;
          }
        }
        return sum / max(all, 1e-6);
      }

      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec4 v = uInvProj * vec4(vec3(uv, depth) * 2. - 1., 1.);
        vec3 hit = (uCamWorld * vec4(v.xyz / v.w, 1.)).xyz;
        vec3 ro = uCamWorld[3].xyz;
        vec3 rd = hit - ro;
        float d = length(rd);
        rd /= d;
        vec3 air = uLampInk * glow(ro, rd, min(d, 420.)) * uHaze;
        #ifdef BEAMS
        if (uShaft > .01) air += beams(uv, min(d, ${FAR}));
        #endif
        outputColor = vec4(inputColor.rgb + air, inputColor.a);
      }
    `,
      {
        attributes: EffectAttribute.DEPTH,
        defines: new Map([['BEAMS', '1']]),
        uniforms: new Map<string, Uniform>([
          ['uShadow', new Uniform<Texture | null>(null)],
          ['tGrime', sheets.grime as Uniform],
          ['uGlass', new Uniform<Texture | null>(null)],
          ['uShadowM', new Uniform(new Matrix4())],
          ['uInvProj', new Uniform(new Matrix4())],
          ['uCamWorld', new Uniform(new Matrix4())],
          ['uLampInk', new Uniform(new Vector3(1, 0.62, 0.28))],
          ['uKeyP', new Uniform(new Vector3())],
          ['uKeyD', new Uniform(new Vector3(0, 0, -1))],
          ['uKeyInk', new Uniform(new Vector3(1, 0.7, 0.4))],
          ['uHaze', new Uniform(0)],
          ['uShaft', new Uniform(0)],
          ['uMouth', new Uniform(0)],
          ['uSlope', new Uniform(0.4)],
          ['uReach', new Uniform(60)],
          ['uTime', new Uniform(0)],
          ['tDepth', new Uniform<Texture | null>(null)],
          ['tBeam', new Uniform<Texture | null>(null)],
        ]),
      },
    )
    this.uniforms.get('tBeam')!.value = this.beam.texture
    this.march = new ShaderPass(
      new ShaderMaterial({
        // Both programs read the same values.
        uniforms: Object.fromEntries(this.uniforms),
        defines: { STEPS: 24 },
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }',
        fragmentShader: MARCH,
      }),
    )
  }

  /** The step count is compiled in, because graphics drivers unroll a loop of known length. */
  set steps(n: number) {
    const m = this.march.fullscreenMaterial as ShaderMaterial
    if (n > 0 && m.defines.STEPS !== n) {
      m.defines.STEPS = n
      m.needsUpdate = true
    }
    if (n > 0 === this.defines.has('BEAMS')) return
    if (n > 0) this.defines.set('BEAMS', '1')
    else this.defines.delete('BEAMS')
    this.setChanged()
  }

  override setDepthTexture(depth: Texture) {
    this.uniforms.get('tDepth')!.value = depth
  }

  override setSize(width: number, height: number) {
    this.beam.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
  }

  override update(gl: WebGLRenderer) {
    if (this.defines.has('BEAMS') && this.uniforms.get('uShaft')!.value > 0.01) this.march.render(gl, null, this.beam)
  }

  override dispose() {
    super.dispose()
    this.beam.dispose()
    this.march.dispose()
  }
}

/** Last step: vignette, film curve, a small split tone, grain, and the dip used when motion is reduced. */
export class FinishEffect extends Effect {
  constructor() {
    super(
      'FinishEffect',
      /* glsl */ `
      uniform float uGain, uDip, uGrain, uTime, uAspect;

      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }

      ${FILM}

      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = develop(inputColor.rgb * uGain * (1. - uDip), uv, uAspect);
        float y = dot(c, vec3(.2126, .7152, .0722));
        // Grain is added to perceived brightness, so it looks equal in shadows and highlights.
        vec3 g = sqrt(max(c, 0.));
        float l = sqrt(max(y, 0.));
        g += (hash(gl_FragCoord.xy + fract(uTime) * 311.) + hash(gl_FragCoord.xy + fract(uTime) * 173. + 57.) - 1.) * uGrain * smoothstep(.02, .3, l) * (1.1 - .6 * l);
        c = g * g;
        outputColor = vec4(clamp(c, 0., 1.), 1.);
      }
    `,
      {
        uniforms: new Map<string, Uniform>([
          ['uGain', new Uniform(1)],
          ['uDip', new Uniform(0)],
          ['uGrain', new Uniform(0.035)],
          ['uTime', new Uniform(0)],
          ['uAspect', new Uniform(1.78)],
        ]),
      },
    )
  }
}

/** Draws the interface layer over the finished picture. Same scene, same lights, fresh depth. */
export class HudPass extends Pass {
  private readonly world: Scene
  private readonly eye: Camera
  private readonly light: (on: boolean) => void

  /** `light` is called with true before the interface is drawn, and with false after it. */
  constructor(scene: Scene, camera: Camera, light: (on: boolean) => void) {
    super('HudPass')
    this.world = scene
    this.eye = camera
    this.light = light
    this.needsSwap = false
  }

  override render(gl: WebGLRenderer, input: WebGLRenderTarget | null) {
    const mask = this.eye.layers.mask
    const fog = this.world.fog
    this.eye.layers.set(HUD_LAYER)
    this.light(true)
    gl.setRenderTarget(this.renderToScreen ? null : input)
    gl.clearDepth()
    gl.render(this.world, this.eye)
    this.light(false)
    this.eye.layers.mask = mask
    this.world.fog = fog
  }
}
