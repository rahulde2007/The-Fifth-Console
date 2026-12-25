// A footballer: one smooth body sculpted from signed distance shapes at load,
// skinned to 14 bones and posed by hand-tuned running, kicking and diving curves.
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
const TORSO = [[.9, .16, .118], [1.08, .158, .112], [1.28, .192, .128], [1.4, .19, .108], [1.47, .12, .08], [1.52, .06, .06]]
const S = [.185, 1.43, 0], arm = (t) => [S[0] + A[0] * t, S[1] + A[1] * t, 0]
const ELBOW = arm(.29), WRIST = [...arm(.54).slice(0, 2), .012], HAND = [...arm(.61).slice(0, 2), .02], CUFF = arm(.2)

function body(x, y, z) {
  x = abs(x)
  let i = 0; while (i < 4 && y > TORSO[i + 1][0]) i++
  const a = TORSO[i], b = TORSO[i + 1], u = max(0, min(1, (y - a[0]) / (b[0] - a[0]))), s = u * u * (3 - 2 * u), rx = a[1] + (b[1] - a[1]) * s, rz = a[2] + (b[2] - a[2]) * s
  let d = max((sqrt((x / rx) ** 2 + (z / rz) ** 2) - 1) * min(rx, rz), .9 - y, y - 1.5)
  d = smin(d, cone(x, y, z, [.15, 1.43, 0], [.2, 1.41, 0], .06, .07), .07)
  d = smin(d, cuff(x, y, z, S, CUFF, .07, .078), .05)
  // bare arms
  d = min(d, smin(cone(x, y, z, S, ELBOW, .052, .043), cone(x, y, z, ELBOW, WRIST, .044, .028), .03))
  d = smin(d, cone(x, y, z, WRIST, HAND, .03, .036), .03)
  // neck and head
  d = smin(d, cone(x, y, z, [0, 1.44, -.01], [0, 1.58, .008], .062, .055), .04)
  let h = smin(blob(x, y, z, [0, 1.695, .008], [.077, .108, .096]), blob(x, y, z, [0, 1.635, .045], [.052, .052, .05]), .05)
  h = smin(h, cone(x, y, z, [0, 1.7, .1], [0, 1.67, .115], .009, .014), .02)
  h = min(h, blob(x, y, z, [.079, 1.68, 0], [.012, .03, .019]))
  h = smin(h, blob(x, y, z, [0, 1.725, -.014], [.086, .096, .102]), .012)
  d = smin(d, h, .03)
  // shorts, then legs, socks and boots
  d = min(d, smin(blob(x, y, z, [0, .92, 0], [.178, .12, .13]), cuff(x, y, z, [.09, .9, 0], [.112, .655, .004], .108, .112), .06))
  let l = smin(cone(x, y, z, [.095, .86, 0], [.1, .52, .008], .09, .056), cone(x, y, z, [.1, .5, .008], [.1, .37, -.018], .053, .058), .04)
  l = smin(l, cone(x, y, z, [.1, .37, -.018], [.1, .11, -.015], .058, .037), .03)
  l = smin(l, cone(x, y, z, [.1, .048, -.035], [.108, .036, .14], .044, .036), .03)
  return min(d, l)
}

// surface nets: one vertex per cell the surface passes through
function mesh() {
  const h = .0185, o = [-.62, -.02, -.17], n = [68, 101, 24], at = (i, j, k) => (k * n[1] + j) * n[0] + i
  const v = new Float32Array(n[0] * n[1] * n[2]), cell = new Int32Array(v.length).fill(-1), pos = [], idx = []
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[at(i, j, k)] = body(o[0] + i * h, o[1] + j * h, o[2] + k * h)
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
  const { pos, idx } = mesh(), n = pos.length / 3, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), nor = new Float32Array(n * 3), e = .004
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], g = [body(x + e, y, z) - body(x - e, y, z), body(x, y + e, z) - body(x, y - e, z), body(x, y, z + e) - body(x, y, z - e)], l = len(...g) || 1
    nor.set(g.map((c) => c / l), i * 3)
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
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(idx)
  return g
}

