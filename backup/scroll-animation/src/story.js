// Scroll timeline: closed -> opens piece by piece -> labelled -> closes again.
import * as THREE from 'three'

const step = THREE.MathUtils.smoothstep
const OPEN = [.05, .5], CLOSE = [.74, .97] // fractions of the page

export function createStory(controller) {
  const hint = document.querySelector('#hint'), layer = document.querySelector('#callouts')
  const NS = 'http://www.w3.org/2000/svg', svg = layer.appendChild(document.createElementNS(NS, 'svg'))
  const items = controller.callouts.map((c) => {
    const line = svg.appendChild(document.createElementNS(NS, 'polyline')), dot = svg.appendChild(document.createElementNS(NS, 'circle'))
    dot.setAttribute('r', 3.5)
    const el = layer.appendChild(document.createElement('span'))
    el.textContent = c.text
    return { ...c, line, dot, el, at: new THREE.Vector3(), w: 0 }
  })
  const target = () => { const max = document.documentElement.scrollHeight - innerHeight; return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0 }
  let p = target(), alpha = 0

  // Push neighbours apart until every label has room, then keep the row on screen.
  function spread(row, pos, size, gap, lo, hi) {
    row.sort((a, b) => a[pos] - b[pos])
    let edge = lo
    for (const i of row) { i.l = Math.max(edge, i[pos] - i[size] / 2); edge = i.l + i[size] + gap }
    edge = hi
    for (const i of [...row].reverse()) { i.l = Math.min(i.l, edge - i[size]); edge = i.l - gap }
  }

  return {
    get progress() { return p },
    jump(x) { p = x },
    update(dt, to = target()) {
      p += (to - p) * (1 - Math.exp(-dt * 7))
      const a = Math.min(1, Math.max(0, (p - OPEN[0]) / (OPEN[1] - OPEN[0]))), b = Math.min(1, Math.max(0, (p - CLOSE[0]) / (CLOSE[1] - CLOSE[0])))
      alpha = step(a, .86, 1) * (1 - step(b, 0, .12))
      hint.style.opacity = 1 - step(p, .005, .035)
      return {
        open: b > 0 ? 1 - b : a,
        pose: step(a, 0, .55) * (1 - step(b, .4, 1)),
        // slow drift while open, one full turn while closing
        turn: (step(p, OPEN[1] - .1, CLOSE[0]) - .5 * step(p, OPEN[0], OPEN[1])) * .3 * (1 - step(b, .4, 1)) + step(b, .3, 1) * Math.PI * 2,
      }
    },
    label(camera, view, stacked) {
      layer.style.visibility = alpha > .01 ? 'visible' : 'hidden'
      if (alpha <= .01) return
      layer.style.opacity = alpha
      for (const i of items) {
        controller.pieces[i.piece].localToWorld(i.at.fromArray(stacked && i.tall || i.p)).project(camera)
        i.x = (i.at.x + 1) / 2 * view.w; i.y = (1 - i.at.y) / 2 * view.h
        i.w ||= i.el.offsetWidth; i.h = 20
      }
      if (stacked) {
        // tall screens: names down both edges
        const sides = [[], []]
        ;[...items].sort((a, b) => a.y - b.y).forEach((i) => sides[i.x > view.w / 2 ? 1 : 0].push(i))
        sides.forEach((row, side) => {
          spread(row, 'y', 'h', 16, 60, view.h - 60)
          for (const i of row) {
            const x = side ? view.w - 14 - i.w : 14, inner = side ? x - 6 : x + i.w + 6
            place(i, x, i.l, [[inner, i.l + 9], [i.x, i.y]])
          }
        })
      } else {
        for (const n of [0, 1]) {
          const row = items.filter((i) => i.row === n)
          spread(row, 'x', 'w', 34, 40, view.w - 40)
          const y = n ? view.h * .9 : view.h * .085
          for (const i of row) {
            const x = i.l + i.w / 2, ly = n ? y - 8 : y + 28, bend = n ? ly - 34 : ly + 34
            place(i, i.l, y, [[x, ly], [x, bend], [i.x, i.y]])
          }
        }
      }
    },
  }

  function place(i, x, y, pts) {
    i.el.style.transform = `translate(${x}px, ${y}px)`
    i.line.setAttribute('points', pts.map((q) => q.join()).join(' '))
    i.dot.setAttribute('cx', i.x); i.dot.setAttribute('cy', i.y)
  }
}
