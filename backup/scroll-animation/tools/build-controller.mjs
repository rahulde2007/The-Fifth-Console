// Sculpts the controller body as signed distance functions, meshes each part,
// and writes public/controller.bin. Run with: npm run model
//
// Units: 1 = 15mm. +x right, +y towards the shoulder buttons, +z towards the viewer.
import { writeFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { MeshoptSimplifier } from 'meshoptimizer'
import { layout } from '../src/layout.js'

const COARSE = 0.06, FINE = 0.028 // grid size for hidden and visible parts

// ---------- 2D shapes, traced in pixels (origin 0,400 / 100px per unit) ----------
const px = (pts) => pts.map(([x, y]) => [x / 100, (400 - y) / 100])
const mirror = (pts) => pts.map(([x, y]) => [-x, y])
function chaikin(pts, n) {
  for (let k = 0; k < n; k++) {
    const out = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length]
      out.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75])
    }
    pts = out
  }
  return pts
}
const outlineHalf = px([
  [0, 40], [110, 42], [208, 46], [290, 47], [345, 52], [388, 74], [420, 108], [445, 155], [470, 215], [495, 300], [515, 400],
  [527, 500], [531, 590], [524, 660], [506, 718], [472, 758], [428, 780], [388, 786], [362, 752], [343, 690],
  [324, 620], [302, 560], [274, 510], [236, 491], [170, 490], [0, 493],
])
const outline = chaikin([...outlineHalf, ...mirror(outlineHalf).slice(1, -1).reverse()], 2)
const panelR = chaikin(px([
  [238, -60], [234, 40], [228, 90], [214, 160], [203, 212], [208, 246], [240, 276], [290, 335], [335, 410], [368, 490],
  [395, 580], [425, 670], [458, 745], [480, 860], [700, 900], [700, -60],
]), 4)
const panelL = mirror(panelR)
const touchHalf = px([[0, 237], [120, 237], [150, 236], [168, 226], [178, 200], [192, 140], [208, 45], [214, -60]])
const touch = chaikin([...touchHalf, ...mirror(touchHalf).slice(1).reverse()], 3)

function polySDF(poly, x, y) {
  let d = Infinity, s = 1
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j]
    const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay
    const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9)))
    const dx = wx - ex * t, dy = wy - ey * t
    d = Math.min(d, dx * dx + dy * dy)
    const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s
  }
  return s * Math.sqrt(d)
}

// The silhouette distance is blurred and read back through a cubic B-spline so
// the shell has no creases along its medial axis.
const G = { x0: -7.5, y0: -6, h: 0.08, w: 188, n: 150 }
const field = (() => {
  let f = new Float64Array(G.w * G.n)
  for (let j = 0; j < G.n; j++) for (let i = 0; i < G.w; i++) f[j * G.w + i] = polySDF(outline, G.x0 + i * G.h, G.y0 + j * G.h)
  const r = 5, k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * 1.7 ** 2)))
  const sum = k.reduce((a, b) => a + b)
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const o = new Float64Array(f.length)
    for (let j = 0; j < G.n; j++) for (let i = 0; i < G.w; i++) {
      let a = 0
      for (let q = -r; q <= r; q++) {
        const ii = Math.max(0, Math.min(G.w - 1, i + q * dx)), jj = Math.max(0, Math.min(G.n - 1, j + q * dy))
        a += f[jj * G.w + ii] * k[q + r]
      }
      o[j * G.w + i] = a / sum
    }
    f = o
  }
  return f
})()
const bs = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6]
function outlineSDF(x, y) {
  const u = Math.max(1, Math.min(G.w - 3.001, (x - G.x0) / G.h)), v = Math.max(1, Math.min(G.n - 3.001, (y - G.y0) / G.h))
  const i = Math.floor(u), j = Math.floor(v), a = bs(u - i), b = bs(v - j)
  let s = 0
  for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) s += field[(j + q - 1) * G.w + i + p - 1] * a[p] * b[q]
  return s
}

// ---------- 3D helpers ----------
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25 }
const smin = (a, b, k) => -smax(-a, -b, k)
const len2 = Math.hypot

const bendZ = (x, y) => -0.036 * Math.max(0, 2.2 - y) ** 2 - 0.016 * x * x - 0.05 * Math.max(0, y - 2.4) ** 2
const halfT = (x, y) => 1.12 + 0.24 * ss(2.2, 4.4, Math.abs(x)) - 0.26 * ss(-1.8, -3.9, y) - 0.12 * ss(1.6, 3.6, y)

