// The footballers: real scanned people and motion capture from Microsoft's
// Rocketbox library (MIT licence, see public/players), dressed in our kits.
// Kicks, slides, dives and lunges are posed on top. Metres; the body faces +z.
import * as THREE from 'three'

const DIR = '/players/', D = Math.PI / 180, TAU = Math.PI * 2, { min, max, abs } = Math, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp
const step = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x) }

export async function loadSquad() {
  const picture = (name, color, cut) => new THREE.TextureLoader().loadAsync(`${DIR}${name}.webp`).then((t) => { if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (!cut) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t })
  const res = await fetch(`${DIR}players.bin`); if (!res.ok || /html/.test(res.headers.get('content-type'))) throw new Error('players.bin')
  const buf = await res.arrayBuffer(), size = new DataView(buf).getUint32(0, true), d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))), base = 4 + size
  const view = (T, [o, n]) => new T(buf, base + o, n)
  const shape = (m) => {
    const g = new THREE.BufferGeometry(), set = (name, arr, n, norm) => g.setAttribute(name, new THREE.BufferAttribute(arr, n, norm))
    set('position', view(Float32Array, m.pos), 3); set('normal', view(Int8Array, m.nor), 4, true); set('uv', view(Float32Array, m.uv), 2); set('skinIndex', view(Uint8Array, m.si), 4); set('skinWeight', view(Uint8Array, m.sw), 4, true)
    g.setIndex(new THREE.BufferAttribute(view(Uint16Array, m.idx), 1)); return g
  }
  const bodies = await Promise.all(d.bodies.map(async (b) => { const [map, mask, bump] = await Promise.all([picture(`${b.id}-body`, true), picture(`${b.id}-mask`), picture(`${b.id}-body-n`)]); return { geo: shape(b.mesh), map, mask, bump, skin: b.skin } }))
  const heads = await Promise.all(d.heads.map(async (h) => {
    const [map, bump, cards] = await Promise.all([picture(`${h.id}-head`, true), picture(`${h.id}-head-n`), h.cards && picture(`${h.id}-cards`, true)])
    const face = new THREE.MeshStandardMaterial({ map, normalMap: bump, roughness: .62 }); finish(face, 'face')
    const strands = cards && new THREE.MeshStandardMaterial({ map: cards, alphaTest: .35, side: THREE.DoubleSide, roughness: .7 })
    return { geo: shape(h.mesh), face, cards: h.cards && shape(h.cards), strands, skin: h.skin }
  }))
  // where every bone rests, for turning plain rotations into this skeleton's own
  const n = d.bones.length, at = Object.fromEntries(d.bones.map((b, i) => [b.replace('Bip01_', ''), i])), restQ = [], restP = [], inv = []
  d.rest.forEach((r, i) => {
    const p = new THREE.Vector3(...r.slice(0, 3)), q = new THREE.Quaternion(...r.slice(3)), up = d.parent[i]
    if (up >= 0) { p.applyQuaternion(restQ[up]).add(restP[up]); q.premultiply(restQ[up]) }
    restP.push(p); restQ.push(q); inv.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)).invert())
  })
  const clips = Object.fromEntries(Object.entries(d.clips).map(([k, c]) => [k, { ...c, q: Float32Array.from(view(Int16Array, c.q), (v) => v / 32767), y: view(Float32Array, c.y) }]))
  return { d, n, at, restQ, inv, clips, bodies, heads }
}

