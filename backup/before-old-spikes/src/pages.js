// Sets the paragraph and paints the product grid as screen-sized textures, so the
// liquid can bend and colour them like the hero lettering. The words themselves
// live in index.html.
import * as THREE from 'three'
import { PS } from './branding.js'
import '@fontsource/host-grotesk/600.css'
import '@fontsource/host-grotesk/800.css'

const FONT = '"Host Grotesk", "Helvetica Neue", Arial, sans-serif'
export const loadFonts = () => Promise.all([600, 800].map((w) => document.fonts.load(`${w} 40px "Host Grotesk"`))).catch(() => {})
const words = (el, sel) => el.querySelector(sel).textContent.trim().replace(/\s+/g, ' ')

function sheet(w, h, ratio) {
  const c = document.createElement('canvas'), g = c.getContext('2d')
  c.width = Math.round(w * ratio); c.height = Math.round(h * ratio)
  g.scale(ratio, ratio); g.fillStyle = g.strokeStyle = '#fff'; g.textBaseline = 'alphabetic'
  return { g, done: () => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t } }
}
const font = (g, weight, size, spacing = 0) => { g.font = `${weight} ${size}px ${FONT}`; g.letterSpacing = `${spacing * size}px` }
function wrap(g, text, width, indent = 0) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const next = lines.at(-1) ? lines.at(-1) + ' ' + word : word
    if (lines.at(-1) && g.measureText(next).width > width - (lines.length === 1 ? indent : 0)) lines.push(word)
    else lines[lines.length - 1] = next
  }
  return lines
}

// Half-height section: small label, then the largest type that fits. Every line
// gets its own strip, so a solid block can cover it and slide away on scroll.
// Returns the painted text and a geometry of strips in a 1 x 1 plane.
export function buildAbout(w, h, ratio, stacked) {
  const el = document.querySelector('#about'), { g, done } = sheet(w, h, ratio)
  const m = stacked ? 22 : w * .06, width = stacked ? w - m * 2 : w * .6, label = stacked ? 13 : 16
  const text = words(el, 'p').toUpperCase(), top = h * .13, room = h * .76 - (stacked ? label * 2.4 : 0), LEAD = 1.04
  let size = stacked ? 60 : 110, lines, indent
  do {
    size -= 1; font(g, 800, size, -.035)
    indent = stacked ? 0 : width * .36
    lines = wrap(g, text, width, indent)
  } while (size > 16 && (lines.length * size * LEAD > room || lines.some((l) => g.measureText(l).width > width)))
  const y0 = top + (stacked ? label * 2.4 : 0) + (room - lines.length * size * LEAD) / 2
  const pos = [], uv = [], along = [], line = [], idx = []
  const strip = (x, y, wide, px) => { // from just above the capitals to just below the comma
    const l = x - px * .08, r = x + wide + px * .08, t = y - px * .83, b = y + px * .16, n = line.length
    for (const [px2, py, k] of [[l, t, 0], [r, t, 1], [l, b, 0], [r, b, 1]]) { pos.push(px2 / w - .5, .5 - py / h, 0); uv.push(px2 / w, 1 - py / h); along.push(k, (r - l) / w); line.push((y - px * .4) / h) }
    idx.push(n, n + 2, n + 1, n + 2, n + 3, n + 1)
  }
  const ly = stacked ? top + label * .6 : y0 + size * .1 + label * .8
  font(g, 600, label); g.fillText(words(el, 'h2'), m, ly); strip(m, ly, g.measureText(words(el, 'h2')).width, label)
  font(g, 800, size, -.035)
  lines.forEach((l, i) => { const x = m + (i ? 0 : indent), y = y0 + size * .8 + i * size * LEAD; g.fillText(l, x, y); strip(x, y, g.measureText(l).width - size * .035, size) })
  const geo = new THREE.BufferGeometry(), set = (name, d, n) => geo.setAttribute(name, new THREE.Float32BufferAttribute(d, n))
  set('position', pos, 3); set('uv', uv, 2); set('aAlong', along, 2); set('aLine', line, 1); geo.setIndex(idx)
  return { map: done(), geo }
}

// Where each product sits, in CSS pixels from the top left of the section.
export function productSlots(w, h, stacked) {
  if (stacked) return [0, 1, 2].map((i) => ({ x: w * .3, y: h * (.2 + i * .3), w: w * .5, h: h * .23 }))
  const m = w * .06, cw = (w - m * 2) / 3
  return [0, 1, 2].map((i) => ({ x: m + cw * (i + .5), y: h * .43, w: cw * .78, h: h * .54, left: m + cw * i, cw }))
}

