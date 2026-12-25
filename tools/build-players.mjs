// Turns Microsoft Rocketbox avatars (MIT licence) into the small files the match loads.
// node tools/build-players.mjs <folder with the .fbx and .tga files>
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import * as THREE from 'three'
globalThis.window ??= globalThis
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) }
const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js')
const SRC = process.argv[2].replace(/\/?$/, '/'), OUT = new URL('../public/players/', import.meta.url).pathname.replaceAll('%20', ' ')
const BODIES = [['Sports_Male_02', 'm301'], ['Sports_Male_03', 'm300']]
const HEADS = [['Sports_Male_02', 'm301'], ['Sports_Male_03', 'm300'], ['Male_Adult_12', 'm007'], ['Male_Adult_08', 'm014'], ['Male_Adult_16', 'm019'], ['Male_Adult_10', 'm024']]
const CLIPS = [['idle', 'm_idle_breathe_01', 28], ['walk', 'm_walk_neutral', 24], ['run', 'm_run_neutral', 24], ['sprint', 'm_run_fast_01', 24], ['cheer', 'm_cheer_03', 64]]
const load = (f) => { const b = fs.readFileSync(SRC + f), g = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); g.updateMatrixWorld(true); return g }

// ---------- skeleton: the face is folded into the head, legs hang from the pelvis ----------
const rig = load('Sports_Male_02.fbx'), bones = []
rig.traverse((o) => { if (!/^Bip01/.test(o.name) || /Footsteps|Nub/.test(o.name)) return; for (let p = o.parent; p; p = p.parent) if (p.name === 'Bip01_Head') return; bones.push(o.name) })
bones.sort((a, b) => (/Thigh|Calf|Foot|Toe/.test(a) ? 1 : 0) - (/Thigh|Calf|Foot|Toe/.test(b) ? 1 : 0))
const parentOf = (n) => /Thigh/.test(n) ? 'Bip01_Pelvis' : rig.getObjectByName(n).parent.name
const parent = bones.map((n) => bones.indexOf(parentOf(n)))
if (parent.some((p, i) => p >= i)) throw new Error('bones out of order')
const world = (g, n) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(); g.getObjectByName(n).matrixWorld.decompose(p, q, new THREE.Vector3()); return { p: p.multiplyScalar(.01), q } }
const rest = bones.map((n) => world(rig, n))
const local = (w) => w.map((b, i) => parent[i] < 0 ? { p: b.p.clone(), q: b.q.clone() } : { p: b.p.clone().sub(w[parent[i]].p).applyQuaternion(w[parent[i]].q.clone().invert()), q: w[parent[i]].q.clone().invert().multiply(b.q) })

const chunks = []; let at = 0
const put = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), o = at; chunks.push(b); at += b.length; const pad = (4 - at % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad } return [o, arr.length] }

