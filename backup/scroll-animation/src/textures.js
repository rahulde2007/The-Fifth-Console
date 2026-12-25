// Every surface texture is painted here at load, so there are no image files.
import * as THREE from 'three'

// small deterministic random, so textures look the same on every load
export const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
export const FONT = '"Helvetica Neue", Arial, sans-serif'

export function paint(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d', { willReadFrequently: false }), w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat) }
  t.anisotropy = 8
  return t
}

// Moulded-plastic grain: tiling height noise.
export const grain = (repeat, seed = 3, size = 256) => paint(size, size, (g) => {
  const img = g.createImageData(size, size), r = random(seed)
  let a = Float32Array.from({ length: size * size }, r)
  for (let pass = 0; pass < 2; pass++) {
    const b = new Float32Array(a.length)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let s = 0
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += a[((y + j + size) % size) * size + (x + i + size) % size]
      b[y * size + x] = s / 9
    }
    a = b
  }
  a.forEach((v, i) => { const q = Math.max(0, Math.min(255, 128 + (v - .5) * 900)); img.data.set([q, q, q, 255], i * 4) })
  g.putImageData(img, 0, 0)
}, { srgb: false, repeat })

// Fine lathe or brush marks. The streaks run along u.
export const brushed = (repeat, seed = 5) => paint(256, 256, (g) => {
  const r = random(seed)
  g.fillStyle = '#909090'; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 700; i++) {
    const v = Math.round(90 + r() * 130)
    g.fillStyle = `rgba(${v},${v},${v},.5)`; g.fillRect(0, r() * 256, 256, .5 + r() * 1.4)
  }
}, { srgb: false, repeat })

export const mesh = (repeat) => paint(64, 64, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#000'
  for (const [x, y] of [[16, 16], [48, 16], [0, 48], [32, 48], [64, 48]]) { g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill() }
}, { srgb: false, repeat })

// Laser-etched chip top.
export const chipTop = (lines, dot = true) => paint(256, 256, (g) => {
  const r = random(11)
  g.fillStyle = '#1d1e21'; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 5000; i++) { const v = 24 + r() * 16; g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(r() * 256, r() * 256, 1.6, 1.6) }
  g.fillStyle = '#8f9299'; g.font = `600 34px ${FONT}`; g.textAlign = 'center'
  lines.forEach((t, i) => g.fillText(t, 128, 128 + (i - (lines.length - 1) / 2) * 44 + 12))
  if (dot) { g.fillStyle = '#0d0e10'; g.beginPath(); g.arc(34, 34, 11, 0, 7); g.fill() }
})