export function paintProducts(w, h, ratio, stacked) {
  const { g, done } = sheet(w, h, ratio), slots = productSlots(w, h, stacked)
  const items = [...document.querySelectorAll('#products article')]
  g.lineWidth = 1
  slots.forEach((s, i) => {
    const name = words(items[i], 'h3'), note = words(items[i], 'p')
    if (stacked) {
      const x = w * .57, width = w - x - 18
      font(g, 800, 23, -.03); const a = wrap(g, name, width)
      font(g, 600, 14); const b = wrap(g, note, width)
      let y = s.y - (a.length * 25 + b.length * 19) / 2 + 18
      font(g, 800, 23, -.03); for (const l of a) { g.fillText(l, x, y); y += 25 }
      font(g, 600, 14); for (const l of b) { g.fillText(l, x, y); y += 19 }
      if (i) { g.globalAlpha = .45; g.beginPath(); g.moveTo(18, s.y - h * .15); g.lineTo(w - 18, s.y - h * .15); g.stroke(); g.globalAlpha = 1 }
      return
    }
    const top = h * .09, bottom = h * .93, pad = Math.max(20, s.cw * .07), size = Math.min(44, s.cw * .1)
    g.globalAlpha = .45; g.strokeRect(s.left, top, s.cw, bottom - top); g.globalAlpha = 1
    font(g, 600, 17); const lines = wrap(g, note, s.cw - pad * 2)
    const y = bottom - pad - (2 - 1) * 24
    lines.forEach((l, k) => g.fillText(l, s.left + pad, y + k * 24))
    font(g, 800, size, -.035); g.fillText(name, s.left + pad, y - 34)
  })
  return done()
}

// Words over the living room: bottom left on wide screens, on the ceiling on tall ones.
export function paintRoom(w, h, ratio, stacked, from = '#room') {
  const el = document.querySelector(from + ' .words'), { g, done } = sheet(w, h, ratio)
  const m = stacked ? 22 : w * .06, size = stacked ? 46 : Math.min(92, w * .062), width = stacked ? w - m * 2 : w * .22, note = stacked ? 16 : 19
  font(g, 600, note); const lines = wrap(g, words(el, 'p'), width)
  let y = stacked ? h * .13 : h * .93 - lines.length * note * 1.35
  font(g, 800, size, -.04)
  const head = stacked ? [words(el, 'h2').toUpperCase()] : words(el, 'h2').toUpperCase().split(' ')
  head.forEach((l, i) => g.fillText(l, m, y - (head.length - 1 - i) * size * .92))
  font(g, 600, note); lines.forEach((l, i) => g.fillText(l, m, y + note * 1.9 + i * note * 1.35))
  return done()
}

