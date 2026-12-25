// A footballer: one smooth body sculpted from signed distance shapes at load,
// dressed in loose kit, skinned to 14 bones and posed by hand-tuned running, kicking and diving curves.
// Units are metres. The body faces +z.
import * as THREE from 'three'

const A = [.571, -.821] // the arms rest 35 degrees out from the body
const JOINTS = [ // name, parent, position
  ['hips', -1, 0, .95, 0], ['spine', 0, 0, 1.1, 0], ['chest', 1, 0, 1.28, 0], ['head', 2, 0, 1.53, 0],
  ['armL', 2, .185, 1.43, 0], ['foreL', 4, .351, 1.192, 0], ['armR', 2, -.185, 1.43, 0], ['foreR', 6, -.351, 1.192, 0],
  ['thighL', 0, .092, .92, 0], ['shinL', 8, .1, .5, .005], ['footL', 9, .1, .085, -.015],
  ['thighR', 0, -.092, .92, 0], ['shinR', 11, -.1, .5, .005], ['footR', 12, -.1, .085, -.015],
]
const len = Math.hypot, { min, max, abs, sqrt } = Math
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25 }
// capsule whose radius changes from r1 to r2
function cone(x, y, z, a, b, r1, r2) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]
  const t = max(0, min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)))
  return len(px - dx * t, py - dy * t, pz - dz * t) - r1 - (r2 - r1) * t
}
const blob = (x, y, z, c, r) => { const k = len((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]); return (k - 1) * min(...r) }
// flat-ended cone, for sleeves and shorts
const cuff = (x, y, z, a, b, r1, r2) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = len(...d), t = ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l; return max(cone(x, y, z, a, b, r1, r2), t - l) }
// height, half width, half depth of the shirt, hem to collar
const TORSO = [[.845, .188, .146], [.97, .168, .124], [1.12, .168, .122], [1.28, .19, .134], [1.39, .184, .118], [1.46, .13, .088], [1.53, .06, .06]]
const S = [.185, 1.43, 0], arm = (t, z = 0) => [S[0] + A[0] * t, S[1] + A[1] * t, z]
const ELBOW = arm(.29), WRIST = arm(.54, .012), HAND = arm(.62, .022), SLEEVE = .235
const folds = (x, y, z) => Math.sin(y * 41 + x * 23 - z * 17) + .8 * Math.sin(y * 24 - x * 39 + z * 31)

function body(x, y, z) {
  x = abs(x)
  let i = 0; while (i < 5 && y > TORSO[i + 1][0]) i++
  const a = TORSO[i], b = TORSO[i + 1], u = max(0, min(1, (y - a[0]) / (b[0] - a[0]))), s = u * u * (3 - 2 * u), rx = a[1] + (b[1] - a[1]) * s, rz = a[2] + (b[2] - a[2]) * s
  const crease = folds(x, y, z)
  // shirt: shoulders slope from the neck, cloth hangs loose from the chest
  let d = max((sqrt((x / rx) ** 2 + (z / rz) ** 2) - 1) * min(rx, rz) + crease * .002 * (1.25 - min(1, max(0, (y - 1.1) * 3))), .845 - y, y - 1.5)
  d = smin(d, cone(x, y, z, [.03, 1.5, -.01], [.165, 1.438, -.005], .044, .054), .05)
  d = smin(d, cuff(x, y, z, S, arm(SLEEVE), .06, .073) + crease * .0012, .035)
  // bare arms and hands
  let h = smin(cone(x, y, z, S, ELBOW, .05, .041), smin(cone(x, y, z, ELBOW, arm(.37), .041, .043), cone(x, y, z, arm(.37), WRIST, .043, .027), .02), .02)
  h = smin(h, cone(x, y, z, WRIST, HAND, .026, .034), .02)
  h = smin(h, cone(x, y, z, HAND, arm(.665, .045), .028, .019), .02)
  h = smin(h, cone(x, y, z, arm(.57, .03), arm(.62, .062), .014, .011), .012)
  d = min(d, h)
  // neck and head
  d = smin(d, cone(x, y, z, [0, 1.44, -.012], [0, 1.6, .002], .064, .056), .03)
  h = smin(blob(x, y, z, [0, 1.7, .006], [.076, .106, .095]), blob(x, y, z, [0, 1.638, .034], [.054, .057, .056]), .045)
  h = smin(h, blob(x, y, z, [0, 1.712, .082], [.052, .012, .018]), .02) // brow
  h = smin(h, cone(x, y, z, [0, 1.705, .088], [0, 1.668, .099], .012, .018), .018)
  h = smin(h, blob(x, y, z, [.079, 1.685, -.006], [.012, .03, .02]), .008)
  h = smin(h, blob(x, y, z, SKULL, [.082, .094, .1]), .012)
  d = smin(d, h, .025)
  // shorts, then legs, socks and boots
  d = min(d, smin(blob(x, y, z, [0, .9, 0], [.172, .1, .13]), cuff(x, y, z, [.092, .88, 0], [.106, .6, .006], .094, .109), .05) + crease * .002)
  let l = smin(cone(x, y, z, [.095, .86, 0], [.1, .53, .01], .088, .058), cone(x, y, z, [.1, .5, .01], [.1, .37, -.016], .053, .055), .04)
  l = smin(l, blob(x, y, z, [.103, .365, -.03], [.05, .11, .05]), .03)
  l = smin(l, cone(x, y, z, [.1, .37, -.018], [.1, .1, -.016], .052, .037), .03)
  l = smin(l, cone(x, y, z, [.1, .052, -.035], [.109, .036, .15], .043, .033), .025)
  return min(d, max(l, .003 - y))
}