// ---------- meshes ----------
function pick(g, test, neck) {
  let m; g.traverse((o) => { if (o.isMesh) m = o })
  const { position, normal, uv, skinIndex, skinWeight } = m.geometry.attributes, mats = [].concat(m.material), nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld)
  const map = m.skeleton.bones.map((b) => { let o = b; while (o && !bones.includes(o.name)) o = o.parent; return Math.max(0, bones.indexOf(o?.name)) })
  const seen = new Map(), out = { pos: [], nor: [], uv: [], si: [], sw: [], idx: [] }, v = new THREE.Vector3()
  for (const gr of m.geometry.groups) if (test(mats[gr.materialIndex].name)) for (let i = gr.start; i < gr.start + gr.count; i++) {
    const w = {}; for (let k = 0; k < 4; k++) { const f = skinWeight.getComponent(i, k); if (f) { const b = map[skinIndex.getComponent(i, k)]; w[b] = (w[b] || 0) + f } }
    const ws = Object.entries(w).sort((a, b) => b[1] - a[1]), sum = ws.reduce((s, a) => s + a[1], 0) || 1; while (ws.length < 4) ws.push([0, 0])
    const p = v.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld).multiplyScalar(.01).toArray(), n =  v.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize().toArray(), t = [uv.getX(i), uv.getY(i)]
    // necks cut for an open collar are carried on down inside the shirt
    if (neck && p[1] < 1.545 && n[1] < .9) { const t = Math.min(1, (1.545 - p[1]) / .05); p[0] *= 1 + .3 * t; p[2] = p[2] * (1 + .22 * t) + .004 * t; p[1] -= .03 * t }
    const key = [...p.map((x) => x.toFixed(4)), ...n.map((x) => x.toFixed(2)), ...t.map((x) => x.toFixed(4))].join()
    let id = seen.get(key)
    if (id === undefined) { id = seen.size; seen.set(key, id); out.pos.push(...p); out.nor.push(...n.map((x) => Math.round(x * 127)), 0); out.uv.push(...t); const q = ws.map((a) => Math.round(a[1] / sum * 255)); q[0] += 255 - q.reduce((a, b) => a + b); out.si.push(...ws.map((a) => +a[0])); out.sw.push(...q) }
    out.idx.push(id)
  }
  return out.idx.length ? { pos: put(new Float32Array(out.pos)), nor: put(new Int8Array(out.nor)), uv: put(new Float32Array(out.uv)), si: put(new Uint8Array(out.si)), sw: put(new Uint8Array(out.sw)), idx: put(new Uint16Array(out.idx)), tris: out.idx.length / 3 } : null
}
const files = Object.fromEntries([...new Set([...BODIES, ...HEADS].map((a) => a[0]))].map((f) => [f, load(f + '.fbx')]))
const bodies = BODIES.map(([f, id]) => ({ id, mesh: pick(files[f], (n) => n.endsWith('_body')) }))
const heads = HEADS.map(([f, id]) => ({ id, mesh: pick(files[f], (n) => n.endsWith('_head'), !f.startsWith('Sports')), cards: pick(files[f], (n) => n.endsWith('_opacity')) }))

// ---------- motion capture, resampled; walks and runs start as the left foot lands ----------
const clips = {}
for (const [name, file, frames] of CLIPS) {
  const g = load(file + '.max.fbx'), a = g.animations[0], mix = new THREE.AnimationMixer(g); mix.clipAction(a).play()
  const cyc = frames < 28 || name === 'idle', sample = (t) => { mix.setTime(Math.min(t, a.duration - 1e-4)); g.updateMatrixWorld(true) }
  let start = 0
  if (/walk|run|sprint/.test(name)) { let best = -9; for (let i = 0; i < 60; i++) { sample(i / 60 * a.duration); const z = world(g, 'Bip01_L_Foot').p.z - world(g, 'Bip01').p.z; if (z > best) { best = z; start = i / 60 } } }
  const q = new Int16Array(frames * bones.length * 4), y = new Float32Array(frames)
  for (let f = 0; f < frames; f++) {
    sample((start + f / (cyc ? frames : frames - 1)) % 1.0001 * a.duration)
    const l = local(bones.map((n) => world(g, n))); y[f] = l[0].p.y
    l.forEach((b, i) => b.q.toArray().forEach((c, k) => { q[(f * bones.length + i) * 4 + k] = Math.round(c * 32767) }))
  }
  clips[name] = { frames, time: a.duration, q: put(q), y: put(y) }
}

