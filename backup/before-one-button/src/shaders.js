const noiseless = /* glsl */ `
  vec3 hue(float h){ return clamp(abs(fract(h + vec3(0., 2./3., 1./3.)) * 6. - 3.) - 1., 0., 1.); }
  // crisp but antialiased threshold
  float cut(float edge, float v){ float w = max(fwidth(v), 1e-4); return smoothstep(edge - w, edge + w, v); }
`

// the liquid opening, used when the page loads and when the living room melts away
const drops = /* glsl */ `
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
`

export const fullscreenVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }`

// Wall with liquid ink. While the senses are on it is printed with the four symbols, the
// way the grips of a real DualSense are, and they swell with whatever your hands do.
export const wallFrag = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tInk; uniform vec3 uPaper, uInk;
  uniform vec2 uRes, uGripL, uGripR, uPoint, uMic, uTilt, uPull; uniform float uField, uStage, uTime, uTouch, uLevel;
  ${noiseless}
  float line(float d, float w, float px){ return smoothstep(w + px, w - px, abs(d)); }
  float symbol(vec2 q, float n, float r, float px){
    float w = r * .17 + px * .35;
    if (n < 1.) { q.y += r * .16; q.x = abs(q.x); return line(max(dot(q, vec2(.866, .5)), -q.y) - r * .58, w, px); }
    if (n < 2.) return line(length(q) - r * .82, w, px);
    if (n < 3.) { q = vec2(q.x + q.y, q.x - q.y) * .7071; vec2 a = abs(q); return max(line(q.x, w, px) * step(a.y, r), line(q.y, w, px) * step(a.x, r)); }
    q = abs(q); return line(max(q.x, q.y) - r * .7, w, px);
  }
  // thrust: air pushed down and away from under a grip
  float thrust(vec2 c, vec2 g, float pull){
    vec2 d = c - g; float l = length(d), down = smoothstep(.12, -.3, d.y);
    return pull * (.5 + .5 * sin(l * 34. - uTime * 15.)) * exp(-l * 3.4) * (.3 + down * .75);
  }
  void main(){
    float k = texture2D(tInk, vUv).r;
    vec3 bg = uPaper;
    if (uField > .001) {
      float aspect = uRes.x / uRes.y, size = max(1. / 25., 30. / uRes.y); vec2 p = (vUv - .5) * vec2(aspect, 1.), id = floor(p / size), c = (id + .5) * size;
      vec4 on = max(1. - abs(uStage - vec4(0., 1., 2., 3.)), 0.);
      float f = 0., l;
      if (on.x > 0.) f += on.x * (.17 + .12 * sin(c.y * 13. + uTime * 1.4 + sin(c.x * 5.) * 1.2) + thrust(c, uGripL, uPull.x) + thrust(c, uGripR, uPull.y));
      if (on.y > 0.) { l = length(c - uPoint); f += on.y * (.12 + (.5 + .5 * sin(l * 30. - uTime * 5.)) * exp(-l * mix(2.6, 1.7, uTouch)) * mix(.45, 1.15, uTouch)); }
      if (on.z > 0.) { float a = uTilt.x * .75, h = c.y * cos(a) + c.x * sin(a) + uTilt.y * .22; f += on.z * (.08 + pow(.5 + .5 * sin(h * 26. + uTime * 1.6), 3.) * mix(.75, .3, smoothstep(-.35, .4, h))); }
      if (on.w > 0.) { l = length(c - uMic); f += on.w * (.1 + (.5 + .5 * sin(l * 27. - uTime * (3. + uLevel * 11.))) * exp(-l * mix(2.4, 1.1, uLevel)) * mix(.5, 1.25, uLevel)); }
      f = clamp(f, 0., 1.) * (1. - .8 * exp(-pow(p.x / .46, 4.) - pow((p.y - .3) / .12, 4.))); // quiet behind the words
      bg = mix(uPaper, vec3(.012, .115, .43), exp(-dot(p, p) * 3.4) * .75 * uField);
      vec2 q = p - c; float n = floor(fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5) * 4.), ink = symbol(q, n, size * mix(.13, .4, f), .75 / uRes.y);
      vec3 tint = mix(mix(vec3(.03, .12, .42), vec3(.024, .34, .855), smoothstep(.05, .55, f)), vec3(.45, .82, 1.), smoothstep(.66, 1., f) * .7);
      float quiet = 1. - .75 * smoothstep(.62, .8, abs(p.x) / aspect * 2.) * smoothstep(-.3, -.36, p.y); // and behind the small print
      bg = mix(bg, tint, ink * uField * quiet * smoothstep(.0, .12, f + .04));
    }
    gl_FragColor = vec4(mix(bg, uInk, cut(.32, k)), 1.);
  }`

