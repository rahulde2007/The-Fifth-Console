// What goes inside the PS5 while it is being built. Everything is drawn facing +z
// and then turned so that it faces the left side plate (-x), like the real stack.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const FONT = '"Host Grotesk", "Helvetica Neue", Arial, sans-serif'
const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
function paint(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const W = 4.3, H = 7.8 // motherboard
const chips = [[0, .5, 2.1, 2.1], [-1.55, .5, .55, .9], [1.55, .5, .55, .9], [-1.55, 1.65, .55, .9], [1.55, 1.65, .55, .9], [-1.55, -.65, .55, .9], [1.55, -.65, .55, .9], [-.9, 2.9, .9, .7], [1, -2.6, .8, .8], [-1.1, -3, .6, .5]]

function boardMap() {
  const r = random(41), S = 220
  return paint(Math.round(W * S), Math.round(H * S), (g, w, h) => {
    const X = (x) => (x + W / 2) * S, Y = (y) => (H / 2 - y) * S
    g.fillStyle = '#0a3a2b'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(32,110,80,.25)'; g.fillRect(r() * w, r() * h, 60 + r() * 220, 40 + r() * 160) }
    // bundles of traces that leave each chip and turn at 45 degrees
    g.lineCap = g.lineJoin = 'round'; g.lineWidth = 3.2; g.strokeStyle = '#2a8c67'
    for (const [x, y, cw, ch] of chips) for (const s of [-1, 1]) for (let k = 0; k < 11; k++) {
      const a = X(x + s * cw / 2), b = Y(y - ch / 2) - k / 11 * ch * S, l = 30 + r() * 25, d = (r() > .5 ? 1 : -1) * (30 + (k % 6) * 9)
      g.beginPath(); g.moveTo(a, b); g.lineTo(a + s * l, b); g.lineTo(a + s * (l + Math.abs(d)), b + d); g.lineTo(a + s * (l + Math.abs(d) + 40 + r() * 120), b + d); g.stroke()
    }
    for (let i = 0; i < 520; i++) { const a = r() * w, b = r() * h; g.fillStyle = '#d0a040'; g.beginPath(); g.arc(a, b, 4.4, 0, 7); g.fill(); g.fillStyle = '#04120d'; g.beginPath(); g.arc(a, b, 1.9, 0, 7); g.fill() }
    g.strokeStyle = '#dfe8e0'; g.lineWidth = 3
    for (const [x, y, cw, ch] of chips) g.strokeRect(X(x - cw / 2) - 12, Y(y + ch / 2) - 12, cw * S + 24, ch * S + 24)
    g.strokeStyle = '#d0a040'; g.lineWidth = 12; g.strokeRect(14, 14, w - 28, h - 28)
    g.fillStyle = '#eef4ef'; g.font = `800 46px ${FONT}`; g.fillText('K3-EDM 050', X(-1.9), Y(-3.62)); g.font = `600 20px ${FONT}`
    for (let i = 0; i < 80; i++) g.fillText('CRLQ'[i % 4] + (100 + i), r() * w, r() * h)
  })
}
const label = (w, h, back, ink, lines) => paint(w, h, (g) => {
  g.fillStyle = back; g.fillRect(0, 0, w, h); g.fillStyle = ink; g.textAlign = 'center'
  const size = Math.min(w * .16, h / (lines.length + 1) * .75)
  lines.forEach((t, i) => { g.font = `${i ? 600 : 800} ${size * (i ? .62 : 1)}px ${FONT}`; g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.15 + size * .35) })
})

