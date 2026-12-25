const noiseless = /* glsl */ `
  vec3 hue(float h){ return clamp(abs(fract(h + vec3(0., 2./3., 1./3.)) * 6. - 3.) - 1., 0., 1.); }
  // crisp but antialiased threshold
  float cut(float edge, float v){ float w = max(fwidth(v), 1e-4); return smoothstep(edge - w, edge + w, v); }
`

export const fullscreenVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }`

// Wall with liquid ink.
export const wallFrag = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tInk, tVel; uniform vec3 uPaper, uInk, uBand; uniform vec2 uEdge;
  ${noiseless}
  void main(){
    float k = texture2D(tInk, vUv).r;
    // the paragraph's band of colour; the liquid tugs at its edges
    float y = vUv.y - clamp(texture2D(tVel, vUv).y, -1.5, 1.5) * .03;
    vec3 paper = mix(uPaper, uBand, cut(uEdge.x, y) * (1. - cut(uEdge.y, y)));
    gl_FragColor = vec4(mix(paper, uInk, cut(.32, k)), 1.);
  }`

export const titleVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`

// The lettering is dragged by the liquid, and turns iridescent where it is deepest.
export const titleFrag = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tMap, tInk, tVel; uniform vec2 uRes; uniform float uTime, uAspect; uniform vec3 uText, uShade, uDeep;
  ${noiseless}
  void main(){
    vec2 s = gl_FragCoord.xy / uRes;
    float k = texture2D(tInk, s).r;
    vec2 v = texture2D(tVel, s).xy;
    vec2 uv = vUv - clamp(v, -1.5, 1.5) * vec2(1., uAspect) * .012;
    vec4 t = texture2D(tMap, uv);
    vec3 rainbow = hue(k * 3.2 + uTime * .25 + s.x * .6 + s.y * .4);
    vec3 c = mix(uText, rainbow, cut(.5, k));
    c = mix(c, uDeep, cut(.8, k));
    gl_FragColor = vec4(mix(uShade, c, t.r), t.a);
  }`