function bodyXY(x, y) { return { d: outlineSDF(x, y), zc: bendZ(x, y), H: halfT(x, y) } }
function body(b, z, off = 0) {
  const R = 1.0
  const qx = b.d + R - off, qz = Math.abs(z - b.zc) - b.H + R - off
  return Math.min(Math.max(qx, qz), 0) + len2(Math.max(qx, 0), Math.max(qz, 0)) - R
}
const SPLIT = -0.22
const GAP = 0.018
// The shells are hollow, with walls this thick (src/internals.js seats its ribs on the inside).
const WALL = 0.2
const hollow = (d, c, z) => smax(d, -body(c, z, -WALL), 0.05)

function pillSDF(x, y, p) {
  const c = Math.cos(-p.rot || 0), s = Math.sin(-p.rot || 0), dx = x - p.x, dy = y - p.y
  const lx = dx * c - dy * s, ly = dx * s + dy * c
  return p.horizontal
    ? len2(Math.max(Math.abs(lx) - p.half, 0), ly) - p.r
    : len2(lx, Math.max(Math.abs(ly) - p.half, 0)) - p.r
}
const dpadPolys = layout.dpad.map((k) => k.outline)

function holes(x, y, right) {
  let d = Infinity
  if (right) for (const b of layout.face) d = Math.min(d, len2(x - b.x, y - b.y) - layout.faceR - 0.035)
  else for (const p of dpadPolys) d = Math.min(d, polySDF(p, x, y) - 0.035)
  return Math.min(d, pillSDF(x, y, right ? layout.options : layout.create) - 0.025)
}
const rbox = (x, y, z, a, b, c, r) => {
  const qx = Math.abs(x) - a + r, qy = Math.abs(y) - b + r, qz = Math.abs(z) - c + r
  return len2(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r
}

const panel = (poly, right) => ({
  xy: (x, y) => ({ ...bodyXY(x, y), p: polySDF(poly, x, y) + GAP, h: holes(x, y, right) }),
  f: (c, z) => {
    let d = smax(body(c, z), c.p, 0.09)
    d = smax(d, c.zc + SPLIT + GAP - z, 0.05)
    d = hollow(d, c, z)
    return smax(d, -c.h, 0.08) // through-holes for buttons
  },
})

const collarXY = (x, y) => layout.sticks.map((s) => len2(x - s.x, y - s.y))
const parts = {
  panelR: panel(panelR, true),
  panelL: panel(panelL, false),
  touchpad: {
    xy: (x, y) => ({ ...bodyXY(x, y), p: polySDF(touch, x, y) + GAP }),
    f: (c, z) => hollow(smax(smax(body(c, z, 0.03), c.p, 0.1), c.zc + 0.3 - z, 0.05), c, z),
  },
  core: {
    xy: (x, y) => ({
      ...bodyXY(x, y), y,
      p: Math.min(polySDF(panelR, x, y), polySDF(panelL, x, y)), t: polySDF(touch, x, y),
      s: collarXY(x, y), m: pillSDF(x, y, layout.mute),
    }),
    f: (c, z) => {
      let d = body(c, z, -0.05)
      const top = c.zc + c.H
      for (const r of c.s) d = smin(d, smax(r - 0.86, Math.abs(z - (top - 0.25)) - 0.48, 0.24), 0.42)
      // hollow, but keep a tube round each stick
      d = smax(d, -smax(body(c, z, -WALL - .05), 0.86 - Math.min(...c.s), 0.1), 0.05)
      d = smax(d, c.zc + SPLIT + GAP - z, 0.05)
      d = smax(d, GAP - c.p, 0.06)
      d = smax(d, 0.02 - c.t, 0.05)
      for (const r of c.s) d = smax(d, 0.7 - r, 0.1)
      d = smax(d, -smax(c.m - 0.02, top - 0.22 - z, 0.02), 0.04)
      return d
    },
  },
  light: {
    xy: (x, y) => ({ ...bodyXY(x, y), y, t: polySDF(touch, x, y) }),
    f: (c, z) => smax(smax(body(c, z, -0.025), Math.abs(c.t - 0.075) - 0.032, 0.03), Math.max(c.y - 3.15, c.zc + 0.5 - z), 0.03),
  },
  back: {
    xy: bodyXY,
    f: (c, z) => hollow(smax(body(c, z), z - c.zc - SPLIT + GAP, 0.07), c, z),
  },
  // Dark lining just under the shell, so gaps read as shadow instead of holes.
  lining: {
    xy: (x, y) => ({ ...bodyXY(x, y), s: Math.min(...collarXY(x, y)) }),
    f: (c, z) => smax(body(c, z, -0.24), -smax(c.s - 0.74, c.zc + c.H - 0.85 - z, 0.05), 0.05),
  },
  triggers: {
    xy: (x, y) => ({ x: Math.abs(x), y }),
    f: (c, z) => {
      const x = c.x - 3.12, tilt = -0.2 * x
      const bumper = rbox(x, c.y - 3.3 - tilt, z + 0.42, 0.92, 0.38, 0.27, 0.2)
      const zz = z + 1.45, curve = 0.16 * zz * zz
      const trig = rbox(x, c.y - 3.12 - tilt + curve, zz, 0.86 - 0.08 * Math.max(0, -zz), 0.62, 0.68, 0.32)
      return Math.min(bumper, trig)
    },
  },
}

// Everything together, used for ambient occlusion and culling hidden faces.
const solid = (x, y, z) => {
  let d = Infinity
  for (const k in parts) { if (k === 'lining') continue; const p = parts[k]; d = Math.min(d, p.f(p.xy(x, y), z)) }
  return d
}

// ---------- naive surface nets ----------
// Tight bounds keep the fine grids quick.
const bounds = {
  panelR: { x: [1.8, 5.8], z: [-2.2, 1.7] }, panelL: { x: [-5.8, -1.8], z: [-2.2, 1.7] },
  touchpad: { x: [-2.4, 2.4], y: [1.3, 4.3], z: [-0.4, 1.7] }, light: { x: [-2.6, 2.6], y: [1.3, 4.3], z: [-0.2, 1.7] },
  core: { z: [-2.4, 1.9] }, back: { z: [-3.2, 0.2] }, triggers: { y: [2, 4.3], z: [-3, 0.4] },
}
function mesh(name) {
  const part = parts[name], cull = name === 'light'
  const STEP = name === 'lining' ? COARSE : FINE
  const B = { x: [-5.8, 5.8], y: [-4.3, 4.3], z: [-3.2, 1.9], ...bounds[name] }
  const nx = Math.ceil((B.x[1] - B.x[0]) / STEP), ny = Math.ceil((B.y[1] - B.y[0]) / STEP), nz = Math.ceil((B.z[1] - B.z[0]) / STEP)
  const v = new Float32Array(nx * ny * nz), at = (i, j, k) => (j * nx + i) * nz + k
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const X = B.x[0] + i * STEP, Y = B.y[0] + j * STEP
    if (name !== 'triggers' && outlineSDF(X, Y) > 0.25) { v.fill(1, at(i, j, 0), at(i, j, nz)); continue }
    const c = part.xy(X, Y)
    // far from the surface, leap ahead by a safe fraction of the distance
    for (let k = 0; k < nz;) {
      const d = part.f(c, B.z[0] + k * STEP)
      const n = Math.max(1, Math.floor(Math.abs(d) / (STEP * 2)))
      v.fill(d, at(i, j, k), at(i, j, Math.min(nz, k + n)))
      k += n
    }
  }
  const id = new Int32Array(v.length).fill(-1), P = [], I = []
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [n & 1, (n >> 1) & 1, (n >> 2) & 1])
  const edges = []
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b])
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) for (let k = 0; k < nz - 1; k++) {
    const q = corners.map(([a, b, c]) => v[at(i + a, j + b, k + c)])
    let m = 0
    for (let n = 0; n < 8; n++) if (q[n] < 0) m |= 1 << n
    if (m === 0 || m === 255) continue
    let sx = 0, sy = 0, sz = 0, n = 0
    for (const [a, b] of edges) if ((q[a] < 0) !== (q[b] < 0)) {
      const t = q[a] / (q[a] - q[b]), A = corners[a], C = corners[b]
      sx += A[0] + (C[0] - A[0]) * t; sy += A[1] + (C[1] - A[1]) * t; sz += A[2] + (C[2] - A[2]) * t; n++
    }
    id[at(i, j, k)] = P.length / 3
    P.push(B.x[0] + (i + sx / n) * STEP, B.y[0] + (j + sy / n) * STEP, B.z[0] + (k + sz / n) * STEP)
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d) }
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let k = 1; k < nz - 1; k++) {
    const s = v[at(i, j, k)] < 0
    if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s)
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s)
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s)
  }

  const f = (x, y, z) => part.f(part.xy(x, y), z)
  const grad = (x, y, z, e = 0.008) => {
    const c = part.xy(x, y)
    const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), part.f(c, z + e) - part.f(c, z - e)].map((a) => a / (2 * e))
    return [g, Math.hypot(...g) || 1]
  }
  const pos = new Float32Array(P), nor = new Float32Array(P.length), ao = new Float32Array(P.length / 3)
  for (let a = 0; a < pos.length; a += 3) {
    let [x, y, z] = pos.subarray(a, a + 3)
    const [ox, oy, oz] = [x, y, z]
    for (let it = 0; it < 1; it++) {
      const [g, l] = grad(x, y, z), d = Math.max(-STEP, Math.min(STEP, f(x, y, z) / l)) * 0.9
      x -= g[0] / l * d; y -= g[1] / l * d; z -= g[2] / l * d
    }
    if (Math.hypot(x - ox, y - oy, z - oz) > STEP) [x, y, z] = [ox, oy, oz]
    pos.set([x, y, z], a)
    const [g, l] = grad(x, y, z)
    nor.set([g[0] / l, g[1] / l, g[2] / l], a)
  }
  // drop the hidden underside of the light strip
  const kept = []
  if (cull) {
    for (let t = 0; t < I.length; t += 3) {
      const c = [0, 1, 2].map((q) => (pos[I[t] * 3 + q] + pos[I[t + 1] * 3 + q] + pos[I[t + 2] * 3 + q]) / 3)
      if (body(bodyXY(c[0], c[1]), c[2]) > -0.3) kept.push(I[t], I[t + 1], I[t + 2])
    }
  }
  const src = new Uint32Array(cull ? kept : I)
  const [simp] = MeshoptSimplifier.simplifyWithAttributes(src, pos, 3, nor, 3, [0.35, 0.35, 0.35], null, Math.floor(src.length * 0.05 / 3) * 3, ['triggers', 'lining'].includes(name) ? 0.0008 : 0.0004, [])
  // compact
  const map = new Map(), OP = [], ON = [], OI = []
  for (const q of simp) {
    if (!map.has(q)) { map.set(q, map.size); OP.push(...pos.subarray(q * 3, q * 3 + 3)); ON.push(...nor.subarray(q * 3, q * 3 + 3)) }
    OI.push(map.get(q))
  }
  const AO = OP.length / 3
  const occ = new Uint8Array(AO)
  for (let a = 0; a < AO; a++) {
    const p = OP.slice(a * 3, a * 3 + 3), n = ON.slice(a * 3, a * 3 + 3)
    let o = 0, w = 1
    for (const h of [0.06, 0.14, 0.28, 0.5]) { o += w * Math.max(0, h - solid(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h)) / h; w *= 0.75 }
    // light dies off quickly with depth below the shell
    const depth = name === 'triggers' ? 0 : Math.min(0, body(bodyXY(p[0], p[1]), p[2]) + 0.07)
    occ[a] = Math.round(255 * Math.max(0.02, 1 - o * 0.42) * Math.exp(depth * 11))
  }
  return { pos: new Float32Array(OP), nor: Int8Array.from(ON, (a) => Math.round(Math.max(-1, Math.min(1, a)) * 127)), ao: occ, idx: new Uint32Array(OI), raw: src.length / 3 }
}