export function buildInternals(core) {
  const all = new THREE.Group()
  const std = (color, roughness, metalness = 0, more) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more })
  const steel = std('#b4b8c0', .32, 1), dark = std('#17181b', .5), copper = std('#d9824a', .26, 1), gold = std('#e0b050', .3, 1), alu = std('#d7dbe2', .4, .9, { side: THREE.DoubleSide }), black = new THREE.MeshPhysicalMaterial({ color: '#0c0d0f', roughness: .3, clearcoat: .6 })
  const box = (w, h, d, mat, x = 0, y = 0, z = 0, r = .04) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat); m.position.set(x, y, z); return m }
  const face = (w, h, map, x, y, z, more) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std('#fff', .45, .1, { map, ...more })); m.position.set(x, y, z); return m }
  const disc = (r, d, mat, z, seg = 64) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, seg).rotateX(Math.PI / 2), mat); m.position.z = z; return m }
  const many = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach(([x, y, z, rz = 0], i) => { o.position.set(x, y, z); o.rotation.z = rz; o.updateMatrix(); m.setMatrixAt(i, o.matrix) }); return m }
  const part = (name, x, y, z, ...meshes) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); g.rotation.y = -Math.PI / 2; g.add(...meshes); all.add(g) }
  const r = random(7)

  // motherboard
  part('board', .12, -.1, -.1,
    box(W, H, .1, std('#0a3a2b', .5)), face(W - .02, H - .02, boardMap(), 0, 0, .052, { roughness: .4, metalness: .25 }),
    ...chips.slice(1).map(([x, y, w, h]) => box(w, h, .12, dark, x, y, .1, .02)),
    box(2.1, 2.1, .06, gold, 0, .5, .07),
    many(new THREE.BoxGeometry(.13, .08, .08), std('#c9a071', .5), Array.from({ length: 150 }, () => [(r() - .5) * 3.9, (r() - .5) * 7.3, .09, r() > .5 ? Math.PI / 2 : 0])),
    many(new THREE.CylinderGeometry(.11, .11, .24, 20).rotateX(Math.PI / 2), steel, Array.from({ length: 9 }, (_, i) => [-1.7 + i * .42, 3.45, .16])),
    box(1.1, .26, .2, std('#e8e8e4', .6), .9, -3.5, .13), box(.3, 1.2, .2, std('#e8e8e4', .6), 1.85, -2.4, .13))
  // processor
  part('apu', -.02, .4, -.1, box(1.9, 1.9, .06, std('#123b2d', .5)), box(1.55, 1.55, .09, steel, 0, 0, .06, .03),
    face(1.4, 1.4, label(512, 512, '#aab0ba', '#23262c', ['K3', 'CUSTOM SOC', '8 CORES']), 0, 0, .107, { metalness: .85, roughness: .3 }))
  // heatsink with copper pipes
  part('heatsink', -.45, -.5, -.1, box(3.7, 2.9, .1, copper, 0, 0, -.28),
    many(new THREE.BoxGeometry(.035, 2.8, .5), alu, Array.from({ length: 34 }, (_, i) => [-1.75 + i * .106, 0, .02])),
    ...[-.95, -.32, .32, .95].map((y) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(.1, 3.75, 8, 20).rotateZ(Math.PI / 2), copper); m.position.set(0, y, .25); return m }))
  // blower fan
  const blade = new THREE.CylinderGeometry(1.32, 1.32, .5, 8, 1, true, 0, .42).rotateX(Math.PI / 2).translate(-.55, 0, 0)
  part('fan', -.45, 2.65, -.1,
    new THREE.Mesh(new THREE.TorusGeometry(1.52, .1, 16, 80), dark), new THREE.Mesh(new THREE.CylinderGeometry(1.56, 1.56, .56, 80, 1, true).rotateX(Math.PI / 2), std('#222328', .5, 0, { side: THREE.DoubleSide })), disc(1.52, .05, dark, -.26),
    many(blade, std('#3a3d45', .4, .1, { side: THREE.DoubleSide }), Array.from({ length: 23 }, (_, i) => [0, 0, 0, i / 23 * Math.PI * 2])),
    disc(.55, .56, black, 0), face(.8, .8, label(256, 256, '#0c0d0f', '#e8eaee', ['K3', '12V']), 0, 0, .285))
  // power supply
  part('psu', -.4, -3.2, -.1, box(3.9, 2.0, .62, dark, 0, 0, 0, .06), face(2.1, 1.3, label(640, 400, '#e9eaec', '#17181b', ['350W', 'POWER SUPPLY', '100-240V']), -.7, 0, .315),
    many(new THREE.BoxGeometry(.07, 1.3, .03), std('#050506', .8), Array.from({ length: 9 }, (_, i) => [.72 + i * .13, 0, .31])))
  // solid state drive
  part('ssd', -.04, -2.3, 1.2, box(1.05, 2.9, .06, std('#10203c', .5)), box(.9, .8, .08, dark, 0, .85, .06, .02), box(.9, .8, .08, dark, 0, -.05, .06, .02), box(.6, .55, .08, steel, 0, -.85, .06, .02), box(.95, .16, .065, gold, 0, -1.4, 0, .01),
    face(.86, 1.5, label(330, 576, '#e9eaec', '#0657da', ['825', 'GB', 'SSD']), 0, .4, .103))
  // disc drive, with a disc in it
  const shine = new THREE.MeshPhysicalMaterial({ color: '#d5dbe8', metalness: 1, roughness: .14, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [180, 520] })
  part('drive', .5, -2.2, 0, box(4.2, 3.7, .44, std('#3b3e46', .42, .8), 0, 0, 0, .06), disc(1.62, .05, shine, .24, 96), disc(.5, .07, dark, .245), disc(.2, .1, steel, .26, 32),
    ...[[-1.9, 1.65], [1.9, 1.65], [-1.9, -1.65], [1.9, -1.65]].map(([x, y]) => { const m = disc(.09, .06, steel, .23, 20); m.position.x = x; m.position.y = y; return m }))

  // the black body comes in two halves that close around it all
  const half = (side) => { const g = new THREE.Group(), m = new THREE.Mesh(core.geometry, core.material); g.name = 'half' + side; m.applyMatrix4(core.matrix); m.scale.x *= .5; m.position.x = side * .465; g.add(m); all.add(g); return g }
  half(-1); half(1)
  return all
}
