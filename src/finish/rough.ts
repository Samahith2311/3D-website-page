import { Color, ShaderMaterial, Vector3, type MeshPhysicalMaterial } from 'three'

/**
 * Parts before polishing. The loading core is shown like this at once, while the driver still works on the real metal:
 * one lamp, a rim and bright chamfers, which is enough to read the shape and the number.
 */
export const roughLight = { uLit: { value: 0 }, uLamp: { value: new Vector3() } }

const made = new Map<string, ShaderMaterial>()

export function rough(m: MeshPhysicalMaterial): ShaderMaterial {
  const key = `${m.color.getHexString()} ${m.metalness}`
  let r = made.get(key)
  if (!r) {
    r = new ShaderMaterial({
      uniforms: { ...roughLight, uInk: { value: new Color().copy(m.color) }, uMetal: { value: m.metalness } },
      vertexShader: /* glsl */ `
        attribute vec2 aWear;
        varying vec3 vN, vP;
        varying float vEdge;
        void main() {
          vec4 p = vec4(position, 1.);
          vec3 n = normal;
          #ifdef USE_INSTANCING
            p = instanceMatrix * p;
            n = mat3(instanceMatrix) * n;
          #endif
          p = modelMatrix * p;
          vP = p.xyz;
          vN = mat3(modelMatrix) * n;
          vEdge = aWear.x;
          gl_Position = projectionMatrix * viewMatrix * p;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uInk, uLamp;
        uniform float uLit, uMetal;
        varying vec3 vN, vP;
        varying float vEdge;
        void main() {
          vec3 n = normalize(vN), v = normalize(cameraPosition - vP), l = normalize(uLamp - vP);
          float face = max(dot(n, l), 0.);
          float shine = pow(max(dot(n, normalize(l + v)), 0.), 22.);
          float rim = pow(1. - max(dot(n, v), 0.), 3.);
          vec3 c = uInk * (.03 + face * mix(.6, .16, uMetal) + (shine * .8 + rim * .22 + vEdge * face * .4) * uMetal);
          gl_FragColor = vec4(c * uLit, 1.);
        }
      `,
    })
    made.set(key, r)
  }
  return r
}

export function clearRough() {
  for (const m of made.values()) m.dispose()
  made.clear()
}
