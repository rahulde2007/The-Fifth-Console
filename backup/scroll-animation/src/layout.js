// Button layout shared by the sculpting script and the runtime.
const PAD = { x: -3.36, y: 1.98 }
const d = 0.5

// Rounded pentagon pointing at the middle of the d-pad.
function key(dx, dy) {
  const pts = [[-0.27, 0.36], [0.27, 0.36], [0.27, -0.1], [0, -0.35], [-0.27, -0.1]]
  let p = pts
  for (let k = 0; k < 3; k++) {
    const o = []
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], t = k === 0 ? 0.14 : 0.25
      o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t])
    })
    p = o
  }
  // rotate local +y onto (dx, dy)
  return p.map(([x, y]) => [x * dy + y * dx + PAD.x + dx * d, -x * dx + y * dy + PAD.y + dy * d])
}

export const layout = {
  faceR: 0.345,
  face: [
    { name: 'triangle', x: 3.36, y: 2.71 },
    { name: 'circle', x: 4.09, y: 1.98 },
    { name: 'square', x: 2.63, y: 1.98 },
    { name: 'cross', x: 3.36, y: 1.25 },
  ],
  dpad: [['up', 0, 1], ['right', 1, 0], ['down', 0, -1], ['left', -1, 0]].map(([name, dx, dy]) => ({
    name, x: PAD.x + dx * d, y: PAD.y + dy * d, dx, dy, outline: key(dx, dy),
  })),
  sticks: [{ x: -1.68, y: 0.72 }, { x: 1.68, y: 0.72 }],
  create: { x: -2.5, y: 3.0, r: 0.115, half: 0.11, rot: 0.1 },
  options: { x: 2.5, y: 3.0, r: 0.115, half: 0.11, rot: -0.1 },
  mute: { x: 0, y: 0.0, r: 0.065, half: 0.19, horizontal: true },
  home: { x: 0, y: 0.62 },
  speaker: [...Array(6)].map((_, i) => [(i - 2.5) * 0.16, 1.32]).concat([...Array(5)].map((_, i) => [(i - 2) * 0.16, 1.18])),
}
