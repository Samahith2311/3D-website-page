/** Film curve, vignette and split tone. Shared by the last pass and by the first light of the loader. */
export const FILM = /* glsl */ `
  vec3 film(vec3 c) {
    const mat3 A = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777);
    const mat3 B = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
    c = A * c;
    c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
    return clamp(B * c, 0., 1.);
  }

  vec3 develop(vec3 light, vec2 at, float aspect) {
    vec3 c = max(light, 0.);
    vec2 q = (at - .5) * vec2(mix(1., aspect, .4), 1.);
    c *= mix(1., smoothstep(1.02, .22, length(q)), .72);
    c = film(c * 1.12);
    // Shadows lean toward verdigris. Black stays black.
    float y = dot(c, vec3(.2126, .7152, .0722));
    return c * mix(vec3(.92, 1.01, 1.02), vec3(1.), smoothstep(0., .25, y));
  }
`