// floodlights catching the edges, so players stand out from the grass
const RIM = 'float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.); outgoingLight += diffuseColor.rgb * rim * vec3(.4, .48, .6) * max(0., .4 + normal.y);\n#include <opaque_fragment>'
function finish(m, name, more) {
  m.onBeforeCompile = (s) => { more?.(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', RIM) }
  m.customProgramCacheKey = () => name
}

// the original black and white strip, with every colour swapped for ours.
// mask: red = pale parts of the pattern, green = piping, blue = cloth.
// print: shirt numbers on the top row, the two sponsors below.
function kitMaterial(kit, print, body, skin) {
  const m = new THREE.MeshStandardMaterial({ map: body.map, normalMap: body.bump, roughness: .8, side: THREE.DoubleSide, shadowSide: THREE.FrontSide }), c = (hex) => ({ value: new THREE.Color(hex) })
  const lin = (v) => new THREE.Color().setRGB(...v, THREE.SRGBColorSpace), a = lin(skin), b = lin(body.skin)
  finish(m, 'kit', (s) => {
    Object.assign(s.uniforms, { tMask: { value: body.mask }, tNum: { value: print }, uNum: { value: kit.number }, uTeam: { value: kit.team }, uSkin: { value: new THREE.Vector3(a.r / b.r, a.g / b.g, a.b / b.b) },
      cShirt: c(kit.shirt), cBand: c(kit.band), cTrim: c(kit.trim), cShorts: c(kit.shorts), cSocks: c(kit.socks), cInk: c(kit.ink), cLogo: c(kit.logo) })
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tMask, tNum; uniform float uNum, uTeam; uniform vec3 uSkin, cShirt, cBand, cTrim, cShorts, cSocks, cInk, cLogo;
      float cloth = 0.;
      float inside(vec2 p){ vec2 q = step(0., p) * step(p, vec2(1.)); return q.x * q.y; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 m = texture2D(tMask, vMapUv).rgb; vec2 t = vec2(vMapUv.x, 1. - vMapUv.y); float sx = min(t.x, 1. - t.x);
        bool shorts = (sx < .3 && t.y < .25) || (sx < .35 && t.y < .1), socks = sx < .262 && t.y > .28 && t.y < .59;
        vec3 k = shorts ? mix(cShorts, cTrim, m.r) : socks ? mix(cTrim, cSocks, m.r) : mix(cShirt, cBand, m.r);
        k = mix(k, cTrim, m.g);
        vec2 nb = vec2((.605 - t.x) / .21, (t.y - .19) / .21), sp = vec2((t.x - .405) / .19, (.668 - t.y) / .062);
        k = mix(k, cInk, texture2D(tNum, vec2((clamp(nb.x, .02, .98) + uNum - 1.) / 11., .5 + clamp(nb.y, .02, .98) * .5)).r * inside(nb));
        k = mix(k, cLogo, texture2D(tNum, vec2((clamp(sp.x, .01, .99) + uTeam) * .5, clamp(sp.y, .02, .98) * .5)).r * inside(sp));
        cloth = m.b; float top = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), low = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)), bare = smoothstep(.15, .4, 1. - low / max(top, .001)); // boots are grey, skin is not
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.), uSkin, bare), k * diffuseColor.rgb * 1.49, cloth);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.58, .85, cloth);')
  })
  return m
}

// the poses nobody was filmed doing, as turns away from the standing pose
const line = (a, t) => { t = clamp(t, 0, 1) * (a.length - 1); const i = min(Math.floor(t), a.length - 2), f = t - i; return mix(a[i], a[i + 1], f * f * (3 - 2 * f)) }
const EL = new THREE.Vector3(-.69, -.72, 0), ER = new THREE.Vector3(-.69, .72, 0)
const LEGS = { L: ['L_Thigh', 'L_Calf', 'L_Foot'], R: ['R_Thigh', 'R_Calf', 'R_Foot'] }, ARMS = { L: ['L_UpperArm', 'L_Forearm'], R: ['R_UpperArm', 'R_Forearm'] }
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e0 = new THREE.Euler(), WHITE = '#ffffff'

export class Footballer {
  // kit: colours, number, team, face (which head), body (0 or 1), size
  constructor(squad, kit, print) {
    this.s = squad; this.mesh = new THREE.Group()
    const head = squad.heads[kit.face], body = squad.bodies[kit.body]
    this.bones = squad.d.bones.map((name, i) => { const b = new THREE.Bone(), r = squad.d.rest[i]; b.name = name; b.position.set(...r.slice(0, 3)); b.quaternion.set(...r.slice(3)); return b })
    squad.d.parent.forEach((p, i) => { (p < 0 ? this.mesh : this.bones[p]).add(this.bones[i]) })
    const skeleton = new THREE.Skeleton(this.bones, squad.inv), part = (g, m) => { if (!g) return; const o = new THREE.SkinnedMesh(g, m); o.bind(skeleton, new THREE.Matrix4()); o.castShadow = true; o.frustumCulled = false; this.mesh.add(o) }
    part(body.geo, kitMaterial({ ink: WHITE, logo: WHITE, ...kit }, print, body, head.skin)); part(head.geo, head.face); part(head.cards, head.strands)
    this.mesh.scale.setScalar(kit.size)
    this.q = new Float32Array(squad.n * 4); this.lean = this.pitch = this.fast = this.up = this.gaze = this.dive = 0; this.vx = this.vz = 0; this.shift = Math.random()
  }

