// PlayStation backdrop: PS5 wordmark, PS logo and the four button symbols,
// laid out to fill the whole screen behind the controller.
// Logo outlines come from Simple Icons. The logos are trademarks of
// Sony Interactive Entertainment; this is an unofficial fan piece.
import * as THREE from 'three'

export const PS = new Path2D('M8.984 2.596v17.547l3.915 1.261V6.688c0-.69.304-1.151.794-.991.636.18.76.814.76 1.505v5.875c2.441 1.193 4.362-.002 4.362-3.152 0-3.237-1.126-4.675-4.438-5.827-1.307-.448-3.728-1.186-5.39-1.502zm4.656 16.241l6.296-2.275c.715-.258.826-.625.246-.818-.586-.192-1.637-.139-2.357.123l-4.205 1.5V14.98l.24-.085s1.201-.42 2.913-.615c1.696-.18 3.785.03 5.437.661 1.848.601 2.04 1.472 1.576 2.072-.465.6-1.622 1.036-1.622 1.036l-8.544 3.107V18.86zM1.807 18.6c-1.9-.545-2.214-1.668-1.352-2.32.801-.586 2.16-1.052 2.16-1.052l5.615-2.013v2.313L4.205 17c-.705.271-.825.632-.239.826.586.195 1.637.15 2.343-.12L8.247 17v2.074c-.12.03-.256.044-.39.073-1.939.331-3.996.196-6.038-.479z') // 24 x 24
const PS5 = new Path2D('M10.4499 14.56905a1.38287 1.38287 0 001.38287-1.38287v-2.37841a.83315.83315 0 01.83416-.83315h2.68403a.03732.03732 0 00.03631-.03732V9.4612a.03631.03631 0 00-.0363-.0363H12.1172a1.38287 1.38287 0 00-1.38388 1.38286v2.38043a.83416.83416 0 01-.83315.83415H7.25347a.03631.03631 0 00-.03631.03632v.47608a.03631.03631 0 00.03631.03631zm6.04488-3.21156V9.4612a.03631.03631 0 01.0363-.0363h7.30772a.03732.03732 0 01.03732.0363v.47609a.03833.03833 0 01-.03732.03732h-6.20929a.03631.03631 0 00-.0363.03631v1.2356a.3954.3954 0 00.3964.39741h4.62267a1.46457 1.46457 0 010 2.9251h-6.0812a.03631.03631 0 01-.0363-.0363v-.47407a.03631.03631 0 01.0363-.03632h5.53047a.91586.91586 0 10-.00706-1.8307h-4.72656a.83315.83315 0 01-.83315-.83416m-10.84608.28645a.83466.83466 0 000-1.66932H.03654a.03732.03732 0 01-.03632-.03732V9.4612a.03631.03631 0 01.03632-.0363h6.1528a1.38388 1.38388 0 010 2.76673H1.9328a.83315.83315 0 00-.83315.83416v1.51299a.03631.03631 0 01-.03631.0363H.03654a.03631.03631 0 01-.03632-.04034v-1.51298a1.38287 1.38287 0 011.38388-1.37783Z') // 24 wide, y 9.42 to 14.57
const WORD = { top: 9.42, h: 5.15 }

const symbols = {
  triangle: (g, r) => { g.moveTo(0, -r * 1.05); g.lineTo(r * 1.08, r * .82); g.lineTo(-r * 1.08, r * .82); g.closePath() },
  circle: (g, r) => g.arc(0, 0, r, 0, Math.PI * 2),
  cross: (g, r) => { const q = r * .85; g.moveTo(-q, -q); g.lineTo(q, q); g.moveTo(q, -q); g.lineTo(-q, q) },
  square: (g, r) => { const q = r * .88; g.rect(-q, -q, q * 2, q * 2) },
}

export function paintBranding(aspect, pixelHeight) {
  const H = 1000, W = H * aspect, portrait = aspect < .95, items = []
  const word = (x, y, w) => items.push((g) => {
    const k = w / 24
    g.translate(x, y); g.scale(k, k); g.translate(0, -WORD.top)
    g.fill(PS5); g.lineWidth = .2; g.lineJoin = 'round'; g.stroke(PS5)
  })
  const logo = (x, y, size) => items.push((g) => { g.translate(x, y); g.scale(size / 24, size / 24); g.fill(PS) })
  const symbol = (name, x, y, r) => items.push((g) => {
    g.translate(x, y); g.lineWidth = r * .36; g.lineJoin = 'miter'; g.lineCap = 'butt'
    g.beginPath(); symbols[name](g, r); g.stroke()
  })

  if (portrait) {
    const m = W * .09, w = W - m * 2
    logo(W / 2 - W * .17, 90, W * .34)
    word(m, 120 + W * .34, w)
    ;['triangle', 'circle', 'cross', 'square'].forEach((s, i) => symbol(s, m + w * (i + .5) / 4, 830, W * .065))
  } else {
    const m = 85, w = Math.min(W - m * 2, 1540)
    word((W - w) / 2, 105, w)
    const size = Math.min(230, W * .17)
    logo(m, 945 - size, size)
    const r = size * .145, d = size * .37, cx = W - m - size / 2, cy = 945 - size / 2
    symbol('triangle', cx, cy - d, r); symbol('circle', cx + d, cy, r)
    symbol('cross', cx, cy + d, r); symbol('square', cx - d, cy, r)
  }

  const c = document.createElement('canvas'), g = c.getContext('2d'), s = pixelHeight / H
  c.width = Math.round(W * s); c.height = Math.round(H * s)
  // black = block shadow, white = face; the title shader colours each
  const layer = (color, dx, dy) => {
    g.fillStyle = g.strokeStyle = color
    for (const draw of items) { g.setTransform(s, 0, 0, s, dx * s, dy * s); draw(g) }
  }
  const depth = portrait ? 7 : 12
  for (let i = 24; i > 0; i--) layer('#000', depth * i / 24, depth * i / 24)
  layer('#fff', 0, 0)

  const map = new THREE.CanvasTexture(c)
  map.anisotropy = 8
  return { map, aspect }
}