const SKULL = [0, 1.722, -.014]
// hair, as extra thickness over the skull above a hairline that runs down behind the ears
const HAIR = [
  (x, y, z) => blob(x, y, z, SKULL, [.09, .104, .109]),
  (x, y, z) => blob(x, y, z, [0, 1.745, -.022], [.122, .118, .126]) + .004 * Math.sin(x * 130) * Math.sin(y * 120) * Math.sin(z * 125),
  (x, y, z) => smin(blob(x, y, z, SKULL, [.087, .1, .107]), blob(x, y, z, [0, 1.806, .028], [.056, .036, .078]), .03),
  (x, y, z) => smin(blob(x, y, z, SKULL, [.089, .104, .109]), blob(x, y, z, [0, 1.79, -.115], [.036, .036, .036]), .014),
  (x, y, z) => blob(x, y, z, [0, 1.732, -.014], [.1, .108, .116]) + .007 * Math.sin(x * 95 + 1) * Math.sin(y * 90) * Math.sin(z * 92),
  (x, y, z) => smin(blob(x, y, z, SKULL, [.093, .106, .112]), blob(x, y, z, [0, 1.63, -.072], [.07, .085, .036]), .03),
]
const hairline = (x, y, z) => { const t = max(0, min(1, (z + .035) / .125)); return 1.632 + .14 * t * t * (3 - 2 * t) - y }
const hair = (style) => (x, y, z) => { x = abs(x); const d = HAIR[style](x, y, z); return style === 5 && z < -.05 ? max(d, 1.565 - y) : max(d, hairline(x, y, z)) }

// surface nets: one vertex per cell the surface passes through
function mesh(solid, h, o, size) {
  const n = size.map((c) => Math.ceil(c / h) + 2), at = (i, j, k) => (k * n[1] + j) * n[0] + i
  const v = new Float32Array(n[0] * n[1] * n[2]), cell = new Int32Array(v.length).fill(-1), pos = [], idx = []
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[at(i, j, k)] = solid(o[0] + i * h, o[1] + j * h, o[2] + k * h)
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, p = [0, 0, 0]; p[(ax + 1) % 3] = e & 1; p[(ax + 2) % 3] = e >> 1 & 1
      const a = v[at(i + p[0], j + p[1], k + p[2])]; const q = [...p]; q[ax] = 1
      const b = v[at(i + q[0], j + q[1], k + q[2])]
      if (a < 0 === b < 0) continue
      p[ax] = a / (a - b); x += p[0]; y += p[1]; z += p[2]; c++
    }
    if (c) { cell[at(i, j, k)] = pos.length / 3; pos.push(o[0] + (i + x / c) * h, o[1] + (j + y / c) * h, o[2] + (k + z / c) * h) }
  }
  const step = [1, n[0], n[0] * n[1]]
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const c = at(i, j, k)
    for (let ax = 0; ax < 3; ax++) {
      if (v[c] < 0 === v[c + step[ax]] < 0) continue
      const u = step[(ax + 1) % 3], w = step[(ax + 2) % 3], q = [cell[c - u - w], cell[c - w], cell[c], cell[c - u]]
      if (v[c] >= 0) q.reverse()
      idx.push(q[0], q[1], q[2], q[0], q[2], q[3])
    }
  }
  return { pos, idx }
}

