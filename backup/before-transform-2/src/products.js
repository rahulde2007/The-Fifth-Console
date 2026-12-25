// The two products beside the controller: a PS5 console and a Pulse 3D style
// headset. Both are modelled here in code and stand about 10 units tall.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { PS } from './branding.js'

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const lerp = THREE.MathUtils.lerp
const named = (name, m) => { m.name = name; return m } // morph.js finds parts by these names
const place = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); return m }

// Fine moulded-plastic or leather grain, as a tiling height map.
function grain(repeat, blur = 2, size = 256) {
  let a = Float32Array.from({ length: size * size }, Math.random)
  for (let pass = 0; pass < blur; pass++) {
    const b = new Float32Array(a.length)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let s = 0
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += a[((y + j + size) % size) * size + (x + i + size) % size]
      b[y * size + x] = s / 9
    }
    a = b
  }
  const c = document.createElement('canvas'); c.width = c.height = size
  const g = c.getContext('2d'), img = g.createImageData(size, size)
  a.forEach((v, i) => { const q = 128 + (v - .5) * 900; img.data.set([q, q, q, 255], i * 4) })
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8
  return t
}

// Grid of points (rows x cols, columns wrap round) to a smooth closed surface.
function skin(rows, cols, point) {
  const pos = [], uv = [], idx = []
  for (let i = 0; i < rows; i++) for (let j = 0; j <= cols; j++) { pos.push(...point(i, j % cols)); uv.push(j / cols, i / (rows - 1)) }
  const n = cols + 1
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
  g.computeVertexNormals()
  // join the seam where the columns wrap
  const nr = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3()
  for (let i = 0; i < rows; i++) { a.fromBufferAttribute(nr, i * n).add(b.fromBufferAttribute(nr, i * n + cols)).normalize(); nr.setXYZ(i * n, ...a); nr.setXYZ(i * n + cols, ...a) }
  return g
}

const materials = () => ({
  white: new THREE.MeshPhysicalMaterial({ color: '#d6d9df', roughness: .42, clearcoat: .3, clearcoatRoughness: .4, side: THREE.DoubleSide }),
  piano: new THREE.MeshPhysicalMaterial({ color: '#08090b', roughness: .16, clearcoat: 1, clearcoatRoughness: .05 }),
  satin: new THREE.MeshPhysicalMaterial({ color: '#17181b', roughness: .5, side: THREE.DoubleSide }),
  metal: new THREE.MeshStandardMaterial({ color: '#8d919a', roughness: .3, metalness: 1 }),
  hole: new THREE.MeshBasicMaterial({ color: '#020203' }),
})