  // mix one frame of a motion into this.q
  add(name, t, w) {
    if (w < .002) return 0
    const c = this.s.clips[name], n = this.s.n * 4, f = (t % 1 + 1) % 1 * c.frames, i = Math.floor(f) % c.frames, j = (i + 1) % c.frames, u = f - Math.floor(f), a = i * n, b = j * n, { q } = this, s = c.q
    for (let k = 0; k < n; k += 4) {
      const flip = s[a + k] * s[b + k] + s[a + k + 1] * s[b + k + 1] + s[a + k + 2] * s[b + k + 2] + s[a + k + 3] * s[b + k + 3] < 0 ? -1 : 1
      const x = s[a + k] * (1 - u) + s[b + k] * u * flip, y = s[a + k + 1] * (1 - u) + s[b + k + 1] * u * flip, z = s[a + k + 2] * (1 - u) + s[b + k + 2] * u * flip, v = s[a + k + 3] * (1 - u) + s[b + k + 3] * u * flip
      const g = q[k] * x + q[k + 1] * y + q[k + 2] * z + q[k + 3] * v < 0 ? -w : w
      q[k] += x * g; q[k + 1] += y * g; q[k + 2] += z * g; q[k + 3] += v * g
    }
    return (c.y[i] * (1 - u) + c.y[j] * u) * w
  }
  // set a bone to a turn (given in body directions) away from rest, by weight
  put(name, turn, w) {
    if (w < .002) return
    const i = this.s.at[name], p = this.s.d.parent[i]; q1.copy(turn).multiply(this.s.restQ[i]); if (p >= 0) q1.premultiply(q0.copy(this.s.restQ[p]).invert())
    this.bones[i].quaternion.slerp(q1, min(1, w))
  }
  // turn a bone further, in body directions
  nudge(name, x, y, z) {
    const i = this.s.at[name], p = this.s.d.parent[i], q = q1.setFromEuler(e0.set(x, y, z, 'YXZ'))
    if (p >= 0) { q0.copy(this.s.restQ[p]); q.multiply(q0).premultiply(q0.invert()) }
    this.bones[i].quaternion.premultiply(q)
  }

