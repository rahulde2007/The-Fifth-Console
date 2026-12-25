// Hand-cut Hindi + English lettering: "राहुल DE" (Rahul De).
// Every letter is a set of straight-edged shapes on a grid where y = 0 is the
// top of the letters, y = 100 the baseline, and vowel signs rise above 0.
// A shape is [outline, ...holes]; `w` is how far the next letter moves along.
import * as THREE from 'three'

const G = {
  ke: { w: 111, shapes: [
    [[[-4, 3], [109, -4], [106, 14], [-1, 19]]],
    [[[43, 10], [64, 8], [60, 107], [47, 98]]],
    [[[50, 32], [15, 37], [0, 59], [15, 86], [50, 74]], [[46, 47], [24, 50], [15, 61], [25, 72], [46, 63]]],
    [[[58, 33], [94, 35], [104, 62], [87, 97], [70, 82], [83, 64], [77, 52], [58, 55]]],
    [[[17, -40], [36, -52], [66, 6], [46, 8]]],
  ] },
  V: { w: 79, shapes: [[[[0, 2], [27, -4], [41, 57], [53, 1], [81, -6], [52, 105], [29, 98]]]] },
  I: { w: 33, shapes: [[[[3, 1], [31, -4], [28, 103], [0, 98]]]] },
  N: { w: 88, shapes: [[[[1, -2], [29, 1], [57, 53], [55, 3], [84, -6], [81, 106], [59, 98], [28, 45], [30, 99], [0, 105]]]] },
  C: { w: 76, shapes: [[[[74, -4], [71, 25], [32, 29], [29, 72], [73, 68], [76, 97], [20, 105], [0, 86], [4, 17], [23, 1]]]] },
  da: { w: 94, shapes: [
    [[[-4, 4], [95, -4], [92, 14], [-1, 19]]],
    [[[43, 10], [64, 8], [61, 46], [30, 50], [23, 61], [31, 73], [42, 60], [64, 58], [92, 99], [73, 110], [54, 83], [33, 95], [3, 72], [8, 39], [44, 31]]],
  ] },
  vi: { w: 121, shapes: [
    [[[-5, 3], [119, -4], [116, 14], [-2, 19]]],
    [[[2, 8], [23, 8], [20, 99], [5, 106]]],
    [[[2, 6], [4, -26], [33, -50], [86, -44], [115, 6], [93, 8], [74, -25], [39, -30], [23, -15], [23, 6]]],
    [[[92, 32], [48, 35], [30, 58], [45, 88], [92, 73]], [[90, 47], [57, 49], [46, 60], [55, 73], [90, 62]]],
    [[[88, 10], [110, 8], [106, 107], [91, 98]]],
  ] },
  ra: { w: 108, shapes: [
    [[[-4, 3], [106, -4], [103, 14], [-1, 19]]],
    [[[17, 18], [37, 15], [57, 29], [58, 46], [46, 60], [35, 54], [43, 44], [41, 33], [31, 29], [27, 47], [44, 60], [66, 75], [64, 101], [45, 105], [45, 84], [24, 68], [14, 53], [22, 43], [37, 53], [42, 39], [34, 30], [17, 34]]],
    [[[76, 11], [96, 8], [93, 103], [76, 98]]],
  ] },
  hu: { w: 105, shapes: [
    [[[-4, 3], [103, -4], [100, 14], [-1, 19]]],
    [[[14, 18], [33, 16], [35, 47], [48, 31], [68, 31], [83, 44], [82, 67], [68, 80], [44, 78], [35, 94], [17, 92], [17, 60], [43, 57], [60, 64], [64, 50], [55, 44], [35, 60], [15, 60]]],
    [[[72, 63], [91, 59], [90, 91], [79, 106], [61, 108], [50, 98], [65, 96], [74, 86]]],
  ] },
  la: { w: 77, shapes: [
    [[[-4, 3], [75, -4], [72, 14], [-1, 19]]],
    [[[14, 18], [35, 15], [36, 34], [53, 32], [69, 43], [68, 63], [55, 75], [39, 72], [36, 99], [17, 103], [16, 55], [46, 55], [52, 50], [45, 46], [16, 50]]],
  ] },
  D: { w: 88, shapes: [[[[2, 1], [51, -4], [81, 13], [87, 47], [79, 84], [51, 102], [1, 98]], [[25, 20], [48, 18], [65, 29], [68, 49], [63, 72], [48, 82], [25, 80]]]] },
  E: { w: 78, shapes: [[[[2, 1], [75, -4], [72, 20], [25, 23], [25, 39], [66, 36], [64, 60], [25, 62], [25, 80], [77, 77], [75, 101], [1, 98]]]] },
}

const LINE = [['ra', 'hu', 'la'], ['D', 'E']]
const GAP = 6, SPACE = 26
const DEPTH = [7, 8] // how far the cut-out block shadow falls

// Lays words out from x, returning letters with positions and the end x.
function set(words, x, y, k = 1) {
  const out = []
  words.forEach((word, i) => {
    if (i) x += SPACE * k
    for (const name of word) { out.push({ name, x, y, k }); x += (G[name].w + GAP) * k }
  })
  return { out, end: x - GAP * k }
}

// Devanagari has more strokes per letter, so it is drawn finer and then
// fattened here until it matches the weight of the Latin capitals.
const HINDI = new Set(['ke', 'da', 'vi', 'ra', 'hu', 'la'])

function trace(g, name) {
  g.lineWidth = 5; g.lineJoin = 'miter'; g.miterLimit = 3; g.strokeStyle = g.fillStyle
  for (const shape of G[name].shapes) {
    g.beginPath()
    for (const ring of shape) { ring.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath() }
    g.fill('evenodd')
    if (HINDI.has(name)) g.stroke()
  }
}

export function drawLetter(g, name, x, y, k) {
  g.save(); g.translate(x, y); g.scale(k, k); trace(g, name); g.restore()
}

export function paintTitle(stacked, maxSize) {
  let letters, W, H
  const padX = 12, top = 58
  if (stacked) {
    const b = set(LINE.slice(1), padX, 0), room = b.end - padX
    const k = room / (set(LINE.slice(0, 1), 0, 0).end)
    const a = set(LINE.slice(0, 1), padX, top * k, k), y = (top + 112) * k + 56
    b.out.forEach((l) => (l.y = y))
    letters = [...a.out, ...b.out]; W = b.end + padX + DEPTH[0]; H = y + 125
  } else {
    const a = set(LINE, padX, top)
    letters = a.out; W = a.end + padX + DEPTH[0]; H = top + 125
  }

  const s = Math.min(5, maxSize / W)
  const c = document.createElement('canvas'), g = c.getContext('2d')
  c.width = Math.round(W * s); c.height = Math.round(H * s)
  g.scale(s, s)
  // black = block shadow, white = letter face; the shader colours each
  g.fillStyle = '#000'
  for (let i = 40; i > 0; i--) for (const l of letters) drawLetter(g, l.name, l.x + DEPTH[0] * i / 40, l.y + DEPTH[1] * i / 40, l.k)
  g.fillStyle = '#fff'
  for (const l of letters) drawLetter(g, l.name, l.x, l.y, l.k)

  const map = new THREE.CanvasTexture(c)
  map.anisotropy = 8
  return { map, aspect: W / H }
}