// The living room: a photo with a working television. The match lights the wall
// and floor around it, near things slide against far ones, and the liquid runs
// over all of it.
export const roomFrag = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tPhoto, tGame, tInk, tVel; uniform vec2 uRes, uFocus, uAt, uSpan, uLook; uniform vec4 uTv;
  uniform float uOn, uShade, uTall; uniform vec3 uInk, uDeep;
  ${noiseless}
  vec3 srgb(vec3 c){ c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
  void main(){
    vec2 s = gl_FragCoord.xy / uRes;
    float k = texture2D(tInk, s).r;
    vec2 v = clamp(texture2D(tVel, s).xy, -1.5, 1.5);
    vec2 p = uFocus + (vUv - v * .012 - uAt) * uSpan;
    p += uLook * (.003 + .017 * smoothstep(.34, 0., p.y)) * vec2(1., .6);
    vec3 photo = texture2D(tPhoto, clamp(p, .001, .999)).rgb, c = photo;

    vec2 t = (p - uTv.xy) / (uTv.zw - uTv.xy), px = fwidth(t);
    vec3 glow = srgb(textureLod(tGame, vec2(clamp(t.x, .25, .75), .5), 8.).rgb);
    glow = mix(vec3(dot(glow, vec3(.3, .55, .15))), glow, .45) * vec3(.95, 1., 1.1) * uOn;
    vec2 off = max(max(uTv.xy - p, p - uTv.zw), 0.) * vec2(1.788, 1.);
    float halo = exp(-length(off) * 11.) * 1.5;
    float ground = smoothstep(.3, .22, p.y) * smoothstep(-.12, .2, p.y) * exp(-pow((p.x - .5) * 3.6, 2.)) * 1.1;
    c += photo * glow * (halo + ground) * .95 + glow * halo * .04;

    vec2 in2 = smoothstep(vec2(0.), px * 1.5, t) * smoothstep(vec2(0.), px * 1.5, 1. - t);
    vec3 screen = srgb(texture2D(tGame, t).rgb) * uOn;
    // switching on: opens from a bright line
    float open = smoothstep(0., .8, uOn);
    screen = mix(vec3(.9, .95, 1.) * step(abs(t.y - .5), .012 + open * .5) * step(.001, uOn), screen, open) * step(abs(t.y - .5), .012 + open * .5);
    screen += vec3(.02) * (1. - t.x) * t.y;
    c = mix(c, max(screen, photo * .5), in2.x * in2.y);

    // room for the words
    c *= 1. - uShade * mix(smoothstep(.62, .0, vUv.x) * smoothstep(.75, .1, vUv.y), smoothstep(.62, 1., vUv.y), uTall) * .8;
    vec3 wet = mix(uInk, uDeep, cut(.95, k));
    c = mix(c, wet, cut(.32, k));
    gl_FragColor = vec4(c, 1.);
  }`

// Final pass: wall + controller, the pixel glitch, and the liquid reveal.
export const compositeFrag = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tWall, tObject, tInk, tVel;
  uniform vec2 uRes, uClick; uniform vec3 uInk;
  uniform float uTime, uReveal, uBurst, uGlitch;
  ${noiseless}

  vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
  vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
  vec4 object(vec2 uv){
    vec4 c = texture2D(tObject, uv);
    if (c.a < .002) return vec4(0.);
    return vec4(srgb(aces(c.rgb / c.a)), c.a);
  }

  // Sum of soft drops on a tilted lattice. Neighbours merge once they are big enough.
  float drops(vec2 p, float t){
    float ang = .32, dist = length(p);
    p = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p * mix(9., 5.5, t);
    vec2 cell = floor(p); float f = 0.;
    for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
      vec2 id = cell + vec2(x, y);
      float n = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
      float r = clamp(t * 2.9 - dist * .95 - n * .22, 0., 1.6);
      float d = length(p - id) / max(r, 1e-3);
      f += r > 0. ? exp(-d * d * 2.2) * smoothstep(0., .25, r) : 0.;
    }
    return f;
  }

  void main(){
    vec2 uv = vUv; float aspect = uRes.x / uRes.y;

    // ripples from a click
    vec2 q = (uv - uClick) * vec2(aspect, 1.); float qd = length(q);
    float ring = exp(-pow((qd - uBurst * 1.1) * 7., 2.)) * (1. - uBurst) * step(.0001, uBurst);

    vec2 cells = vec2(aspect, 1.) * 84.;
    vec2 cellUv = (floor(uv * cells) + .5) / cells;
    vec2 v = texture2D(tVel, cellUv).xy * vec2(aspect, 1.);
    float ink = texture2D(tInk, cellUv).r;
    float g = clamp(smoothstep(.25, 1.6, length(v)) * smoothstep(.12, .5, ink) + ring * 1.2 + uGlitch, 0., 1.);
    vec2 dir = v * .035 + (qd > .001 ? q / qd : vec2(0.)) * ring * .05 + vec2(sin(cellUv.y * 60. + uTime * 9.), 0.) * uGlitch * .04;
    dir /= vec2(aspect, 1.);

    vec4 col = object(uv);
    if (g > .003) {
      // each cell becomes a small lens showing a shifted piece of the controller
      vec2 lens = mix(uv, cellUv + (uv - cellUv) * .35, smoothstep(.0, .35, g)) - dir * g;
      vec2 split = (dir * .55 + vec2(.0035, 0.)) * g;
      vec4 r = object(lens + split), m = object(lens), b = object(lens - split);
      vec4 glitch = vec4(r.r, m.g, b.b, max(m.a, min(r.a, b.a)));
      vec3 oil = hue(length(v) * .5 + cellUv.x * 2. + cellUv.y * 3. + uTime * .2);
      glitch.rgb = mix(glitch.rgb, glitch.rgb * .35 + oil * .8, g * .4);
      col = mix(col, glitch, smoothstep(0., .12, g));
    }
    vec2 wuv = uv - q / vec2(aspect, 1.) * ring * .12;
    vec3 wall = texture2D(tWall, wuv).rgb;
    vec3 c = mix(wall, col.rgb, col.a);

    if (uReveal < 1.) {
      vec2 p = (uv - .5) * vec2(aspect, 1.);
      float f = drops(p, uReveal);
      vec3 rim = hue(uTime * .12 + f * 1.5 - length(p) * 1.4);
      float open = smoothstep(.93, 1., uReveal);
      vec3 cover = mix(uInk, rim, cut(.5 - open, f));
      c = mix(cover, c, cut(.68 - open, f));
    }
    gl_FragColor = vec4(c, 1.);
  }`