const BONES = [ // segment and thickness used for skin weights
  [[0, .86, 0], [0, 1.03, 0], .1], [[0, 1.08, 0], [0, 1.2, 0], .1], [[0, 1.26, 0], [0, 1.46, 0], .1], [[0, 1.57, 0], [0, 1.75, 0], .08],
  [S, ELBOW, .045], [ELBOW, HAND, .035], null, null, [[.095, .86, 0], [.1, .52, 0], .07], [[.1, .47, 0], [.1, .13, 0], .045], [[.1, .06, -.03], [.108, .04, .14], .03],
]
export function buildBody() {
  const { pos, idx } = mesh(body, .0152, [-.64, -.02, -.19], [1.28, 1.9, .42]), n = pos.length / 3, ao = new Float32Array(n), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), nor = new Float32Array(n * 3), e = .004
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], g = [body(x + e, y, z) - body(x - e, y, z), body(x, y + e, z) - body(x, y - e, z), body(x, y, z + e) - body(x, y, z - e)], l = len(...g) || 1
    nor.set(g.map((c) => c / l), i * 3)
    // how much open air is in front of this point: darkens armpits, hems and between the legs
    for (const r of [.03, .08]) ao[i] += max(0, min(1, body(x + g[0] / l * r, y + g[1] / l * r, z + g[2] / l * r) / r)) / 2
    const w = []
    BONES.forEach((b, k) => {
      if (!b) return
      const pair = k > 3; if (k > 3 && k < 6 && abs(x) < .13) return
      const f = 1 / (max(cone(abs(x), y, z, b[0], b[1], b[2], b[2]), 0) + .02) ** 4
      if (!pair) w.push([k, f])
      else { const right = k < 6 ? k + 2 : k + 3, s = k < 6 ? (x > 0 ? 1 : 0) : max(0, min(1, .5 + x / .06)); if (s) w.push([k, f * s]); if (s < 1) w.push([right, f * (1 - s)]) }
    })
    w.sort((a, b) => b[1] - a[1]); w.length = min(w.length, 4)
    const sum = w.reduce((t, a) => t + a[1], 0)
    w.forEach(([k, f], j) => { si[i * 4 + j] = k; sw[i * 4 + j] = f / sum })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(idx)
  return g
}

// one mesh per haircut, placed relative to the head bone
export const buildHair = () => HAIR.map((_, style) => {
  const f = hair(style), { pos, idx } = mesh(f, .0105, [-.14, 1.53, -.17], [.28, .36, .31]), nor = [], e = .003
  for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = pos.slice(i, i + 3), g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = len(...g) || 1; nor.push(...g.map((c) => c / l)) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx)
  return g.translate(0, -1.53, 0)
})

const RIM = 'float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.); outgoingLight += diffuseColor.rgb * rim * vec3(.42, .5, .62) * max(0., .4 + normal.y);\n#include <opaque_fragment>'
function hairMaterial(color) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: .62 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <color_fragment>', 'vec3 q = vRest * vec3(260., 90., 120.); diffuseColor.rgb *= .75 + .5 * abs(sin(q.x + sin(q.y) * 1.4) * cos(q.z + sin(q.x * .3)));').replace('#include <opaque_fragment>', RIM)
  }
  m.customProgramCacheKey = () => 'hair'
  return m
}