await MeshoptSimplifier.ready
// One worker per part; the main thread only packs the results.
if (!isMainThread) {
  parentPort.postMessage(mesh(workerData))
  process.exit(0)
}
const meshes = Object.fromEntries(await Promise.all(Object.keys(parts).map((name) => new Promise((ok, fail) => {
  new Worker(new URL(import.meta.url), { workerData: name }).once('message', (m) => ok([name, m])).once('error', fail)
}))))
const header = { parts: {}, anchors: {} }, chunks = []
let offset = 0
const push = (arr) => {
  const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), pad = Buffer.alloc((4 - (buf.length % 4)) % 4)
  const o = offset
  chunks.push(buf, pad); offset += buf.length + pad.length
  return [o, arr.length]
}
for (const [name, m] of Object.entries(meshes)) {
  const verts = m.pos.length / 3
  header.parts[name] = { position: push(m.pos), normal: push(m.nor), ao: push(m.ao), index: push(verts < 65536 ? Uint16Array.from(m.idx) : m.idx), wide: verts >= 65536 }
  console.log(name.padEnd(9), 'tris', m.raw, '->', m.idx.length / 3, 'verts', verts)
}

// Where buttons sit: height and tilt of the smooth shell under each one.
const anchor = (x, y) => {
  const top = (a, b) => { const c = bodyXY(a, b); let lo = c.zc, hi = 4; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; body(c, m) < 0 ? lo = m : hi = m } return lo }
  const e = 0.05, n = [-(top(x + e, y) - top(x - e, y)) / (2 * e), -(top(x, y + e) - top(x, y - e)) / (2 * e), 1], l = Math.hypot(...n)
  return { p: [x, y, top(x, y)], n: n.map((a) => a / l) }
}
const A = header.anchors
layout.face.forEach((b) => (A[b.name] = anchor(b.x, b.y)))
layout.dpad.forEach((b) => (A[b.name] = anchor(b.x, b.y)))
layout.sticks.forEach((s, i) => (A['stick' + i] = anchor(s.x, s.y)))
for (const k of ['create', 'options', 'mute', 'home']) A[k] = anchor(layout[k].x, layout[k].y)

const json = Buffer.from(JSON.stringify(header)), jpad = Buffer.alloc((4 - (json.length % 4)) % 4, 32)
const size = Buffer.alloc(4); size.writeUInt32LE(json.length + jpad.length)
const out = Buffer.concat([size, json, jpad, ...chunks])
writeFileSync(new URL('../public/controller.bin', import.meta.url), out)
console.log('controller.bin', (out.length / 1024).toFixed(0), 'KB')