export const titleVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`

// The lettering is dragged by the liquid, and turns iridescent where it is deepest.
export const titleFrag = /* glsl */ `
  varying vec2 vUv; uniform float uHide; uniform sampler2D tMap, tInk, tVel; uniform vec2 uRes; uniform float uTime, uAspect; uniform vec3 uText, uShade, uDeep;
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
    // uHide 0 to 1 wipes it away from the bottom up
    gl_FragColor = vec4(mix(uShade, c, t.r), t.a * smoothstep(uHide * 1.25 - .25, uHide * 1.25, vUv.y + .0001));
  }`

// The paragraph: a solid block covers every line, and slides off to the right as
// that line rises up the screen. Same liquid look as the other lettering.
export const linesVert = /* glsl */ `
  attribute vec2 aAlong; attribute float aLine; uniform float uScroll, uTall, uEnter; varying vec2 vUv, vAlong; varying float vOpen, vIn;
  void main(){
    vUv = uv; vAlong = aAlong;
    float t = clamp((uScroll - aLine * uTall - .1) / .24, 0., 1.); vOpen = t * t * (3. - 2. * t);
    t = clamp((uEnter - aLine * uTall) / .3, 0., 1.); vIn = t * t * (3. - 2. * t); // the block itself can slide in first
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`
export const linesFrag = /* glsl */ `
  varying vec2 vUv, vAlong; varying float vOpen, vIn; uniform sampler2D tMap, tInk, tVel; uniform vec2 uRes; uniform float uTime, uAspect; uniform vec3 uText, uDeep, uEdge;
  ${noiseless}
  void main(){
    vec2 s = gl_FragCoord.xy / uRes, v = clamp(texture2D(tVel, s).xy, -1.5, 1.5);
    float k = texture2D(tInk, s).r, x = vAlong.x - v.x * .012 / vAlong.y, aa = fwidth(vAlong.x), at = vOpen * (1. + aa * 2.) - aa;
    vec2 uv = vUv - v * vec2(1., uAspect) * .012;
    float block = smoothstep(at - aa, at + aa, x), tip = block * smoothstep(at + .012 / vAlong.y + aa, at + .012 / vAlong.y - aa, x) * step(.001, vOpen);
    vec3 c = mix(uText, hue(k * 3.2 + uTime * .25 + s.x * .6 + s.y * .4), cut(.5, k) * (1. - block));
    c = mix(mix(c, uDeep, cut(.8, k) * (1. - block)), uEdge, tip);
    gl_FragColor = vec4(c, max(texture2D(tMap, uv).a, block) * (1. - smoothstep(vIn * (1. + aa * 2.) - aa * 2., vIn * (1. + aa * 2.), vAlong.x)));
  }`

// The living room: a photo with a working television. The picture lights the wall
// and floor around it, near things slide against far ones, and the liquid runs
// over all of it.
export const roomFrag = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tPhoto, tInk, tVel, tGame, tHud; uniform float uGame, uWipe, uPlay; uniform vec2 uRes, uFocus, uAt, uSpan, uLook; uniform vec4 uTv;
  uniform float uOn, uShade, uTall, uLeave, uTime; uniform vec2 uFrom; uniform vec3 uInk, uDeep, uGlow, uNext;
  ${noiseless}
  ${drops}
  vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
  // the game's picture: glow from bright lamps, film curve, a little extra colour
  vec3 picture(vec2 t){
    vec3 c = texture2D(tGame, t).rgb, b = vec3(0.);
    for (int i = 2; i < 6; i++) b += max(textureLod(tGame, t, float(i)).rgb - .75, 0.);
    c = (c + b * .16) * 1.3;
    c = clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.);
    c = srgb(c); c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.12);
    vec2 e = t - .5; return c * (1. - dot(e, e) * .35);
  }
  void main(){
    vec2 s = gl_FragCoord.xy / uRes;
    float k = texture2D(tInk, s).r * (1. - uPlay);
    vec2 v = clamp(texture2D(tVel, s).xy, -1.5, 1.5) * (1. - uPlay);
    vec2 p = uFocus + (vUv - v * .012 - uAt) * uSpan;
    p += uLook * (.003 + .017 * smoothstep(.34, 0., p.y)) * vec2(1., .6);
    vec3 photo = texture2D(tPhoto, clamp(p, .001, .999)).rgb, c = photo;

    vec2 t = (p - uTv.xy) / (uTv.zw - uTv.xy), px = fwidth(t);
    vec3 glow = uGlow * uOn;
    if (uGame > .5) { glow = srgb(textureLod(tGame, vec2(clamp(t.x, .25, .75), .5), 8.).rgb * 1.3); glow = mix(vec3(dot(glow, vec3(.3, .55, .15))), glow, .45) * vec3(.95, 1., 1.1) * uOn; }
    vec2 off = max(max(uTv.xy - p, p - uTv.zw), 0.) * vec2(1.788, 1.);
    float halo = exp(-length(off) * 11.) * 1.5;
    float ground = smoothstep(.3, .22, p.y) * smoothstep(-.12, .2, p.y) * exp(-pow((p.x - .5) * 3.6, 2.)) * 1.1;
    c += photo * glow * (halo + ground) * .95 + glow * halo * .04;

    vec2 in2 = smoothstep(vec2(0.), px * 1.5, t) * smoothstep(vec2(0.), px * 1.5, 1. - t);
    // the glass is a hole: the video plays behind the canvas
    float hole = in2.x * in2.y;
    c = mix(c, vec3(.02) * (1. - t.x) * t.y, hole);
    float alpha = 1. - hole * uOn * (1. - uGame);
    if (uGame > .5 && hole > 0.) {
      vec3 g = picture(t);
      float bar = t.x + t.y * .22, lo = (uWipe * 2. - 1.) * 1.35, hi = uWipe * 2. * 1.35, aa = px.x * 1.5; // swipe between plays
      if (uWipe > 0.) { float a = smoothstep(lo - aa, lo + aa, bar) * smoothstep(hi + aa, hi - aa, bar), edge = smoothstep(hi - .07, hi - .07 + aa, bar) + smoothstep(lo + .07, lo + .07 - aa, bar); g = mix(g, mix(uDeep, uInk, min(edge, 1.)), a); }
      vec4 h = texture2D(tHud, t); g = mix(g, h.rgb, h.a);
      float open = smoothstep(0., .8, uOn); g *= step(abs(t.y - .5), .01 + open * .5) * smoothstep(0., .3, uOn);
      c = mix(c, g + .012, hole);
    }

    // room for the words
    c *= 1. - uShade * mix(smoothstep(.62, .0, vUv.x) * smoothstep(.75, .1, vUv.y), smoothstep(.62, 1., vUv.y), uTall) * .8 * (1. - hole);
    // lights down while someone plays
    c *= mix(1., mix(.3, 1., hole), uPlay);
    float wet = cut(.32, k);
    c = mix(c, mix(uInk, uDeep, cut(.95, k)), wet);
    alpha = max(alpha, wet);
    if (uLeave > 0.) { // the room melts away and the next page is behind it
      vec2 d = (s - uFrom) * vec2(uRes.x / uRes.y, 1.);
      float f = drops(d, uLeave), rim = cut(.5, f), gone = cut(.66, f);
      if (f > .675) discard;
      c = mix(mix(c * (1. - uLeave * .5), hue(uTime * .12 + f * 1.5 - length(d) * 1.4), rim), uNext, gone); alpha = max(alpha, rim);
    }
    gl_FragColor = vec4(c, alpha);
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

${drops}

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
    vec4 wall = texture2D(tWall, wuv);
    vec3 c = mix(wall.rgb, col.rgb, col.a);
    float alpha = mix(wall.a, 1., col.a); // below 1 only on the TV's glass

    if (uReveal < 1.) {
      vec2 p = (uv - .5) * vec2(aspect, 1.);
      float f = drops(p, uReveal);
      vec3 rim = hue(uTime * .12 + f * 1.5 - length(p) * 1.4);
      float open = smoothstep(.93, 1., uReveal);
      vec3 cover = mix(uInk, rim, cut(.5 - open, f));
      c = mix(cover, c, cut(.68 - open, f));
    }
    gl_FragColor = vec4(c, alpha);
  }`