export function buildConsole() {
  const g = new THREE.Group(), M = materials(), T = .085

  // How far each white plate stands from the middle. Flares at the top front
  // corner, pinches at the waist; the right one swells over the disc drive.
  const reach = (side, y, z) => {
    const front = ss(-2.2, 3.4, z)
    return 1.06 + front * (.62 * ss(-1.2, 5.2, y) ** 1.4 + .2 * ss(-1.5, -5, y)) + (side > 0 ? .42 * ss(-1.8, 1.6, z) * ss(.9, -2.4, y) : 0)
  }
  // plate corners, seen from the side: [z, y]
  const BT = [-2.95, 4.7], FT = [3.0, 5.05], FB = [3.4, -5.0], BB = [-3.2, -4.3]
  const spread = [0, .12, .24, .36, .48, .6, .7, .78, .85, .9, .94, .965]
  const roll = Array.from({ length: 13 }, (_, i) => { const a = Math.PI / 2 - i / 12 * Math.PI; return [.975 + .025 * Math.cos(a), Math.sin(a)] })
  const section = [...spread.map((r) => [r, 1]), ...roll, ...[...spread].reverse().map((r) => [r, -1])]
  for (const side of [-1, 1]) {
    const geo = skin(section.length, 260, (i, j) => {
      const [r, off] = section[i], a = j / 260 * Math.PI * 2 * -side, c = Math.cos(a), s = Math.sin(a), n = 22
      const k = r / (Math.abs(c) ** n + Math.abs(s) ** n) ** (1 / n), u = (c * k + 1) / 2, v = (s * k + 1) / 2
      const at = (q) => lerp(lerp(BB[q], FB[q], u), lerp(BT[q], FT[q], u), v), z = at(0), y = at(1)
      return [side * (reach(side, y, z) + off * T), y, z]
    })
    g.add(named('plate' + side, new THREE.Mesh(geo, M.white)))

    // light strip tucked inside the front edge
    const edge = (y) => lerp(FB[0], FT[0], (y + 5) / 10)
    const line = (y0, y1, dz, out) => new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => { const y = lerp(y0, y1, i / 23), z = edge(y) - dz; return new THREE.Vector3(side * (reach(side, y, z) + out), y, z) }))
    g.add(named('light' + side, new THREE.Mesh(new THREE.TubeGeometry(line(-4.3, 4.55, .62, -T - .02), 120, .035, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#6fb4ff').multiplyScalar(2.2) }))))
    if (side > 0) g.add(named('slot', new THREE.Mesh(new THREE.TubeGeometry(line(-4.15, -.7, .5, T - .012), 60, .04, 8), M.hole))) // disc slot

    // cooling fins between core and plate
    const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .05, 1.1), M.satin, 56), m = new THREE.Matrix4()
    for (let i = 0; i < 56; i++) {
      const y = -4.3 + i * .158, w = reach(side, y, 2) - T - .85
      fins.setMatrixAt(i, m.makeScale(w, 1, 1).setPosition(side * (.85 + w / 2), y, 1.75))
    }
    fins.computeBoundingSphere()
    g.add(named('fins' + side, fins))
  }

  // black core: side profile with a big curve at the top front
  const p = new THREE.Shape()
  p.moveTo(-2.9, -4.55); p.lineTo(2.75, -4.7); p.lineTo(2.5, 3.0); p.bezierCurveTo(2.45, 4.1, 1.9, 4.5, .9, 4.5); p.lineTo(-2.7, 4.35); p.closePath()
  const core = new THREE.ExtrudeGeometry(p, { depth: 1.7, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 5, curveSegments: 40 })
  core.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(.85, 0, 0))
  g.add(named('core', new THREE.Mesh(core, M.piano)))

  // front ports and buttons
  const front = (y) => lerp(2.75, 2.5, (y + 4.7) / 7.7) + .08
  const chip = (name, w, h, d, r, mat, y, lift = 0) => { const m = place(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat), 0, y, front(y) + lift); m.rotation.x = -.032; g.add(named(name, m)) }
  chip('usbA', .3, .56, .05, .02, M.metal, .55); chip('usbA', .23, .49, .06, .02, M.hole, .55); chip('usbA', .08, .42, .07, .02, M.metal, .55)
  chip('usbC', .17, .4, .05, .08, M.metal, -.15); chip('usbC', .11, .34, .06, .05, M.hole, -.15)
  chip('eject', .05, .42, .06, .02, M.metal, -3.1); chip('power', .05, .6, .06, .02, M.metal, -3.85)

  // stand, and the logo on the left plate
  g.add(named('stand', place(new THREE.Mesh(new THREE.LatheGeometry([[0, -.2], [1.7, -.2], [1.8, -.12], [1.8, .12], [1.72, .2], [0, .2]].map((q) => new THREE.Vector2(...q)), 80), M.satin), 0, -4.95, -.7)))
  const c = document.createElement('canvas'); c.width = c.height = 256
  const x = c.getContext('2d'); x.scale(256 / 24, 256 / 24); x.fillStyle = '#5b606a'; x.fill(PS)
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
  const logo = place(new THREE.Mesh(new THREE.PlaneGeometry(.75, .75), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: .3, metalness: .5 })), -reach(-1, 3.95, -2) - T - .015, 3.95, -2)
  logo.rotation.y = -Math.PI / 2
  g.add(named('logo', logo))
  return g
}