  // p: x, z, face, speed, phase (0..1), kick, slide, fall, dive, joy, gaze (where to look, from straight ahead)
  pose(p, dt, time) {
    const e = 1 - Math.exp(-dt * 9), s = p.speed, { bones, q } = this, turn = this.turn ??= new THREE.Quaternion(), rot = (x, y, z, o = 'XYZ') => turn.setFromEuler(e0.set(x, y, z, o))
    this.fast += (s - this.fast) * e; this.up += ((p.joy ? 1 : 0) - this.up) * e
    // the filmed part: standing, walking, running, sprinting
    const go = step(this.fast / 1.1), run = step((this.fast - 1.7) / 1.5), sprint = step((this.fast - 3.4) / 3), cheer = this.up * (1 - go)
    q.fill(0)
    let y = this.add('idle', time / this.s.clips.idle.time * (.9 + this.shift * .2) + this.shift, (1 - go) * (1 - cheer))
    y += this.add('cheer', time / this.s.clips.cheer.time + this.shift, cheer)
    y += this.add('walk', p.phase, go * (1 - run)); y += this.add('run', p.phase, go * run * (1 - sprint)); y += this.add('sprint', p.phase, go * run * sprint)
    for (let i = 0, k = 0; i < bones.length; i++, k += 4) bones[i].quaternion.set(q[k], q[k + 1], q[k + 2], q[k + 3]).normalize()

    // the posed part
    const legs = { L: [10, 18, -6], R: [10, 18, -6] }; let pitch = 0, roll = 0, drop = 0, armUp = 0, armOut = 0, leg = 0, back = 0, arms = 0
    if (p.kick > 0) { // the striking leg whips through
      const k = 1 - p.kick / .42, w = min(1, p.kick / .12, k / .12 + .3)
      legs.R = [line([-34, 38, 74, 52, 14], k), line([88, 26, 8, 22, 18], k), 30]; legs.L = [6, 20, -4]; pitch = -7 * D; armOut = .6; leg = w; back = w * .7; arms = w * .6
    }
    if (p.slide > 0) { const w = min(1, p.slide / .2, (.75 - p.slide) / .1); legs.R = [74, 6, 8]; legs.L = [62, 105, 10]; pitch = -58 * D; drop = -.64 * w; armOut = .9; leg = back = max(leg, w); arms = w }
    if (p.fall > 0) { const w = min(1, p.fall / .35, (1 - p.fall) / .12 + .2); legs.L = [28, 92, 35]; legs.R = [4, 84, 35]; pitch = 50 * D; drop -= .1 * w; armUp = 1.15; armOut = .35; back = max(back, w * .85); arms = leg = max(leg, w) }
    this.dive += ((p.dive || 0) - this.dive) * (1 - Math.exp(-dt * 13))
    const dv = abs(this.dive)
    if (dv > .02) { roll = -this.dive * 1.35; drop -= .42 * dv; armUp = 2.7; armOut = 0; arms = max(arms, dv); leg = max(leg, dv); legs.L = [12, 18, 20]; legs.R = [34, 60, 20] }
    const cheerRun = this.up * go; if (cheerRun > arms) { armUp = 2.75; armOut = .25; arms = cheerRun }

    // lean into turns, forward when setting off, back when braking
    const ax = (p.vx - this.vx) / max(dt, 1e-3), az = (p.vz - this.vz) / max(dt, 1e-3), fx = Math.sin(p.face), fz = Math.cos(p.face); this.vx = p.vx; this.vz = p.vz
    this.lean += (clamp(-(ax * fz - az * fx) * .018, -.32, .32) - this.lean) * e; this.pitch += (clamp((ax * fx + az * fz) * .012, -.16, .16) - this.pitch) * e

    if (leg > .002) for (const d of 'LR') {
      const [h, k, f] = legs[d]
      this.put(LEGS[d][0], rot(-h * D, 0, (d === 'L' ? 1 : -1) * .05), leg); this.put(LEGS[d][1], rot(k * D, 0, 0), leg); this.put(LEGS[d][2], rot(f * D, 0, 0), leg)
    }
    if (leg > .002) { const reach = max(...'LR'.split('').map((d) => .398 * Math.cos(legs[d][0] * D) + .396 * Math.cos((legs[d][0] - legs[d][1]) * D))) + .1; y = mix(y, dv > .02 || p.slide > 0 ? .895 + (reach - .895) * .3 : reach, leg) }
    if (back > .002) { this.put('Pelvis', rot(0, 0, 0), back); this.put('Spine', rot(pitch * .3, 0, 0), back); this.put('Spine1', rot(pitch * .1, 0, 0), back); this.put('Spine2', rot(pitch * .1, 0, 0), back); this.put('Head', rot(-pitch * .6, 0, 0), back) }
    if (arms > .002) for (const [d, o, axis] of [['L', 1, EL], ['R', -1, ER]]) {
      this.put(ARMS[d][0], rot(-armUp, 0, o * (armOut - .55 + (armUp > 1 ? .25 : 0))), arms); this.put(ARMS[d][1], turn.setFromAxisAngle(axis, armUp > 1 ? .05 : .35), arms)
    }
    this.gaze += (clamp(p.gaze || 0, -1.1, 1.1) - this.gaze) * e
    const g = this.gaze * (1 - max(back, dv) * .7); this.nudge('Neck', 0, g * .35, 0); this.nudge('Head', this.up * go * -.2, g * .5, 0)
    // the whole body, hinged at the hips
    const root = this.s.at.Bip01; bones[root].position.set(0, y + drop, 0)
    if (back > .002) this.put('Bip01', rot(pitch * .5, 0, 0), back)
    this.nudge('Bip01', this.pitch * (1 - back), 0, roll + this.lean)
    this.mesh.position.set(p.x, 0, p.z); this.mesh.rotation.y = p.face
  }
}
