import { BackSide, Euler, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, type MeshStandardMaterial, type Texture, type WebGLRenderer } from 'three'
import { director } from '../core/director'

/**
 * What the instruments reflect: the visitor's side of the lens.
 *
 * The machine reflects the workshop, which is mostly dark. A small brass dial held flat toward the camera would
 * reflect nothing at all, so everything the visitor carries is polished against this second room instead.
 * It turns with the camera. The lamp, the key light and the rim light reach the instruments as they reach the machine.
 */

const turn = new Euler()
let room: Texture | null = null

export function buildStudio(gl: WebGLRenderer) {
  if (room) return
  const scene = new Scene()
  const shell = new SphereGeometry(10, 48, 24)
  const paint = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vD;
      void main() {
        vD = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    // Camera space: +Z is behind the visitor, +Y is up.
    fragmentShader: /* glsl */ `
      varying vec3 vD;
      float bar(float x, float at, float wide) {
        float d = (x - at) / wide;
        return exp(-d * d);
      }
      void main() {
        vec3 d = normalize(vD);
        vec3 c = vec3(.03, .028, .026);
        // A tall window behind the visitor, brighter toward the top, with one glazing bar.
        float window = smoothstep(.1, .8, d.z) * (.62 + .5 * d.y) * (1. - .55 * bar(d.x + d.y * .16, .16, .045));
        c += vec3(1., .79, .55) * 1.35 * window;
        // Long strips left and right, and a lamp above, give edges their lines.
        c += vec3(1., .82, .6) * 5. * bar(d.x, -.93, .045) * smoothstep(-.7, .3, d.y);
        c += vec3(.62, .82, .8) * 2.2 * bar(d.x, .95, .04) * smoothstep(-.8, .1, d.y);
        c += vec3(1., .74, .44) * 7. * bar(d.y, .9, .06);
        // The floor returns a little verdigris.
        c += vec3(.1, .2, .18) * smoothstep(-.3, -1., d.y);
        gl_FragColor = vec4(c, 1.);
      }
    `,
  })
  scene.add(new Mesh(shell, paint))
  const pmrem = new PMREMGenerator(gl)
  room = pmrem.fromScene(scene, 0.012, 0.1, 50).texture
  pmrem.dispose()
  shell.dispose()
  paint.dispose()
}

/** Gives a material the visitor's room to reflect. */
export function polish<T extends MeshStandardMaterial>(m: T, level = 1): T {
  m.envMap = room
  m.envMapRotation = turn
  m.envMapIntensity = level
  return m
}

export const turnStudio = () => void turn.setFromQuaternion(director.camera.quaternion)
