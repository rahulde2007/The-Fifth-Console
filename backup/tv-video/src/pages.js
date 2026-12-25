// Paints the paragraph and the product grid as screen-sized textures, so the
// liquid can bend and colour them like the hero lettering. The words themselves
// live in index.html.
import * as THREE from 'three'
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

// Half-height band: small label, then the largest type that fits.
export function paintAbout(w, h, ratio, stacked) {
  const el = document.querySelector('#about'), { g, done } = sheet(w, h, ratio)
  const m = stacked ? 22 : w * .06, width = stacked ? w - m * 2 : w * .6, label = stacked ? 13 : 16
  const text = words(el, 'p').toUpperCase(), top = h * .13, room = h * .76 - (stacked ? label * 2 : 0)
  let size = stacked ? 60 : 110, lines, indent
  do {
    size -= 1; font(g, 800, size, -.035)
    indent = stacked ? 0 : width * .36
    lines = wrap(g, text, width, indent)
  } while (size > 16 && (lines.length * size * .98 > room || lines.some((l) => g.measureText(l).width > width)))
  const y0 = top + (stacked ? label * 2 : 0) + (room - lines.length * size * .98) / 2
  lines.forEach((l, i) => g.fillText(l, m + (i ? 0 : indent), y0 + size * .8 + i * size * .98))
  font(g, 600, label)
  g.fillText(words(el, 'h2'), m, stacked ? top + label * .6 : y0 + size * .1 + label * .8)
  return done()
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
export function paintRoom(w, h, ratio, stacked) {
  const el = document.querySelector('#room'), { g, done } = sheet(w, h, ratio)
  const m = stacked ? 22 : w * .06, size = stacked ? 46 : Math.min(92, w * .062), width = stacked ? w - m * 2 : w * .22, note = stacked ? 16 : 19
  font(g, 600, note); const lines = wrap(g, words(el, 'p'), width)
  let y = stacked ? h * .13 : h * .93 - lines.length * note * 1.35
  font(g, 800, size, -.04)
  const head = stacked ? [words(el, 'h2').toUpperCase()] : words(el, 'h2').toUpperCase().split(' ')
  head.forEach((l, i) => g.fillText(l, m, y - (head.length - 1 - i) * size * .92))
  font(g, 600, note); lines.forEach((l, i) => g.fillText(l, m, y + note * 1.9 + i * note * 1.35))
  return done()
}