export const batteryLabel = () => paint(1200, 700, (g, w, h) => {
  const r = random(19)
  g.fillStyle = '#d9dadc'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() > .5 ? '255,255,255' : '90,92,98'},.09)`; g.fillRect(r() * w, r() * h, 2 + r() * 5, 1) }
  g.fillStyle = '#191a1d'; g.fillRect(0, 0, w, 150)
  g.fillStyle = '#f2f2f2'; g.font = `700 66px ${FONT}`; g.fillText('RECHARGEABLE BATTERY PACK', 50, 98)
  g.fillStyle = '#191a1d'; g.font = `700 92px ${FONT}`; g.fillText('Li-ion', 50, 268)
  g.font = `500 46px ${FONT}`; g.fillText('3.65 V    1560 mAh    5.7 Wh', 50, 340)
  g.font = `400 27px ${FONT}`
  ;['CAUTION: Risk of fire, explosion or burns. Do not open, crush,', 'short circuit, heat above 60 °C or dispose of in fire.', 'Replace only with the same type. Keep away from children.'].forEach((t, i) => g.fillText(t, 50, 410 + i * 38))
  g.lineWidth = 4; g.strokeStyle = '#191a1d'; g.strokeRect(50, 535, 330, 110)
  g.font = `600 34px ${FONT}`; g.fillText('MODEL  K3-1560', 72, 602)
  let x = 440
  while (x < 800) { const b = 2 + Math.floor(r() * 4) * 2; g.fillRect(x, 540, b, 82); x += b + 3 + Math.floor(r() * 3) * 2 }
  g.font = `400 24px ${FONT}`; g.fillText('SN 5023 1140 8876', 470, 648)
  // crossed-out bin
  g.lineWidth = 6; g.beginPath(); g.moveTo(905, 550); g.lineTo(985, 550); g.moveTo(915, 550); g.lineTo(925, 632); g.lineTo(965, 632); g.lineTo(975, 550); g.moveTo(890, 540); g.lineTo(1000, 645); g.moveTo(1000, 540); g.lineTo(890, 645); g.stroke()
  g.fillStyle = '#c62330'; g.font = `700 80px ${FONT}`; g.fillText('+', 1090, 250)
  g.fillStyle = '#191a1d'; g.fillText('−', 1090, 340)
})

// Circuit board. Returns colour plus a packed map: R height, G roughness, B metalness.
export function boardTextures({ W, H, Y0, pads, chips, holes }) {
  const S = 222, w = 2048, h = Math.round(H * S)
  const X = (x) => (x + W / 2) * S, Y = (y) => (H - (y - Y0)) * S
  const color = document.createElement('canvas'), pack = document.createElement('canvas')
  color.width = pack.width = w; color.height = pack.height = h
  const c = color.getContext('2d'), p = pack.getContext('2d'), r = random(77)
  const both = (style, packed, fn) => { c.fillStyle = c.strokeStyle = style; p.fillStyle = p.strokeStyle = packed; for (const g of [c, p]) { g.lineWidth = 1; g.lineJoin = g.lineCap = 'round'; g.beginPath(); fn(g) } }
  const MASK = 'rgb(90,95,20)', COPPER = 'rgb(150,85,30)', GOLD = 'rgb(165,75,245)', SILK = 'rgb(175,165,0)', HOLE = 'rgb(0,200,0)'

  both('#0b3a2c', MASK, (g) => g.fillRect(0, 0, w, h))
  // copper pour showing through the solder mask, with a cross-hatched area
  both('#0f4a37', 'rgb(115,90,25)', (g) => {
    for (let i = 0; i < 46; i++) { const a = r() * w, b = r() * h, s = 60 + r() * 220, t = 40 + r() * 130; g.rect(a, b, s, t) }
    g.fill()
  })
  c.globalAlpha = .5
  both('#14583f', COPPER, (g) => { g.lineWidth = 2; for (let i = -h; i < w; i += 14) { g.moveTo(i, h); g.lineTo(i + h, 0) } })
  c.save(); c.beginPath(); c.rect(X(-2), Y(.3), 4 * S, .9 * S); c.clip(); c.beginPath()
  for (let i = -h; i < w; i += 14) { c.moveTo(i, h); c.lineTo(i + h, 0) } c.stroke(); c.restore(); c.globalAlpha = 1

  // buses: bundles of parallel traces with 45 degree bends
  const bus = (x, y, n, gap, path) => {
    for (let k = 0; k < n; k++) both('#1d7355', COPPER, (g) => {
      const o = (k - (n - 1) / 2) * gap
      let a = X(x), b = Y(y), px = null
      const pts = path.map(([dx, dy]) => [dx * S, -dy * S]), q = [[a, b]]
      for (const [dx, dy] of pts) q.push([a += dx, b += dy])
      // offset the polyline sideways so the bundle stays parallel
      const nrm = (i) => { const d = Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]); return [-(q[i + 1][1] - q[i][1]) / d, (q[i + 1][0] - q[i][0]) / d] }
      q.forEach(([u, v], i) => {
        const n0 = nrm(Math.max(0, i - 1)), n1 = nrm(Math.min(q.length - 2, i)), m = [n0[0] + n1[0], n0[1] + n1[1]], l = (m[0] * m[0] + m[1] * m[1]) / 2 || 1
        g[i ? 'lineTo' : 'moveTo'](u + m[0] / l * o, v + m[1] / l * o)
      })
      g.lineWidth = 3.4; g.stroke()
    })
  }
  for (const s of [-1, 1]) {
    bus(s * .45, 1.75, 9, 9, [[s * .7, 0], [s * .5, .5], [s * 1.1, 0], [s * .35, -.35], [s * 1.2, 0]])
    bus(s * .45, 1.35, 8, 9, [[s * .5, 0], [s * .45, -.45], [s * .9, 0], [s * .3, .3], [s * 1.5, 0]])
    bus(s * .25, 1.05, 6, 9, [[0, -.5], [s * .3, -.3], [s * .8, 0], [s * .3, -.3], [0, -.6]])
    bus(s * .25, 2.05, 5, 9, [[0, .3], [s * .25, .25], [0, .5]])
    bus(s * 4.2, 2.8, 5, 8, [[-s * 1.2, 0], [-s * .3, -.3], [-s * .5, 0]])
    bus(s * 4.3, 1.0, 5, 8, [[-s * .9, 0], [-s * .35, .35], [0, .7]])
  }
  // stray single traces ending in vias
  for (let i = 0; i < 130; i++) {
    let x = Math.round(r() * w / 12) * 12, y = Math.round(r() * h / 12) * 12
    const q = [[x, y]]
    for (let k = 0; k < 3; k++) { const l = (2 + Math.floor(r() * 8)) * 12, a = Math.floor(r() * 8) * Math.PI / 4; q.push([x += Math.cos(a) * l, y += Math.sin(a) * l]) }
    both('#186349', COPPER, (g) => { q.forEach(([a, b], k) => g[k ? 'lineTo' : 'moveTo'](a, b)); g.lineWidth = 3; g.stroke() })
    for (const [a, b] of [q[0], q[3]]) {
      both('#c99a3c', GOLD, (g) => { g.arc(a, b, 5.5, 0, 7); g.fill() })
      both('#04120d', HOLE, (g) => { g.arc(a, b, 2.4, 0, 7); g.fill() })
    }
  }
  // stitched vias
  for (let i = 0; i < 420; i++) both('#1c6048', 'rgb(135,95,60)', (g) => { g.arc(r() * w, r() * h, 2.6, 0, 7); g.fill() })

  // interleaved carbon contacts under the buttons
  for (const b of pads) {
    const x = X(b.x), y = Y(b.y)
    both('#0a2b21', MASK, (g) => { g.arc(x, y, 72, 0, 7); g.fill() })
    both('#d9a744', GOLD, (g) => { g.lineWidth = 7; g.arc(x, y, 63, 0, 7); g.stroke() })
    both('#1a1b1d', 'rgb(160,170,10)', (g) => {
      g.lineWidth = 7
      for (let k = -3; k <= 3; k++) { const l = Math.sqrt(Math.max(0, 50 * 50 - (k * 15) ** 2)); g.moveTo(x - l + (k % 2 ? 9 : 0), y + k * 15); g.lineTo(x + l - (k % 2 ? 0 : 9), y + k * 15) }
      g.stroke()
    })
    for (const s of [-1, 1]) both('#d9a744', GOLD, (g) => { g.rect(x + s * 48 - 4, y - 26, 8, 52); g.fill() })
  }
  for (const [x, y, R] of holes) both('#cfa04a', GOLD, (g) => { g.arc(X(x), Y(y), R * S * 1.9, 0, 7); g.fill() })

  // silkscreen: outlines round the chips, reference numbers, board name
  c.font = p.font = `600 19px ${FONT}`
  chips.forEach(([x, y, cw, ch], i) => {
    both('#d5ddd6', SILK, (g) => { g.lineWidth = 2.5; g.rect(X(x - cw / 2) - 12, Y(y + ch / 2) - 12, cw * S + 24, ch * S + 24); g.stroke() })
    for (const g of [c, p]) g.fillText('U' + (i + 1), X(x - cw / 2) - 10, Y(y + ch / 2) - 18)
  })
  for (let i = 0; i < 95; i++) { const t = 'CRLQD'[i % 5] + (10 + i), x = r() * w, y = r() * h; both('#b9c6bd', SILK, () => {}); c.font = p.font = `500 14px ${FONT}`; c.fillText(t, x, y); p.fillText(t, x, y) }
  both('#e6ece7', SILK, () => {})
  for (const g of [c, p]) { g.font = `700 32px ${FONT}`; g.fillText('K3-BDM-050', X(.95), Y(-.5)); g.font = `500 17px ${FONT}`; g.fillText('94V-0   E214887   REV C', X(-1.9), Y(-.52)) }

  const wrap = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16
    // Extruded shapes use their own x, y as uv
    t.repeat.set(1 / W, 1 / H); t.offset.set(.5, -Y0 / H)
    return t
  }
  return { map: wrap(color, true), pack: wrap(pack, false) }
}
