// The ground the match is played on: pitch, goals, boards, stands and crowd.
import * as THREE from 'three'

export const LX = 52.5, LZ = 34, GOAL = 3.66, BAR = 2.44
const FONT = '"Host Grotesk", "Helvetica Neue", Arial, sans-serif'
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b)

export function texture(w, h, draw, repeat, mono) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); if (!mono) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat) }
  return t
}

function pitch() {
  const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vP;
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float ln(float d, float a){ return 1. - smoothstep(.065 - a * .5, .065 + a, abs(d)); }
      float box(vec2 p, vec2 b, float a){ vec2 q = abs(p) - b; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.); return ln(d, a); }`)
      .replace('#include <color_fragment>', `
        vec2 p = vP, a2 = fwidth(p); float a = max(length(a2) * .6, .001), ax = abs(p.x);
        // mown in bands both ways
        float w = .12, s1 = smoothstep(-w, w, sin(p.x / 5.25 * PI)), s2 = smoothstep(-w, w, sin(p.y / 6.8 * PI));
        vec3 g = mix(vec3(.026, .092, .02), vec3(.046, .142, .03), s1 * .72 + s2 * .28);
        float inside = step(ax, 52.5) * step(abs(p.y), 34.); g = mix(vec3(.024, .08, .02), g, inside);
        g *= .84 + .32 * vn(p * .22) * (.6 + .8 * vn(p * 1.3));
        float fine = clamp(1. - a * 9., 0., 1.); g *= 1. + fine * (vn(p * vec2(38., 11.)) - .5) * .7 + (vn(p * vec2(9., 4.)) - .5) * .24;
        float worn = exp(-dot((vec2(ax, p.y) - vec2(50.5, 0.)) * vec2(.45, .3), (vec2(ax, p.y) - vec2(50.5, 0.)) * vec2(.45, .3))) + .35 * exp(-dot(p, p) * .2);
        g = mix(g, vec3(.15, .15, .06), worn * .4 * vn(p * 2.4));
        vec2 q = vec2(ax, p.y);
        float l = max(box(p, vec2(52.5, 34.), a), ln(p.x, a) * step(abs(p.y), 34.));
        l = max(l, ln(length(p) - 9.15, a)); l = max(l, 1. - smoothstep(.2, .2 + a, length(p)));
        l = max(l, box(q - vec2(44.25, 0.), vec2(8.25, 20.16), a)); l = max(l, box(q - vec2(49.75, 0.), vec2(2.75, 9.16), a));
        l = max(l, 1. - smoothstep(.16, .16 + a, length(q - vec2(41.5, 0.)))); l = max(l, ln(length(q - vec2(41.5, 0.)) - 9.15, a) * step(ax, 36.));
        l = max(l, ln(length(vec2(ax - 52.5, abs(p.y) - 34.)) - 1., a) * inside);
        diffuseColor.rgb = mix(g, vec3(.86), l * .9);`)
  }
  const o = new THREE.Mesh(new THREE.PlaneGeometry(150, 110).rotateX(-Math.PI / 2), m); o.receiveShadow = true
  return o
}

// the stands follow a horseshoe around three sides; the camera has the fourth
const RX = LX + 8.5, RZ = LZ + 7.5, RC = 13
function ring(s, off) { // s: metres along the front row, off: metres back from it
  const side = LZ - 2 + RZ - RC, arc = Math.PI / 2 * RC, far = 2 * (RX - RC)
  if (s < side) return [RX + off, LZ - 2 - s, 1, 0]
  s -= side
  if (s < arc) { const a = s / RC; return [RX - RC + Math.cos(a) * (RC + off), -(RZ - RC) - Math.sin(a) * (RC + off), Math.cos(a), -Math.sin(a)] }
  s -= arc
  if (s < far) return [RX - RC - s, -RZ - off, 0, -1]
  s -= far
  if (s < arc) { const a = Math.PI / 2 + s / RC; return [-(RX - RC) + Math.cos(a) * (RC + off), -(RZ - RC) - Math.sin(a) * (RC + off), Math.cos(a), -Math.sin(a)] }
  return [-RX - off, -(RZ - RC) + (s - arc), -1, 0]
}
const LENGTH = 2 * (LZ - 2 + RZ - RC) + Math.PI * RC + 2 * (RX - RC)

function loft(profile, material, us = 1) {
  const N = 150, pos = [], uv = [], idx = []
  for (let i = 0; i <= N; i++) profile.forEach(([o, y], j) => { const [x, z] = ring(i / N * LENGTH, o); pos.push(x, y, z); uv.push(i / N * us, j / (profile.length - 1)) })
  for (let i = 0; i < N; i++) for (let j = 0; j < profile.length - 1; j++) { const a = i * profile.length + j, b = a + profile.length; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  material.side = THREE.DoubleSide
  return new THREE.Mesh(g, material)
}

function crowd(tiers) {
  const cols = 8, atlas = texture(1024, 512, (g) => {
    const tops = ['#0657da', '#ffffff', '#0a3fa6', '#00b9dc', '#1c2233', '#0657da', '#c9ced8', '#8e1f2d'], skins = ['#d9a583', '#8a5a3c', '#f0c8a8', '#5d3b28', '#c58f6c']
    for (let r = 0; r < 2; r++) for (let i = 0; i < cols; i++) {
      g.save(); g.translate(i * 128 + 64, r * 256); g.lineCap = g.lineJoin = 'round'
      const skin = skins[(i * 3 + r) % 5]
      g.strokeStyle = tops[i]; g.lineWidth = 24; g.beginPath() // arms, up in the second row
      if (r) { g.moveTo(-30, 128); g.lineTo(-44, 66); g.moveTo(30, 128); g.lineTo(44, 66) } else { g.moveTo(-32, 128); g.lineTo(-38, 196); g.moveTo(32, 128); g.lineTo(38, 196) } g.stroke()
      g.fillStyle = skin; for (const q of [-1, 1]) { g.beginPath(); g.arc(q * (r ? 46 : 38), r ? 48 : 208, 11, 0, 7); g.fill() }
      g.fillStyle = tops[i]; g.beginPath(); g.roundRect(-36, 108, 72, 150, 22); g.fill()
      if (i % 3 === 0) { g.fillStyle = '#ffffff'; g.fillRect(-30, 112, 60, 15) } // scarf
      g.fillStyle = skin; g.beginPath(); g.ellipse(0, 78, 21, 27, 0, 0, 7); g.fill()
      g.fillStyle = ['#1a120d', '#3b2616', '#0e0c0b', '#6b4423'][i % 4]; g.beginPath(); g.ellipse(0, 66, 23, 19, 0, Math.PI, 0); g.fill()
      g.restore()
    }
  })
  const seats = []
  for (const { off, y, rows } of tiers) for (let r = 0; r < rows; r++) for (let s = rnd(.6); s < LENGTH; s += rnd(.72, .58)) if (Math.random() < .9) seats.push([s, off + r * .85, y + r * .47])
  const g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(.78, 1.5).translate(0, .62, 0)
  g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv; g.instanceCount = seats.length
  const at = new Float32Array(seats.length * 4), who = new Float32Array(seats.length * 3)
  seats.forEach(([s, o, y], i) => { const [x, z, nx, nz] = ring(s, o); at.set([x, y, z, Math.atan2(-nx, -nz)], i * 4); who.set([Math.floor(rnd(cols)), rnd(), rnd(1.05, .55)], i * 3) })
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('aWho', new THREE.InstancedBufferAttribute(who, 3))
  const m = new THREE.ShaderMaterial({
    alphaToCoverage: true, uniforms: { tMap: { value: atlas }, uTime: { value: 0 }, uJoy: { value: 0 } },
    vertexShader: `attribute vec4 aAt; attribute vec3 aWho; uniform float uTime, uJoy; varying vec2 vUv; varying float vL;
      void main(){ float t = uTime * (1.4 + aWho.y) + aWho.y * 40., up = step(aWho.y, uJoy * 1.1 + .04), hop = abs(sin(t * mix(1., 3.2, uJoy))) * mix(.04, .34, uJoy);
        vec3 p = position; p.x += p.y * sin(t * .7) * .05; p.y += hop; float c = cos(aAt.w), s = sin(aAt.w);
        vUv = vec2((aWho.x + uv.x) / 8., (uv.y + 1. - up) * .5); vL = aWho.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(aAt.xyz + vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z), 1.); }`,
    fragmentShader: `uniform sampler2D tMap; varying vec2 vUv; varying float vL; void main(){ vec4 c = texture2D(tMap, vUv, 1.2); if (c.a < .35) discard; gl_FragColor = vec4(c.rgb / max(c.a, .01) * vL * .2, c.a); }`,
  })
  const o = new THREE.Mesh(g, m); o.frustumCulled = false
  return o
}

export class Stadium {
  constructor(scene) {
    const add = (o) => (scene.add(o), o), flat = (color, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) })
    add(pitch())
    const tiers = [{ off: 1, y: 1.5, rows: 20 }, { off: 19.5, y: 14.2, rows: 17 }]
    add(loft([[0, 0], [0, 1.5]], new THREE.MeshStandardMaterial({ color: '#0a3fa6', roughness: .8 })))
    add(loft([[0, 1.5], [18, 11.4], [18, 12.2]], new THREE.MeshStandardMaterial({ color: '#0c1430', roughness: 1 })))
    add(loft([[18.6, 14], [34, 22.4], [34, 31]], new THREE.MeshStandardMaterial({ color: '#0c1430', roughness: 1 })))
    add(loft([[34, 31], [9, 28.5], [9, 27.7]], new THREE.MeshStandardMaterial({ color: '#1a2140', roughness: 1 })))
    add(loft([[8.9, 28.45], [8.9, 27.85]], flat('#dff0ff', 7)))
    this.crowd = add(crowd(tiers))

    // the ribbon between the tiers and the boards at the touchline
    this.ads = texture(4096, 96, (g, w, h) => {
      g.textBaseline = 'middle'; g.textAlign = 'center'
      ;[['K3VIN', '#0657da', '#fff'], ['PLAY HAS NO LIMITS', '#ffffff', '#0657da'], ['△   ○   ✕   □', '#0a0a0f', '#ffffff'], ['केVIN द विNCI', '#00d9ff', '#0a0a0f']].forEach(([t, bg, fg], i) => {
        g.fillStyle = bg; g.fillRect(i * w / 4, 0, w / 4 + 1, h); g.fillStyle = fg; g.font = `800 66px ${FONT}`; g.fillText(t, (i + .5) * w / 4, h / 2 + 4)
      })
    }, [1, 1])
    const led = new THREE.MeshBasicMaterial({ map: this.ads, color: new THREE.Color(1, 1, 1).multiplyScalar(.95) })
    const board = (w, x, z, ry) => {
      const g = new THREE.PlaneGeometry(w, 1.05), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * w / 56)
      const m = add(new THREE.Mesh(g, led)); m.position.set(x, .55, z); m.rotation.y = ry
    }
    board(118, 0, -LZ - 4.6, 0); board(LZ * 2 + 9, -LX - 5.4, 0, Math.PI / 2); board(LZ * 2 + 9, LX + 5.4, 0, -Math.PI / 2)
    const ribbon = loft([[18.3, 12.3], [18.3, 13.9]], led, 8); ribbon.geometry.attributes.uv.array.forEach((_, i, a) => { if (i % 2 === 0) a[i] = -a[i] }); add(ribbon)

    // goals, with nets that bulge where the ball hits
    const white = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .35 })
    this.hit = { value: new THREE.Vector4(0, -99, 0, 9) }
    const net = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { uHit: this.hit },
      vertexShader: `varying vec2 vUv; uniform vec4 uHit; void main(){ vUv = uv; vec3 p = position; float d = distance(p, uHit.xyz), t = uHit.w; p.x += sign(p.x) * exp(-d * d * .7) * exp(-t * 1.8) * cos(t * 9.) * .75 * step(52.6, abs(p.x)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `varying vec2 vUv; void main(){ vec2 w = fwidth(vUv), g = abs(fract(vUv - .5) - .5) / max(w, 1e-4); float l = 1. - min(min(g.x, g.y), 1.); float far = clamp(max(w.x, w.y) * 1.6, 0., 1.); gl_FragColor = vec4(vec3(.85), mix(l * .8, .2, far)); }`,
    })
    const cast = (m) => { m.castShadow = true; return add(m) }
    for (const q of [-1, 1]) {
      const P = (x, y, z) => new THREE.Vector3(q * (LX + x), y, z)
      const bar = (a, b, r = .06) => { const v = new THREE.Vector3().subVectors(b, a), m = cast(new THREE.Mesh(new THREE.CylinderGeometry(r, r, v.length(), 14), white)); m.position.copy(a).addScaledVector(v, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()) }
      bar(P(0, 0, -GOAL), P(0, BAR, -GOAL)); bar(P(0, 0, GOAL), P(0, BAR, GOAL)); bar(P(0, BAR, -GOAL - .06), P(0, BAR, GOAL + .06))
      const sheet = (a, b, c, d, u, v) => { // a grid between four corners
        const n = 14, pos = [], uv = [], idx = [], e = new THREE.Vector3(), f = new THREE.Vector3()
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { e.lerpVectors(a, b, i / n); f.lerpVectors(d, c, i / n); e.lerp(f, j / n); pos.push(e.x, e.y, e.z); uv.push(i / n * u, j / n * v); if (i < n && j < n) { const k = i * (n + 1) + j; idx.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1) } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); add(new THREE.Mesh(g, net))
      }
      sheet(P(2.1, 0, -GOAL), P(2.1, 0, GOAL), P(1.2, BAR, GOAL), P(1.2, BAR, -GOAL), 46, 17); sheet(P(0, BAR, -GOAL), P(0, BAR, GOAL), P(1.2, BAR, GOAL), P(1.2, BAR, -GOAL), 46, 8)
      for (const e of [-GOAL, GOAL]) sheet(P(0, 0, e), P(2.1, 0, e), P(1.2, BAR, e), P(0, BAR, e), 13, 17)
      for (const e of [-LZ, LZ]) { // corner flags
        bar(P(0, 0, e), P(0, 1.5, e), .02)
        const f = cast(new THREE.Mesh(new THREE.PlaneGeometry(.45, .32), new THREE.MeshStandardMaterial({ color: '#00d9ff', side: THREE.DoubleSide }))); f.position.set(q * LX - .23, 1.34, e)
      }
    }
  }
  bulge(x, y, z) { this.hit.value.set(x, y, z, 0) }
  update(dt, joy) {
    this.hit.value.w += dt; this.ads.offset.x = (this.ads.offset.x + dt * .012) % 1
    const u = this.crowd.material.uniforms; u.uTime.value += dt; u.uJoy.value += (joy - u.uJoy.value) * (1 - Math.exp(-dt * 4))
  }
}