// kit and skin are drawn by where on the body a pixel sits, so edges stay sharp.
// print: shirt numbers on the top row, the two sponsors below.
function kitMaterial(kit, print) {
  const m = new THREE.MeshStandardMaterial({ roughness: .8 })
  const c = (hex) => ({ value: new THREE.Color(hex) })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cShirt: c(kit.shirt), cBand: c(kit.band), cTrim: c(kit.trim), cShorts: c(kit.shorts), cSocks: c(kit.socks), cSkin: c(kit.skin), cHair: c(kit.hair), cBoots: c(kit.boots), tNum: { value: print }, uNum: { value: kit.number }, uTeam: { value: kit.team }, uBeard: { value: kit.beard } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAo; varying float vAo; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vAo = aAo;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRest; varying float vAo; uniform vec3 cShirt, cBand, cTrim, cShorts, cSocks, cSkin, cHair, cBoots; uniform sampler2D tNum; uniform float uNum, uTeam, uBeard;
      float cloth = 1.;
      float weave(vec3 p){ return sin(p.y * 74. + sin(p.x * 31. + p.z * 22.) * 2.2) * .5 + sin(p.y * 38. - p.x * 61. + p.z * 47.) * .5; }`)
      .replace('#include <color_fragment>', `
        vec3 r = vRest; float ax = abs(r.x), along = dot(vec2(ax - .185, 1.43 - r.y), vec2(.571, .821));
        vec3 k = mix(cShirt, cBand, smoothstep(-.12, .12, sin(ax * 78.)) * step(ax, .172));
        k = mix(k, cTrim, smoothstep(.148, .154, ax) * step(r.y, 1.33) * step(ax, .24) * step(abs(r.z), .03));
        bool skin = false;
        if (r.y < .85) { k = cShorts; k = mix(k, cTrim, smoothstep(.176, .186, ax) * step(abs(r.z), .032)); }
        if (r.y < .855 && r.y > .84) k = mix(cShirt, cTrim, .8);
        if (r.y < .597) skin = true;
        if (r.y < .47) { skin = false; k = cSocks; k = mix(k, cTrim, step(.415, r.y) * step(r.y, .438)); }
        if (r.y < .1 - max(r.z, 0.) * .2) { k = mix(cBoots, cBoots * .35, smoothstep(.02, .06, r.z) * smoothstep(.13, .09, r.z) * step(.5, fract(r.z * 60.)) * step(ax, .125) * step(.088, ax)); }
        if (r.y < .014) k = vec3(.55);
        if (ax > .24 && r.y > .7) { k = along > .212 ? cTrim : cShirt; skin = along > .236; }
        float neck = length(vec2(ax, max(0., 1.535 - r.y) * (r.z > 0. ? 1.3 : 1.9))); if (r.y > 1.4 && neck < .093) { k = cTrim; skin = neck < .079 || r.y > 1.535; }
        if (skin) { cloth = 0.; k = cSkin * (.94 + .12 * sin(r.y * 31. + r.x * 17.) * sin(r.z * 29.)); }
        if (r.y > 1.55) {
          float line = mix(1.632, 1.772, smoothstep(-.035, .09, r.z));
          k = mix(k, k * vec3(1.12, .93, .9), smoothstep(.03, .0, length(vec2(ax - .042, r.y - 1.668))) * step(.03, r.z));
          k = mix(k, mix(cSkin, cHair, .72), smoothstep(line - .012, line + .006, r.y));
          if (uBeard > .5) k = mix(k, mix(cSkin, cHair, .7), smoothstep(1.652, 1.634, r.y + max(0., .05 - ax) * .1) * smoothstep(1.578, 1.59, r.y) * step(-.02, r.z) + smoothstep(.007, .004, abs(r.y - 1.652)) * step(ax, .028) * step(.05, r.z));
          if (r.z > .05) {
            vec2 e = vec2(ax - .0295, r.y - 1.692); float eye = length(e * vec2(1., 1.9 + step(0., e.y) * .5));
            k = mix(k, k * .62, smoothstep(.024, .01, eye));
            k = mix(k, vec3(.5, .47, .44), smoothstep(.0125, .0105, eye)); k = mix(k, vec3(.025, .017, .012), smoothstep(.0074, .0058, length(e - vec2(0., .001))) * step(eye, .0125));
            float brow = abs(r.y - 1.7145 + pow(ax - .034, 2.) * 13.); k = mix(k, mix(cSkin, cHair, .7), smoothstep(.0048, .0022, brow) * smoothstep(.012, .018, ax) * smoothstep(.052, .042, ax));
            float lip = r.y - 1.6365 - ax * ax * 9.; k = mix(k, k * vec3(.86, .62, .6), smoothstep(.0085, .006, abs(lip)) * smoothstep(.025, .019, ax)); k *= 1. - .5 * smoothstep(.0022, .001, abs(lip)) * smoothstep(.025, .02, ax);
          }
        }
        if (r.z < 0.) { vec2 nb = vec2(.5 - r.x / .25, (r.y - 1.1) / .25); if (r.y > .86 && nb.x > 0. && nb.x < 1. && nb.y > 0. && nb.y < 1.) k = mix(k, cTrim, textureGrad(tNum, vec2((nb.x + uNum - 1.) / 11., .5 + nb.y * .5), dFdx(r.xy) * vec2(.36, 2.), dFdy(r.xy) * vec2(.36, 2.)).r); }
        else { vec2 nb = vec2(.5 + r.x / .23, (r.y - 1.2) / .084); if (nb.x > 0. && nb.x < 1. && nb.y > 0. && nb.y < 1.) k = mix(k, cTrim, textureGrad(tNum, vec2((nb.x + uTeam) * .5, nb.y * .5), dFdx(r.xy) * vec2(2.2, 6.), dFdy(r.xy) * vec2(2.2, 6.)).r); }
        diffuseColor.rgb = k * mix(r.y > 1.55 ? .86 : .42, 1., smoothstep(.1, .95, vAo));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.5, .84, cloth); if (vRest.y < .1) roughnessFactor = .35;')
      // small creases in the cloth, too fine for the mesh
      .replace('#include <normal_fragment_maps>', `
        { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); float w = weave(vRest) * .0022 * cloth * step(.5, vRest.y), a = dFdx(w), b = dFdy(w);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); vec3 g = sign(det) * (a * r1 + b * r2); normal = normalize(abs(det) * normal - g); }`)
      .replace('#include <opaque_fragment>', RIM)
  }
  m.customProgramCacheKey = () => 'kit'
  return m
}

