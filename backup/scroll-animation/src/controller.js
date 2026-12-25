// Loads the sculpted shell and adds the parts that move: buttons, d-pad, sticks.
import * as THREE from 'three'
import { layout } from './layout.js'
import { drawLetter } from './title.js'
import { buildInternals } from './internals.js'
import { grain } from './textures.js'

const Z = new THREE.Vector3(0, 0, 1)

// Exploded view. Each piece slides from its seat by `to`, and starts moving at
// `at` (0 to 1), so the shell opens from the outside in.
const PIECES = {
  buttonsL: { to: [-.6, .2, 8.2], at: 0 },
  buttonsR: { to: [.6, .2, 8.2], at: 0 },
  panelL: { to: [-.8, -.3, 6.1], at: .08 },
  panelR: { to: [.1, .3, 6.5], at: .08 },
  touchpad: { to: [0, .9, 6.4], at: .04 },
  light: { to: [0, .6, 4.7], at: .14 },
  core: { to: [0, 0, 3.4], at: .2 },
  sticks: { to: [0, .1, 1.3], at: .28 },
  board: { to: [0, .3, -.9], at: .34 },
  motors: { to: [0, -.3, -2.2], at: .36 },
  battery: { to: [0, -2.7, -1.6], at: .38 },
  triggers: { to: [0, .8, -2.4], at: .3 },
  back: { to: [0, 0, -5.2], at: .16 },
}

// Points on the pieces that callouts attach to; `tall` replaces `p` on portrait screens.
const CALLOUTS = [
  { text: 'Button caps', piece: 'buttonsL', p: [-3.36, 1.0, 1.0], row: 1 },
  { text: 'Touchpad', piece: 'touchpad', p: [0, 3.5, .9], tall: [-1.5, 2.6, 1.1], row: 0 },
  { text: 'Front shell', piece: 'panelL', p: [-4.5, -2.3, .3], row: 1 },
  { text: 'Centre frame', piece: 'core', p: [3.6, -2.7, -.1], row: 1 },
  { text: 'Thumbsticks', piece: 'sticks', p: [1.68, 1.3, 1.5], tall: [-1.68, .1, .3], row: 0 },
  { text: 'Main board', piece: 'board', p: [3.6, 2.95, 0], row: 0 },
  { text: 'Haptic motors', piece: 'motors', p: [4.0, -1.75, 0], row: 1 },
  { text: 'Battery', piece: 'battery', p: [0, .32, 0], row: 1 },
  { text: 'Adaptive triggers', piece: 'triggers', p: [3.1, 3.6, -1.3], tall: [-3.05, 1.9, -.7], row: 0 },
  { text: 'Rear shell', piece: 'back', p: [4.6, -2.6, -1], row: 1 },
]
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10) }

async function loadParts() {
  const res = await fetch(`${import.meta.env.BASE_URL}controller.bin`)
  if (!res.ok) throw new Error(`controller.bin: ${res.status}`)
  const buf = await res.arrayBuffer()
  const size = new DataView(buf).getUint32(0, true), base = 4 + size
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size)))
  const parts = {}
  for (const [name, p] of Object.entries(head.parts)) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, base + p.position[0], p.position[1]), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, base + p.normal[0], p.normal[1]), 3, true))
    g.setAttribute('ao', new THREE.BufferAttribute(new Uint8Array(buf, base + p.ao[0], p.ao[1]), 1, true))
    g.setIndex(new THREE.BufferAttribute(new (p.wide ? Uint32Array : Uint16Array)(buf, base + p.index[0], p.index[1]), 1))
    // planar uv, only used for the fine surface grain
    const pos = g.attributes.position, uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) { uv[i * 2] = pos.getX(i) + pos.getZ(i) * .5; uv[i * 2 + 1] = pos.getY(i) + pos.getZ(i) * .5 }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    parts[name] = g
  }
  return { parts, anchors: head.anchors }
}