// ---------- pictures ----------
const N = 2048
const read = (f, fmt = 'rgb24', size = N) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-i', SRC + f, '-vf', `scale=${size}:${size}:flags=area`, '-f', 'rawvideo', '-pix_fmt', fmt, '-'], { maxBuffer: 1e9 }); if (r.status) throw new Error(r.stderr); return r.stdout }
const write = (buf, fmt, from, to, name, quality) => {
  const png = spawnSync('ffmpeg', ['-v', 'error', '-f', 'rawvideo', '-pix_fmt', fmt, '-s', `${from}x${from}`, '-i', '-', '-vf', `scale=${to}:${to}:flags=area`, '-f', 'image2pipe', '-c:v', 'png', '-'], { input: buf, maxBuffer: 1e9 }); if (png.status) throw new Error(png.stderr)
  const web = spawnSync('cwebp', ['-quiet', '-m', '4', '-sharp_yuv', '-q', quality, '-o', `${OUT}${name}.webp`, '--', '-'], { input: png.stdout, maxBuffer: 1e9 }); if (web.status) throw new Error(web.stderr)
}
const step = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
// lettering and badges on the original kit, painted out: [x0, y0, x1, y1, white?]
const ERASE = [[.41, .603, .59, .675, 1], [.445, .565, .4825, .6, 0], [.4835, .555, .5165, .602, 1], [.5165, .555, .552, .602, 0], [.43, .2, .57, .41, 0], [.145, .14, .2, .197, 0], [.8, .18, .86, .194, 0], [.2795, .42, .293, .47, 1]]
const mean = {}
for (const [, id] of BODIES) {
  const c = read(`${id}_body_color.tga`), mask = Buffer.alloc(N * N * 3), s = [0, 0, 0]; let n = 0
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = (j * N + i) * 3, x = i / N, y = j / N, sx = Math.min(x, 1 - x), r = c[o] / 255, g = c[o + 1] / 255, b = c[o + 2] / 255, L = (r + g + b) / 3
    const pipe = y < .64 && (sx > .2 || y < .212) ? step(.3, .5, r - Math.max(g, b)) : 0
    const cloth = (sx < .3 && y < .2005) || (sx < .262 && y > .31 && y < .575) || (sx > .262 && y < .585) || (sx > .29 && y < .66) || (sx > .325 && y < .84) || (sx > .33 && y < .92 && y - .84 < (sx - .33) * 1.2 && id === 'm300') || pipe > .5
    const knee = sx < .3 && y > .19 && y < .315 && pipe < .5 && Math.max(r, g, b) - Math.min(r, g, b) > .1 // skin beside the hem
    if (!cloth || knee) { if (sx < .2 && y > .68 && y < .82) { s[0] += r; s[1] += g; s[2] += b; n++ } continue }
    let white = step(.28, .52, L), shade = white > .5 ? L / .8 : 1 + (L - .12) * 1.6, trim = pipe
    for (const [x0, y0, x1, y1, w] of ERASE) if (x > x0 && x < x1 && y > y0 && y < y1) { white = w; shade = 1; trim = 0 }
    if (trim > .5) shade = r / .82
    mask[o] = white * 255; mask[o + 1] = trim * 255; mask[o + 2] = 255
    c[o] = c[o + 1] = c[o + 2] = Math.max(.45, Math.min(1.15, shade)) / 1.2 * 255
  }
  mean[id] = s.map((v) => v / n)
  write(c, 'rgb24', N, 1024, `${id}-body`, 84); write(mask, 'rgb24', N, 1024, `${id}-mask`, 92); write(read(`${id}_body_normal.tga`), 'rgb24', N, 1024, `${id}-body-n`, 84)
}
for (const h of heads) {
  const c = read(`${h.id}_head_color.tga`), s = [0, 0, 0]; let n = 0
  for (let j = Math.floor(.5 * N); j < .56 * N; j++) for (let i = Math.floor(.36 * N); i < .64 * N; i++) { const o = (j * N + i) * 3; for (let k = 0; k < 3; k++) s[k] += c[o + k] / 255; n++ }
  h.skin = s.map((v) => +(v / n).toFixed(3))
  write(c, 'rgb24', N, 1024, `${h.id}-head`, 84); write(read(`${h.id}_head_normal.tga`), 'rgb24', N, 512, `${h.id}-head-n`, 84)
  if (h.cards) write(read(`${h.id}_opacity_color.tga`, 'rgba', 1024), 'rgba', 1024, 512, `${h.id}-cards`, 84)
}
for (const b of bodies) b.skin = mean[b.id].map((v) => +v.toFixed(3))
const l = local(rest), head = Buffer.from(JSON.stringify({ bones, parent, rest: l.map((b) => [...b.p.toArray(), ...b.q.toArray()].map((v) => +v.toFixed(6))), bodies, heads, clips }))
const pad = Buffer.alloc((4 - head.length % 4) % 4, 32), size = Buffer.alloc(4); size.writeUInt32LE(head.length + pad.length)
fs.writeFileSync(OUT + 'players.bin', Buffer.concat([size, head, pad, ...chunks]))
fs.copyFileSync(SRC + 'LICENSE.md', OUT + 'LICENSE.txt')
console.log(bones.length, 'bones', bodies.map((b) => [b.id, b.mesh.tris, b.skin]), heads.map((h) => [h.id, h.mesh.tris, h.cards?.tris, h.skin]), Object.entries(clips).map(([k, c]) => [k, c.time.toFixed(2)]))