// kit, skin and hair are drawn by where on the body a pixel sits, so edges stay sharp
function kitMaterial(kit, digits) {
  const m = new THREE.MeshStandardMaterial({ roughness: .78 })
  const c = (hex) => ({ value: new THREE.Color(hex) })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cShirt: c(kit.shirt), cTrim: c(kit.trim), cShorts: c(kit.shorts), cSocks: c(kit.socks), cSkin: c(kit.skin), cHair: c(kit.hair), cBoots: c(kit.boots), tNum: { value: digits }, uNum: { value: kit.number } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform vec3 cShirt, cTrim, cShorts, cSocks, cSkin, cHair, cBoots; uniform sampler2D tNum; uniform float uNum;')
      .replace('#include <color_fragment>', `
        vec3 r = vRest; float ax = abs(r.x), along = dot(vec2(ax - .185, 1.43 - r.y), vec2(.571, .821));
        vec3 k = cShirt;
        float side = smoothstep(.128, .134, ax) * step(r.y, 1.36) * step(ax, .24);
        k = mix(k, cTrim, side * step(abs(r.z), .035));
        if (r.y < .935) { k = cShorts; k = mix(k, cTrim, smoothstep(.155, .165, ax) * step(abs(r.z), .03)); }
        if (r.y < .645) k = cSkin;
        if (r.y < .46) { k = cSocks; k = mix(k, cTrim, step(.405, r.y) * step(r.y, .43)); }
        if (r.y < .1 - max(r.z, 0.) * .2) k = cBoots;
        if (r.y < .016) k = vec3(.8);
        if (ax > .24 && r.y > .7) { k = along > .2 ? cSkin : along > .182 ? cTrim : cShirt; }
        if (r.y > 1.485 && ax < .13) k = r.y < 1.505 ? cTrim : cSkin;
        if (r.y > 1.55) {
          float line = mix(1.625, 1.765, smoothstep(-.03, .085, r.z)); vec3 hr = cHair * (.7 + .9 * fract(sin(dot(floor(r * 190.), vec3(12.9, 78.2, 37.7))) * 43758.5)); k = mix(cSkin, hr, smoothstep(line - .004, line + .004, r.y));
          float eye = length((vec2(ax, r.y) - vec2(.029, 1.692)) * vec2(1., 1.7)); if (r.z > .05) { k = mix(k, vec3(.03), smoothstep(.012, .008, eye)); k = mix(k, cHair, smoothstep(.006, .003, abs(r.y - 1.713 + ax * .1)) * step(.012, ax) * step(ax, .05)); k = mix(k, cSkin * .55, smoothstep(.005, .003, abs(r.y - 1.632)) * step(ax, .022)); }
        }
        vec2 nb = r.z < 0. ? vec2(.5 - r.x / .24, (r.y - 1.12) / .24) : vec2(.5 + (r.x) / .13, (r.y - 1.2) / .13);
        if (ax < .13 && nb.x > 0. && nb.x < 1. && nb.y > 0. && nb.y < 1.) k = mix(k, cTrim, textureGrad(tNum, vec2((nb.x + uNum - 1.) / 11., nb.y), dFdx(r.xy) * vec2(.38, 4.), dFdy(r.xy) * vec2(.38, 4.)).r);
        diffuseColor.rgb = k;`)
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
  constructor(geometry, kit, digits) {
    const bones = JOINTS.map(([name]) => Object.assign(new THREE.Bone(), { name }))
    JOINTS.forEach(([, p, x, y, z], i) => { const q = p < 0 ? [0, 0, 0, 0, 0] : JOINTS[p]; bones[i].position.set(x - q[2], y - q[3], z - q[4]); if (p >= 0) bones[p].add(bones[i]) })
    this.b = Object.fromEntries(bones.map((b) => [b.name, b]))
    this.mesh = new THREE.SkinnedMesh(geometry, kitMaterial(kit, digits))
    this.mesh.add(bones[0]); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(bones))
    this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.scale.setScalar(kit.size)
    this.lean = this.fast = this.up = 0; this.vx = this.vz = 0
  }

  // p: x, z, face, speed, phase (0..1), kick, slide, fall, dive, joy
  pose(p, dt, time) {
    const b = this.b, e = 1 - Math.exp(-dt * 9), go = clamp(p.speed / 1.2, 0, 1), sprint = clamp(p.speed / 8, 0, 1.1)
    this.fast += (clamp((p.speed - 1.8) / 2.6, 0, 1) - this.fast) * e
    const f = this.fast, legs = {}
    let reach = 0
    for (const [s, o] of [['L', 0], ['R', .5]]) {
      const t = p.phase + o, g = go * mix(1, .75 + sprint * .3, f)
      legs[s] = { hip: mix(4, mix(keys(WALK.hip, t), keys(RUN.hip, t), f), g), knee: mix(9, mix(keys(WALK.knee, t), keys(RUN.knee, t), f), g), foot: mix(-5, mix(keys(WALK.foot, t), keys(RUN.foot, t), f), go) }
    }
    let pitch = (3 + f * 9 * sprint) * D, roll = 0, drop = 0, armUp = 0, armOut = 0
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

    for (const s of 'LR') { const l = legs[s], h = l.hip * D, k = l.knee * D; b['thigh' + s].rotation.x = -h; b['shin' + s].rotation.x = k; b['foot' + s].rotation.x = l.foot * D + (p.slide > 0 ? 0 : h * .25 - k * .12); reach = max(reach, .42 * Math.cos(h) + .415 * Math.cos(h - k)) }
    const swing = Math.sin((p.phase - .02) * TAU), twist = swing * .16 * go * (.4 + f)
    const fly = f * .045 * max(0, Math.sin((p.phase * 2 - .55) * TAU))
    b.hips.position.y = .95 + (reach - .835) * (dv > .02 || p.slide > 0 ? .3 : 1) + fly + drop
    b.hips.rotation.set(pitch * .45, -twist * .8, roll + this.lean, 'YXZ')
    b.spine.rotation.set(pitch * .3 + Math.sin(time * 2 + p.phase) * .012, twist * .9, 0)
    b.chest.rotation.set(pitch * .25, twist * .9, 0)
    b.head.rotation.set(-pitch * .7 + this.up * -.25, -twist, -roll * .3 - this.lean * .6)
    const breathe = Math.sin(time * 1.7 + p.x) * .03 * (1 - go)
    for (const [s, q, axis] of [['L', 1, EL], ['R', -1, ER]]) {
      // arms work against the legs
      const a = -swing * q * mix(.28, .72, f) * go, raise = max(armUp, this.up * 2.75)
      const arm = b['arm' + s]
      arm.rotation.set(mix(-a + .12 * f - .06, -raise, min(1, raise)), 0, q * (-.47 + .1 * f + armOut + breathe + (raise ? .25 : 0)))
      b['fore' + s].quaternion.setFromAxisAngle(axis, mix(.28 + breathe, 1.45 + a * -.45, f * go) * (1 - min(1, raise) * .8) * (1 - armOut * .5))
    }
    this.mesh.position.set(p.x, 0, p.z); this.mesh.rotation.y = p.face
  }
}