export function buildHeadset() {
  const g = new THREE.Group(), M = materials()
  const leather = new THREE.MeshPhysicalMaterial({ color: '#1a1b1e', roughness: .55, bumpMap: grain([5, 2]), bumpScale: .8, clearcoat: .2, clearcoatRoughness: .5 })
  const fabric = new THREE.MeshStandardMaterial({ color: '#0d0e10', roughness: .95, bumpMap: grain([6, 6], 1), bumpScale: 1 })

  // Strip of varying width bent along a curve in the xy plane.
  const strap = (pts, half, thick, mat, power = 5) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal'), len = curve.getLength(), rows = 260, cols = 72
    const P = [], N = []
    for (let i = 0; i < rows; i++) {
      // pack rows towards the round ends
      const t = (1 - Math.cos(i / (rows - 1) * Math.PI)) / 2
      P.push([curve.getPointAt(t), t * len]); const d = curve.getTangentAt(t); N.push([d.y, -d.x])
    }
    return new THREE.Mesh(skin(rows, cols, (i, j) => {
      const [p, s] = P[i], w = half(Math.min(s, len - s)), a = -j / cols * Math.PI * 2, c = Math.cos(a), q = Math.sin(a)
      const th = thick * Math.min(1, w / (thick * 1.2)), z = Math.sign(c) * Math.abs(c) ** (2 / power) * w, o = Math.sign(q) * Math.abs(q) ** .8 * th
      return [p.x + N[i][0] * o, p.y + N[i][1] * o, z]
    }), mat)
  }
  const mirrored = (half) => [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])]

  // white shell: round paddles over the ears, narrowing to a band on top
  const R = 2.35
  g.add(strap(mirrored([[-3.55, -4.45], [-4.2, -2.6], [-4.55, -.4], [-4.45, 1.6], [-3.55, 3.55], [-1.95, 4.7], [0, 5.05]]),
    (s) => s < R ? Math.sqrt(Math.max(0, R * R - (R - s) ** 2)) : lerp(R, .82, ss(R, R + 5.2, s)), .17, M.white, 3.2))
  // floating inner strap
  g.add(strap(mirrored([[-4.42, .1], [-3.95, 1.5], [-3.1, 2.95], [-1.75, 3.95], [0, 4.25]]), (s) => .62 * Math.sqrt(ss(-.1, .5, s)), .075, leather, 4))

  for (const side of [-1, 1]) {
    const cup = place(new THREE.Group(), side * 3.95, -2.25, 0)
    // local +y points at the listener's ear
    cup.rotation.z = side * (Math.PI / 2 + .13)
    const turn = (pts, mat) => cup.add(new THREE.Mesh(new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(...q)), 96), mat))
    turn([[0, .1], [2.0, .1], [2.12, .2], [2.12, .62], [2.05, .7], [0, .7]], M.satin)
    turn([[2.125, .34], [2.15, .36], [2.15, .42], [2.125, .44]], M.metal)
    turn(Array.from({ length: 40 }, (_, i) => { const a = i / 39 * Math.PI * 2; return [1.52 + .66 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .8, 1.2 + .52 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** .85] }), leather)
    turn([[0, .86], [1.1, .84]].reverse(), fabric)
    g.add(cup)
  }
  // volume and power keys along the back edge of the left cup
  for (const [y, h] of [[-1.55, .5], [-2.25, .5], [-2.95, .28]]) g.add(place(new THREE.Mesh(new RoundedBoxGeometry(.2, h, .16, 4, .07), M.metal), -3.48, y, -2.02))
  g.children.forEach((m) => { if (m.material) m.material.side = THREE.DoubleSide })
  return g
}
