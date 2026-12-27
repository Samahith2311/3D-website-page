import { Effect, EffectAttribute, Pass } from 'postprocessing'
import { Matrix4, Uniform, Vector3, type Camera, type Scene, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three'
import { sheets } from '../finish/textures'

/** Interface parts live on this layer. They are drawn after depth of field, lit by the same lights. */
export const HUD_LAYER = 1

/**
 * Air in the workshop.
 *
 * Lamp glow uses the closed-form in-scatter of a point light, cut off at the first solid surface.
 * Shafts from the key light are marched through its real shadow map, so spokes and tracery slice them.
 */
export class HazeEffect extends Effect {
  constructor() {
    super(
      'HazeEffect',
      /* glsl */ `
      uniform sampler2DShadow uShadow;
      uniform sampler2D tGrime, uGlass;
      uniform mat4 uShadowM, uInvProj, uCamWorld;
      uniform vec3 uLampInk, uKeyP, uKeyD, uKeyInk;
      uniform float uHaze, uShaft, uCone, uReach, uTime;

      float glow(vec3 ro, vec3 rd, float d) {
        float b = dot(rd, ro);
        float s = inversesqrt(max(dot(ro, ro) - b * b, 9.));
        return s * (atan((d + b) * s) - atan(b * s));
      }

      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec4 v = uInvProj * vec4(vec3(uv, depth) * 2. - 1., 1.);
        vec3 hit = (uCamWorld * vec4(v.xyz / v.w, 1.)).xyz;
        vec3 ro = uCamWorld[3].xyz;
        vec3 rd = hit - ro;
        float d = length(rd);
        rd /= d;
        vec3 air = uLampInk * glow(ro, rd, min(d, 420.)) * uHaze;

        #if HAZE_STEPS > 0
        if (uShaft > .01) {
          float far = min(d, 84.);
          float dt = far / float(HAZE_STEPS);
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uTime);
          vec3 sum = vec3(0.);
          for (int i = 0; i < HAZE_STEPS; i++) {
            vec3 p = ro + rd * dt * (float(i) + jitter);
            vec3 l = p - uKeyP;
            float ld = length(l);
            l /= ld;
            float c = dot(l, uKeyD);
            vec4 sc = uShadowM * vec4(p, 1.);
            sc.xyz /= sc.w;
            float lit = textureLod(uShadow, vec3(sc.xy, sc.z - .0004), 0.);
            vec3 tint = textureLod(uGlass, sc.xy, 0.).rgb;
            float mote = textureLod(tGrime, p.zy * .021 + vec2(uTime * .013, 0.), 2.).a;
            // Dust throws light mostly forward, so a beam is brightest when it comes toward the eye.
            float ahead = 1.49 + 1.2 * dot(l, rd);
            float phase = .3 + .72 / (ahead * sqrt(ahead));
            float spread = min(uReach / ld, 1.6);
            sum += tint * (lit * smoothstep(uCone, mix(uCone, 1., .45), c) * (.35 + mote * 1.1) * phase * spread * spread);
          }
          vec3 beam = uKeyInk * sum * (dt * uShaft * .0105);
          // Thick light saturates instead of growing without end, so shapes stay readable inside it.
          float most = max(max(beam.r, max(beam.g, beam.b)), 1e-4);
          air += beam * (1. - exp(-most / .8)) * .8 / most;
        }
        #endif
        outputColor = vec4(inputColor.rgb + air, inputColor.a);
      }
    `,
      {
        attributes: EffectAttribute.DEPTH,
        defines: new Map([['HAZE_STEPS', '24']]),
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
          ['uCone', new Uniform(0.9)],
          ['uReach', new Uniform(60)],
          ['uTime', new Uniform(0)],
        ]),
      },
    )
  }

  /** The step count is compiled in, because graphics drivers unroll a loop of known length. */
  set steps(n: number) {
    if (this.defines.get('HAZE_STEPS') === String(n)) return
    this.defines.set('HAZE_STEPS', String(n))
    this.setChanged()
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

      vec3 film(vec3 c) {
        const mat3 A = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777);
        const mat3 B = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
        c = A * c;
        c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
        return clamp(B * c, 0., 1.);
      }

      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = max(inputColor.rgb, 0.) * uGain;
        vec2 q = (uv - .5) * vec2(mix(1., uAspect, .4), 1.);
        c *= mix(1., smoothstep(1.02, .22, length(q)), .72);
        c *= 1. - uDip;
        c = film(c * 1.12);
        // Shadows lean toward verdigris. Black stays black.
        float y = dot(c, vec3(.2126, .7152, .0722));
        c *= mix(vec3(.92, 1.01, 1.02), vec3(1.), smoothstep(0., .25, y));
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
    const auto = this.world.matrixWorldAutoUpdate
    this.eye.layers.set(HUD_LAYER)
    this.world.matrixWorldAutoUpdate = false
    this.light(true)
    gl.setRenderTarget(this.renderToScreen ? null : input)
    gl.clearDepth()
    gl.render(this.world, this.eye)
    this.light(false)
    this.eye.layers.mask = mask
    this.world.fog = fog
    this.world.matrixWorldAutoUpdate = auto
  }
}