// running and walking, one cycle from heel strike, in degrees
const RUN = { hip: [30, 16, -6, -26, -14, 24, 54, 46], knee: [18, 38, 28, 16, 80, 116, 84, 32], foot: [-4, -18, -10, 30, 28, 12, 0, -6] }
const WALK = { hip: [24, 15, 2, -12, -14, 8, 26, 27], knee: [5, 15, 8, 6, 32, 58, 36, 8], foot: [-6, -4, -8, 0, 16, 4, -2, -8] }
const D = Math.PI / 180, TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp
const keys = (a, t) => { t = (t % 1 + 1) % 1 * a.length; const i = Math.floor(t), f = t - i, n = a.length, p = a[(i + n - 1) % n], q = a[i], r = a[(i + 1) % n], s = a[(i + 2) % n]; return q + .5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p))) }
const line = (a, t) => { t = clamp(t, 0, 1) * (a.length - 1); const i = min(Math.floor(t), a.length - 2), f = t - i; return mix(a[i], a[i + 1], f * f * (3 - 2 * f)) }
const EL = new THREE.Vector3(-.821, -.571, 0), ER = new THREE.Vector3(-.821, .571, 0)

export class Footballer {
  constructor(geometry, kit, print, hairs) {
    const bones = JOINTS.map(([name]) => Object.assign(new THREE.Bone(), { name }))
    JOINTS.forEach(([, p, x, y, z], i) => { const q = p < 0 ? [0, 0, 0, 0, 0] : JOINTS[p]; bones[i].position.set(x - q[2], y - q[3], z - q[4]); if (p >= 0) bones[p].add(bones[i]) })
    this.b = Object.fromEntries(bones.map((b) => [b.name, b]))
    this.mesh = new THREE.SkinnedMesh(geometry, kitMaterial(kit, print))
    this.mesh.add(bones[0]); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(bones))
    this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.scale.set(kit.size * kit.build, kit.size, kit.size * kit.build)
    if (kit.style >= 0) { const h = new THREE.Mesh(hairs[kit.style], hairMaterial(kit.hair)); h.castShadow = true; h.frustumCulled = false; this.b.head.add(h) }
    this.lean = this.fast = this.up = 0; this.vx = this.vz = 0
  }

  // p: x, z, face, speed, phase (0..1), kick, slide, fall, dive, joy, gaze (where to look, from straight ahead)
  pose(p, dt, time) {
    const b = this.b, e = 1 - Math.exp(-dt * 9), go = clamp(p.speed / 1.2, 0, 1), sprint = clamp(p.speed / 8, 0, 1.1)
    this.fast += (clamp((p.speed - 1.8) / 2.6, 0, 1) - this.fast) * e
    const f = this.fast, legs = {}
    let reach = 0
    for (const [s, o] of [['L', 0], ['R', .5]]) {
      const t = p.phase + o, g = go * mix(1, .75 + sprint * .3, f)
      legs[s] = { hip: mix(13, mix(keys(WALK.hip, t), keys(RUN.hip, t), f), g), knee: mix(20, mix(keys(WALK.knee, t), keys(RUN.knee, t), f), g), foot: mix(-7, mix(keys(WALK.foot, t), keys(RUN.foot, t), f), go) }
    }
    let pitch = (6 + f * 8 * sprint) * D, roll = 0, drop = 0, armUp = 0, armOut = 0
    if (p.kick > 0) { // the striking leg whips through
      const k = 1 - p.kick / .42, w = min(1, p.kick / .12), r = legs.R
      r.hip = mix(r.hip, line([-34, 38, 74, 52, 14], k), w); r.knee = mix(r.knee, line([88, 26, 8, 22, 18], k), w); r.foot = mix(r.foot, 30, w)
      legs.L.hip = mix(legs.L.hip, 8, w * .7); legs.L.knee = mix(legs.L.knee, 22, w * .7); pitch -= 9 * D * w; armOut = .55 * w
    }
    if (p.slide > 0) {
      const w = min(1, p.slide / .2, (.75 - p.slide) / .1)
      legs.R = { hip: mix(legs.R.hip, 74, w), knee: mix(legs.R.knee, 6, w), foot: 8 }; legs.L = { hip: mix(legs.L.hip, 62, w), knee: mix(legs.L.knee, 105, w), foot: 10 }
      pitch = mix(pitch, -58 * D, w); drop = -.64 * w; armOut = .9 * w
    }
    if (p.fall > 0) { const w = min(1, p.fall / .35, (1 - p.fall) / .12 + .2); pitch = mix(pitch, 62 * D, w * .8); drop -= .38 * w; armUp = 1.1 * w; armOut = .4 * w }
    this.dive = (this.dive || 0) + ((p.dive || 0) - (this.dive || 0)) * (1 - Math.exp(-dt * 13))
    const dv = abs(this.dive)
    if (dv > .02) { roll = -this.dive * 1.35; drop -= .42 * dv; armUp = 2.7 * dv; legs.L.hip = mix(legs.L.hip, 12, dv); legs.R.hip = mix(legs.R.hip, 34, dv); legs.R.knee = mix(legs.R.knee, 60, dv) }
    this.up += ((p.joy ? 1 : 0) - this.up) * e
    // sway into turns
    const ax = (p.vx - this.vx) / max(dt, 1e-3), az = (p.vz - this.vz) / max(dt, 1e-3); this.vx = p.vx; this.vz = p.vz
    this.lean += (clamp(-(ax * Math.cos(p.face) - az * Math.sin(p.face)) * .018, -.35, .35) - this.lean) * e

    for (const s of 'LR') { const l = legs[s], h = l.hip * D, k = l.knee * D; b['thigh' + s].rotation.set(-h, 0, (s === 'L' ? 1 : -1) * mix(.085, .01, go)); b['shin' + s].rotation.x = k; b['foot' + s].rotation.x = l.foot * D + (p.slide > 0 ? 0 : h * .25 - k * .12); reach = max(reach, .42 * Math.cos(h) + .415 * Math.cos(h - k)) }
    const swing = Math.sin((p.phase - .02) * TAU), twist = swing * .16 * go * (.4 + f)
    const fly = f * .045 * max(0, Math.sin((p.phase * 2 - .55) * TAU))
    b.hips.position.y = .95 + (reach - .835) * (dv > .02 || p.slide > 0 ? .3 : 1) + fly + drop
    b.hips.rotation.set(pitch * .45, -twist * .8, roll + this.lean, 'YXZ')
    b.spine.rotation.set(pitch * .3 + Math.sin(time * 2 + p.phase) * .012, twist * .9, 0)
    b.chest.rotation.set(pitch * .25, twist * .9, 0)
    this.gaze = (this.gaze || 0) + (clamp(p.gaze || 0, -1.15, 1.15) - (this.gaze || 0)) * e
    b.head.rotation.set(-pitch * .7 + this.up * -.25 + .06, this.gaze - twist, -roll * .3 - this.lean * .6)
    const breathe = Math.sin(time * 1.7 + p.x) * .03 * (1 - go)
    for (const [s, q, axis] of [['L', 1, EL], ['R', -1, ER]]) {
      // arms work against the legs
      const a = -swing * q * mix(.3, .92, f) * go, raise = max(armUp, this.up * 2.75), w = min(1, raise)
      b['arm' + s].rotation.set(mix(-a + .2 * f - .1, -raise, w), 0, q * (-.42 + .02 * f - max(a, 0) * .16 + armOut + breathe + (raise ? .25 : 0)))
      b['fore' + s].quaternion.setFromAxisAngle(axis, mix(.42 + breathe, 1.62 + a * .5, f * go) * (1 - w * .8) * (1 - armOut * .5))
    }
    this.mesh.position.set(p.x, 0, p.z); this.mesh.rotation.y = p.face
  }
}