// The last page: six boxes with a name, a date and a mark each.
export function shelfSlots(w, h, stacked) {
  const cols = stacked ? 2 : 3, rows = 6 / cols, m = stacked ? 0 : w * .1067, top = h * (stacked ? .085 : .075), cw = (w - m * 2) / cols, ch = (h - top - (stacked ? 20 : 0)) / rows, foot = stacked ? 40 : 62
  return Array.from({ length: 6 }, (_, i) => {
    const left = m + (i % cols) * cw, y = top + Math.floor(i / cols) * ch
    return { left, top: y, cw, ch, x: left + cw / 2, y: y + (ch - foot) / 2 + (stacked ? 6 : 10), w: cw * .74, h: (ch - foot) * .84 }
  })
}
const MARKS = [
  (g, s) => { g.scale(s / 24, s / 24); g.fill(PS) },
  (g, s) => { g.moveTo(s / 2, s * .1); g.lineTo(s * .95, s * .88); g.lineTo(s * .05, s * .88); g.closePath(); g.stroke() },
  (g, s) => { g.arc(s / 2, s / 2, s * .42, 0, 7); g.stroke() },
  (g, s) => { g.moveTo(s * .12, s * .12); g.lineTo(s * .88, s * .88); g.moveTo(s * .88, s * .12); g.lineTo(s * .12, s * .88); g.stroke() },
  (g, s) => { g.rect(s * .1, s * .1, s * .8, s * .8); g.stroke() },
  (g, s) => { const a = s * .34, b = s * .66; [[a, 0], [b, 0], [b, a], [s, a], [s, b], [b, b], [b, s], [a, s], [a, b], [0, b], [0, a], [a, a]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill() },
]
export function paintShelf(w, h, ratio, stacked) {
  const { g, done } = sheet(w, h, ratio), slots = shelfSlots(w, h, stacked), items = [...document.querySelectorAll('#shelf article')], cols = stacked ? 2 : 3
  g.lineWidth = 1; g.globalAlpha = .4; g.beginPath()
  for (let i = stacked ? 1 : 0; i <= (stacked ? 1 : cols); i++) { const x = slots[0].left + i * slots[0].cw; g.moveTo(x, 0); g.lineTo(x, h) }
  for (let i = cols; i < 6; i += cols) { g.moveTo(slots[0].left, slots[i].top); g.lineTo(slots[0].left + slots[0].cw * cols, slots[i].top) }
  g.stroke(); g.globalAlpha = 1
  slots.forEach((s, i) => {
    const pad = stacked ? 14 : s.cw * .07, size = stacked ? 14 : 19, icon = stacked ? 16 : 25, y = s.top + s.ch - (stacked ? 16 : 32), name = words(items[i], 'h3')
    font(g, 800, size, -.02); g.fillText(name, s.left + pad, y); const x = s.left + pad + g.measureText(name).width + 4
    font(g, 600, size * .55); g.fillText(`(${words(items[i], 'span')})`, x, y - size * .42)
    g.save(); g.translate(s.left + s.cw - pad - icon, y - icon * .78); g.lineWidth = icon * .13; g.lineJoin = 'miter'; g.beginPath(); MARKS[i](g, icon); g.restore()
  })
  return done()
}

// A product's own page: date, name, a sentence and its numbers. Every line is a
// strip with a block over it, like the paragraph near the top of the site.
export function buildDetail(el, w, h, ratio, stacked, area) {
  const { g, done } = sheet(w, h, ratio)
  const { x, width, top, room, big } = area ?? (stacked ? { x: 22, width: w - 44, top: h * .47, room: h * .49 } : { x: w * .55, width: w * .38, top: h * .14, room: h * .76 })
  const rows = [...el.querySelectorAll('dl div')].map((d) => [words(d, 'dt'), words(d, 'dd')])
  let k = 1, set
  do { // everything shrinks together until it fits
    const label = (stacked ? 13 : 17) * k, body = (stacked ? 19 : Math.min(34, w * .021)) * k, fact = (stacked ? 14 : 18) * k
    let name = (big ?? (stacked ? 54 : Math.min(120, w * .08))) * k
    font(g, 800, name, -.045); name *= Math.min(1, width / g.measureText(words(el, 'h2, h3')).width)
    font(g, 800, body, -.03); const lines = wrap(g, words(el, 'p').toUpperCase(), width)
    set = { label, body, fact, name, lines, tall: label * 1.3 + name * 1.12 + lines.length * body * 1.08 + body * .9 + rows.length * fact * 1.6 }
    k -= .03
  } while (set.tall > room && k > .4)
  const pos = [], uv = [], along = [], line = [], idx = []
  let y = top + (room - set.tall) / 2, n = 0
  const put = (text, size, weight, spacing, value) => {
    font(g, weight, size, spacing); g.fillText(text, x, y)
    let wide = g.measureText(text).width - Math.max(0, spacing * size)
    if (value) { const at = width * .34; g.fillText(value, x + at, y); wide = at + g.measureText(value).width }
    const l = x - size * .1, r = x + wide + size * .1, t = y - size * .85, b = y + size * .25, v = line.length
    for (const [px, py, a] of [[l, t, 0], [r, t, 1], [l, b, 0], [r, b, 1]]) { pos.push(px / w - .5, .5 - py / h, 0); uv.push(px / w, 1 - py / h); along.push(a, (r - l) / w); line.push(n * .05) }
    idx.push(v, v + 2, v + 1, v + 2, v + 3, v + 1); n++
  }
  y += set.label; put(words(el, 'span'), set.label, 600, 0)
  y += set.label * .3 + set.name * .86; put(words(el, 'h2, h3'), set.name, 800, -.045)
  y += set.name * .26
  for (const l of set.lines) { y += set.body * 1.12; put(l, set.body, 800, -.03) }
  y += set.body * .9
  for (const [a, b] of rows) { y += set.fact * 1.6; put(a, set.fact, 600, 0, b) }
  const geo = new THREE.BufferGeometry(), attr = (name, d, k) => geo.setAttribute(name, new THREE.Float32BufferAttribute(d, k))
  attr('position', pos, 3); attr('uv', uv, 2); attr('aAlong', along, 2); attr('aLine', line, 1); geo.setIndex(idx)
  return { map: done(), geo }
}
