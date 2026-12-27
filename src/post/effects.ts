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
      uniform sampler2D tGrime;
      uniform mat4 uShadowM, uInvProj, uCamWorld;
      uniform vec3 uLampInk, uKeyP, uKeyD, uKeyInk;
      uniform float uHaze, uShaft, uCone, uTime;
      uniform int uSteps;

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

        if (uShaft > .01 && uSteps > 0) {
          float far = min(d, 84.);
          float dt = far / float(uSteps);
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uTime);
          float sum = 0.;
          for (int i = 0; i < 32; i++) {
            if (i >= uSteps) break;
            vec3 p = ro + rd * dt * (float(i) + jitter);
            vec3 l = p - uKeyP;
            float ld = length(l);
            float c = dot(l / ld, uKeyD);
            if (c < uCone) continue;
            vec4 sc = uShadowM * vec4(p, 1.);
            sc.xyz /= sc.w;
            float lit = texture(uShadow, vec3(sc.xy, sc.z - .0004));
            float mote = texture2D(tGrime, p.zy * .021 + vec2(uTime * .013, 0.)).a;
            sum += lit * smoothstep(uCone, mix(uCone, 1., .45), c) * (.35 + mote * 1.1);
          }
          air += uKeyInk * sum * dt * uShaft * .0105;
        }
        outputColor = vec4(inputColor.rgb + air, inputColor.a);
      }
    `,
      {
        attributes: EffectAttribute.DEPTH,
        uniforms: new Map<string, Uniform>([
          ['uShadow', new Uniform<Texture | null>(null)],
          ['tGrime', sheets.grime as Uniform],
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
          ['uTime', new Uniform(0)],
          ['uSteps', new Uniform(24)],
        ]),
      },
    )
  }
}

/** Last step: vignette, film curve, a small split tone, grain, and the dip used when motion is reduced. */
export class FinishEffect extends Effect {
  constructor() {
    super(
      'FinishEffect',
      /* glsl */ `
      uniform float uGain, uDip, uGrain, uTime, uAspect;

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
        float y = dot(c, vec3(.2126, .7152, .0722));
        c = mix(c, c * vec3(.90, 1.02, 1.0) + vec3(0., .0022, .0018), (1. - smoothstep(0., .22, y)) * .8);
        float n = fract(sin(dot(uv * vec2(1937.1, 1283.7) + uTime, vec2(12.9898, 78.233))) * 43758.5453) - .5;
        c += n * uGrain * (.35 + .65 * (1. - y)) * smoothstep(0., .03, y + .012);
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

  constructor(scene: Scene, camera: Camera) {
    super('HudPass')
    this.world = scene
    this.eye = camera
    this.needsSwap = false
  }

  override render(gl: WebGLRenderer, input: WebGLRenderTarget | null) {
    const mask = this.eye.layers.mask
    const fog = this.world.fog
    const auto = this.world.matrixWorldAutoUpdate
    this.eye.layers.set(HUD_LAYER)
    this.world.matrixWorldAutoUpdate = false
    gl.setRenderTarget(this.renderToScreen ? null : input)
    gl.clearDepth()
    gl.render(this.world, this.eye)
    this.eye.layers.mask = mask
    this.world.fog = fog
    this.world.matrixWorldAutoUpdate = auto
  }
}