// Baked per-vertex occlusion darkens reflections in the seams and stick wells.
const aoAmount = { value: 1 } // eased off as the shell opens and seams stop existing
function withAO(m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uAo = aoAmount
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao; varying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo = ao;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAo; uniform float uAo;')
      .replace('#include <aomap_fragment>', `
        float ao = mix(1., vAo, uAo);
        reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1., ao, .6);
        reflectedLight.indirectSpecular *= ao * ao; reflectedLight.directSpecular *= ao;`)
  }
  return m
}

function canvasTexture(size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size
  draw(c.getContext('2d'), size)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const symbols = {
  triangle: (g) => { g.moveTo(128, 78); g.lineTo(177, 162); g.lineTo(79, 162); g.closePath() },
  circle: (g) => g.arc(128, 128, 50, 0, 7),
  cross: (g) => { g.moveTo(86, 86); g.lineTo(170, 170); g.moveTo(170, 86); g.lineTo(86, 170) },
  square: (g) => g.rect(84, 84, 88, 88),
}

// Clear-cap look: pale core, darker refracted ring, symbol printed underneath.
const faceTexture = (name) => canvasTexture(256, (g) => {
  const r = g.createRadialGradient(128, 128, 60, 128, 128, 128)
  r.addColorStop(0, '#dfe2e7'); r.addColorStop(.52, '#d3d7dd'); r.addColorStop(.74, '#aab0ba'); r.addColorStop(.84, '#e9ecf0'); r.addColorStop(1, '#b9bec8')
  g.fillStyle = r; g.fillRect(0, 0, 256, 256)
  g.strokeStyle = '#4a4e57'; g.lineWidth = 12; g.lineJoin = 'round'
  g.beginPath(); symbols[name](g); g.stroke()
})

const knurl = () => canvasTexture(256, (g, s) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, s, s)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const px = (x + (y % 2) / 2) * 16, py = y * 16, r = g.createRadialGradient(px + 8, py + 8, 0, px + 8, py + 8, 8)
    r.addColorStop(0, '#fff'); r.addColorStop(1, '#404040')
    g.fillStyle = r; g.beginPath(); g.arc(px + 8, py + 8, 7.5, 0, 7); g.fill()
  }
}, false)

