/**
 * What a ray meets when it leaves a mirror or a piece of glass: the lantern with its ribs, its halo, and the dark workshop.
 * Solved directly for every pixel, so polished parts show the lamp in the right place without drawing the scene twice.
 */
export const SEEN = /* glsl */ `
  vec3 lampSeen(vec3 ro, vec3 rd) {
    float ahead = -dot(rd, ro);
    float front = step(0., ahead);
    float miss = sqrt(max(dot(ro, ro) - ahead * ahead, 0.));
    float inside = smoothstep(6.6, 6., miss) * front;
    vec3 h = normalize(ro + rd * (ahead - sqrt(max(38.4 - miss * miss, 0.))));
    float rib = abs(fract(atan(h.x, h.z) * 1.90986) - .5) * 2.;
    float hoop = abs(fract(asin(clamp(h.y, -1., 1.)) * 1.9099) - .5) * 2.;
    float bars = smoothstep(.96, .86, rib) * smoothstep(.97, .9, hoop);
    vec3 lamp = mix(vec3(1., .46, .15), vec3(1., .76, .46), inside * (1. - miss * .12)) * (.16 + 1.5 * inside * bars * (1.3 - miss * .15));
    float halo = exp(-max(miss - 6., 0.) * .05) * front;
    return lamp * mix(halo * halo * .8, 1., inside);
  }
  vec3 roomSeen(vec3 rd) {
    return vec3(.022, .014, .008) + vec3(.05, .028, .012) * max(rd.y, 0.);
  }
`