const decal = (w, h, draw) => new THREE.Mesh(
  new THREE.PlaneGeometry(w, h),
  new THREE.MeshStandardMaterial({ map: canvasTexture(256, draw), transparent: true, roughness: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
)

export async function buildController() {
  const { parts, anchors } = await loadParts()
  const root = new THREE.Group()
  const shellGrain = grain([.9, .9]), softGrain = grain([1.6, 1.6], 8)
  const mat = {
    white: withAO(new THREE.MeshPhysicalMaterial({ color: '#d6d9df', roughness: .46, bumpMap: shellGrain, bumpScale: .06, side: THREE.DoubleSide, clearcoat: .3, clearcoatRoughness: .4 })),
    black: withAO(new THREE.MeshPhysicalMaterial({ color: '#16171a', side: THREE.DoubleSide, roughness: .48, bumpMap: softGrain, bumpScale: .1, clearcoat: .15, clearcoatRoughness: .3 })),
    light: withAO(new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveIntensity: 1.6 })),
    lining: new THREE.MeshBasicMaterial({ color: '#060607' }),
    rubber: new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: .62 }),
    gloss: new THREE.MeshPhysicalMaterial({ color: '#121316', roughness: .38, clearcoat: .5, clearcoatRoughness: .3 }),
  }
  const skin = { panelL: 'white', panelR: 'white', touchpad: 'white', back: 'white', core: 'black', triggers: 'black', light: 'light', lining: 'lining' }
  const pieces = Object.fromEntries(Object.keys(PIECES).map((k) => { const g = new THREE.Group(); root.add(g); return [k, g] }))
  let lining
  for (const [name, geo] of Object.entries(parts)) {
    const m = new THREE.Mesh(geo, mat[skin[name]])
    if (name === 'lining') { lining = m; root.add(m) } else pieces[name].add(m)
  }
  const inside = buildInternals()
  for (const k of ['board', 'battery', 'motors']) pieces[k].add(inside[k])
  pieces.triggers.add(inside.gears)
  pieces.back.add(inside.ribs)
  const hiddenParts = [inside.board, inside.battery, inside.motors, inside.gears, inside.ribs]

  const pressables = []
  const seat = (name, piece, sink = 0) => {
    const a = anchors[name], g = new THREE.Group(), n = new THREE.Vector3(...a.n)
    g.position.set(...a.p).addScaledVector(n, -sink)
    g.quaternion.setFromUnitVectors(Z, n)
    pieces[piece].add(g)
    return g
  }
  const pressable = (name, piece, depth, ...meshes) => {
    const seatGroup = seat(name, piece), cap = new THREE.Group()
    cap.add(...meshes); seatGroup.add(cap)
    const item = { name, cap, depth, down: 0, v: 0, held: false }
    meshes.forEach((m) => (m.userData.press = item))
    pressables.push(item)
  }

  // face buttons
  const R = layout.faceR
  const profile = [[0, .13], [R * .55, .125], [R * .8, .105], [R * .93, .07], [R, 0], [R, -.35]].map(([x, y]) => new THREE.Vector2(x, y))
  const curve = new THREE.SplineCurve(profile.slice(0, 5)).getPoints(20).concat(profile[5])
  const cap = new THREE.LatheGeometry(curve.reverse(), 48).rotateX(Math.PI / 2)
  const uv = cap.attributes.uv, cp = cap.attributes.position
  for (let i = 0; i < uv.count; i++) uv.setXY(i, cp.getX(i) / R / 2 + .5, cp.getY(i) / R / 2 + .5)
  for (const b of layout.face)
    pressable(b.name, 'buttonsR', .09, new THREE.Mesh(cap, new THREE.MeshPhysicalMaterial({ map: faceTexture(b.name), roughness: .3, clearcoat: 1, clearcoatRoughness: .04 })))

  // d-pad
  const padMat = new THREE.MeshPhysicalMaterial({ color: '#cdd1d8', roughness: .3, clearcoat: 1, clearcoatRoughness: .05 })
  const arrow = new THREE.MeshStandardMaterial({ color: '#6d727c', roughness: .6 })
  for (const k of layout.dpad) {
    const shape = new THREE.Shape(k.outline.map(([x, y]) => new THREE.Vector2((x - k.x) * .88, (y - k.y) * .88)))
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .3, bevelEnabled: true, bevelThickness: .06, bevelSize: .035, bevelSegments: 5 }).translate(0, 0, -.27), padMat)
    const tip = new THREE.Mesh(new THREE.CircleGeometry(.075, 3), arrow)
    tip.rotation.z = Math.atan2(k.dy, k.dx)
    tip.position.set(k.dx * .13, k.dy * .13, .094)
    pressable(k.name, 'buttonsL', .08, body, tip)
  }

  // create / options / mute
  for (const name of ['create', 'options']) {
    const side = name === 'create' ? 'L' : 'R'
    const p = layout[name]
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(p.r - .012, p.half * 2, 8, 20), padMat)
    m.scale.z = .75; m.rotation.z = p.rot
    pressable(name, 'buttons' + side, .05, m)
    const marks = decal(.13, .13, (g) => {
      g.strokeStyle = '#8b909a'; g.lineWidth = 26; g.lineCap = 'round'; g.beginPath()
      if (name === 'options') for (const y of [60, 128, 196]) { g.moveTo(40, y); g.lineTo(216, y) }
      else for (const [a, b] of [[60, 20], [128, 128], [196, 236]]) { g.moveTo(b, a === 128 ? 40 : 70); g.lineTo(a, 200) }
      g.stroke()
    })
    const s = seat(name, 'panel' + side); marks.position.set(0, .3, .012); s.add(marks)
  }
  const mute = new THREE.Mesh(new THREE.CapsuleGeometry(layout.mute.r - .008, layout.mute.half * 2, 6, 16).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a9adb5', roughness: .35, metalness: .4 }))
  mute.position.z = -.06
  pressable('mute', 'core', .04, mute)

  // home mark: own monogram
  const mark = decal(.72, .72, (g) => {
    g.fillStyle = '#c9ccd3'
    drawLetter(g, 'ke', 60, 90, 1.25)
  })
  const home = seat('home', 'core'); mark.position.z = -.04; home.add(mark)

  // speaker grille
  const hole = new THREE.CircleGeometry(.05, 20), dark = new THREE.MeshBasicMaterial({ color: '#000' })
  const grille = seat('home', 'core')
  for (const [x, y] of layout.speaker) { const m = new THREE.Mesh(hole, dark); m.position.set(x, y - layout.home.y, -.042); grille.add(m) }

  // sticks
  const bump = knurl(); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(9, 1)
  const lathe = (pts, m, seg = 64) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg).rotateX(Math.PI / 2), m)
  const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] })
  const ringMat = new THREE.MeshStandardMaterial({ color: '#232428', roughness: .7, bumpMap: bump, bumpScale: 2.2 })
  const sticks = layout.sticks.map((_, i) => {
    const s = seat('stick' + i, 'sticks', .5), pivot = new THREE.Group()
    const under = inside.stickModule(); under.position.z = -.5; hiddenParts.push(under)
    s.add(pivot, under)
    pivot.add(
      lathe(arc(0, -.28, .68, 0, Math.PI / 2, 20), mat.gloss),
      lathe([[.34, .2], [.29, .5], [.32, .78], [.5, .86]], mat.rubber),
      lathe([...arc(.53, .97, .115, -Math.PI / 2, Math.PI * .62, 22)], ringMat, 96),
      lathe([[.49, 1.075], [.44, 1.03], [.3, 1.0], [.12, .988], [0, .985]], mat.rubber),
    )
    pivot.children.forEach((m) => (m.material.side = THREE.DoubleSide))
    return pivot
  })
  // floor of the wells
  const wells = []
  for (let i = 0; i < 2; i++) { const s = seat('stick' + i, 'sticks', .72); wells.push(s); s.add(new THREE.Mesh(new THREE.CircleGeometry(.72, 40), new THREE.MeshBasicMaterial({ color: '#050506' }))) }

  root.traverse((o) => {
    if (o.isMesh && !o.material.isMeshBasicMaterial && !o.material.transparent && o !== lining) o.castShadow = o.receiveShadow = true
  })

  const lightColor = mat.light.emissive
  return {
    root, pressables, pieces, callouts: CALLOUTS,
    // 0 = closed, 1 = fully apart
    explode(e) {
      const open = e > .002
      aoAmount.value = 1 - .75 * smooth(e * 1.4)
      lining.visible = !open
      wells.forEach((w) => (w.visible = !open))
      hiddenParts.forEach((h) => (h.visible = open))
      for (const k in PIECES) {
        const { to, at } = PIECES[k]
        pieces[k].position.fromArray(to).multiplyScalar(smooth((e - at) / .6))
      }
    },
    update(dt, t, look) {
      for (const p of pressables) {
        p.v += ((p.held ? 1 : 0) - p.down) * 900 * dt - p.v * 38 * dt
        p.down += p.v * dt
        p.cap.position.z = -.03 - p.down * p.depth
      }
      for (const s of sticks) {
        s.rotation.x += (-look.y * .34 - s.rotation.x) * Math.min(1, dt * 9)
        s.rotation.y += (look.x * .34 - s.rotation.y) * Math.min(1, dt * 9)
      }
      lightColor.setHSL((t * .06) % 1, 1, .5)
    },
  }
}

// Studio: big soft boxes in a room tinted by the navy wall.
export function buildEnvironment(renderer) {
  const s = new THREE.Scene()
  const add = (geo, color, k, pos) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m) }
  add(new THREE.SphereGeometry(30, 24, 16), '#7f7f92', .3, [0, 0, .01])
  add(new THREE.PlaneGeometry(16, 7), '#ffffff', 5.5, [-3, 12, 9])
  add(new THREE.PlaneGeometry(3, 16), '#ffffff', 5, [-15, 2, 5])
  add(new THREE.PlaneGeometry(4, 14), '#dcdcff', 4, [15, 1, 3])
  add(new THREE.PlaneGeometry(26, 14), '#7a72ff', .5, [0, -13, 2])
  add(new THREE.PlaneGeometry(26, 20), '#4038e0', 1.2, [0, 0, -16])
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, .02)
  p.dispose()
  return rt.texture
}
