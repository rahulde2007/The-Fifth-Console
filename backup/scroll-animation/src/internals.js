// What you find when the controller opens up: board, battery, haptic motors,
// trigger gearboxes, stick modules, and the ribs and posts inside the shell.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { layout } from './layout.js'
import { FONT, batteryLabel, boardTextures, brushed, chipTop, grain, mesh, paint } from './textures.js'

const V = (...a) => new THREE.Vector3(...a)
const at = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); return m }
const box = (w, h, d, mat, x, y, z, r = 0.03) => at(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat), x, y, z)
// Turned part with its axis along z. Profile is [radius, z] from back to front.
const turned = (profile, mat, x, y, z, seg = 64) => at(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, q]) => new THREE.Vector2(r, q)), seg).rotateX(Math.PI / 2), mat), x, y, z)
const can = (r, d, mat, x, y, z, b = Math.min(r, d) * .12) => turned([[0, -d / 2], [r - b, -d / 2], [r, -d / 2 + b], [r, d / 2 - b], [r - b, d / 2], [0, d / 2]], mat, x, y, z)
const wire = (points, mat, r = .035) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p))), 40, r, 10), mat)

// Flat flexible cable: a strip of width w (along x) following points in y, z.
function ribbon(points, w, mat, x = 0) {
  const n = 40, curve = new THREE.CatmullRomCurve3(points.map(([y, z]) => V(0, y, z)))
  const g = new THREE.PlaneGeometry(w, 1, 1, n), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const q = curve.getPointAt(1 - g.attributes.uv.getY(i)); p.setY(i, q.y); p.setZ(i, q.z) }
  g.computeVertexNormals()
  return at(new THREE.Mesh(g, mat), x)
}

// Copies of one geometry in a single draw call. items: [x, y, z, angle]
function many(geo, mat, items) {
  const m = new THREE.InstancedMesh(geo, mat, items.length), q = new THREE.Matrix4()
  items.forEach(([x, y, z, a = 0], i) => m.setMatrixAt(i, q.makeRotationZ(a).setPosition(x, y, z)))
  return m
}

export function buildInternals() {
  const std = (o) => new THREE.MeshStandardMaterial(o)
  const turnedMarks = brushed([1, 3]), flatMarks = brushed([1, 1], 9)
  const M = {
    steel: std({ color: '#b9bdc4', metalness: 1, roughness: .55, roughnessMap: flatMarks, bumpMap: flatMarks, bumpScale: .25 }),
    lathe: std({ color: '#c4c7cd', metalness: 1, roughness: .5, roughnessMap: turnedMarks, bumpMap: turnedMarks, bumpScale: .5 }),
    tin: std({ color: '#d6d8dc', metalness: 1, roughness: .3 }),
    gold: std({ color: '#dba94a', metalness: 1, roughness: .28 }),
    copper: std({ color: '#b4623a', metalness: 1, roughness: .42, roughnessMap: brushed([1, 14], 4), bumpMap: brushed([1, 14], 4), bumpScale: 1.4 }),
    abs: std({ color: '#1c1d20', roughness: .62, bumpMap: grain([3, 3]), bumpScale: .5 }),
    rubber: std({ color: '#141416', roughness: .85, bumpMap: grain([2, 2], 8), bumpScale: .9 }),
    nylon: std({ color: '#dcd8cb', roughness: .5, bumpMap: grain([2, 2], 6), bumpScale: .25 }),
    ivory: std({ color: '#cfc8b4', roughness: .55 }),
    ceramic: std({ color: '#a88257', roughness: .5 }),
    resistor: std({ color: '#17181a', roughness: .4 }),
    ferrite: std({ color: '#3b3d42', roughness: .75, bumpMap: grain([1, 1], 5), bumpScale: .6 }),
    pot: std({ color: '#2f7d4a', roughness: .5, bumpMap: grain([1, 1]), bumpScale: .3 }),
    red: std({ color: '#b3202c', roughness: .42 }), black: std({ color: '#121214', roughness: .45 }), white: std({ color: '#d9d9d6', roughness: .45 }),
    flex: std({
      roughness: .35, metalness: .25, side: THREE.DoubleSide,
      map: paint(256, 512, (g) => { g.fillStyle = '#8a4a14'; g.fillRect(0, 0, 256, 512); g.fillStyle = '#c07a2b'; for (let x = 18; x < 240; x += 17) g.fillRect(x, 0, 8, 512); g.fillStyle = '#d8d9dc'; for (let x = 18; x < 240; x += 17) { g.fillRect(x, 0, 9, 34); g.fillRect(x, 478, 9, 34) } }),
    }),
  }

  // Cross-head screw facing +z
  const cross = new THREE.MeshBasicMaterial({ color: '#08080a' })
  const screw = (x, y, z, r = .11) => {
    const g = at(new THREE.Group(), x, y, z)
    g.add(turned([[r * .5, -.3], [r * .5, -.03], [r, 0], [r, .03], [r * .8, .055], [0, .065]], M.tin, 0, 0, 0, 28))
    for (const a of [.4, .4 + Math.PI / 2]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.05, r * .24), cross); s.position.z = .0665; s.rotation.z = a; g.add(s) }
    return g
  }

  // ---------- main board ----------
  const board = new THREE.Group(), T = .1
  const W = 9.225, H = 4.6, Y0 = -0.9
  const half = [[0, 3.15], [1.9, 3.15], [2.1, 2.95], [4.1, 2.95], [4.45, 2.6], [4.45, 1.2], [4.1, .75], [2.7, .55], [2.4, .1], [2.2, -.62], [0, -.62]]
  const shape = new THREE.Shape([...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => new THREE.Vector2(x, y)))
  const holes = [[-4.2, 2.72, .07], [4.2, 2.72, .07], [-2.0, -.42, .07], [2.0, -.42, .07], [-1.7, 2.93, .06], [1.7, 2.93, .06]]
  for (const [x, y, r] of holes) shape.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true))
  const chips = [[0, 1.55, 1.0, 1.0], [-1.25, 2.45, .62, .62], [1.2, 2.42, .5, .72], [-2.2, 1.0, .42, .42], [2.25, 1.05, .46, .46]]
  const pcbMaps = boardTextures({ W, H, Y0, pads: [...layout.face, ...layout.dpad], chips, holes })
  const face = std({ map: pcbMaps.map, bumpMap: pcbMaps.pack, bumpScale: 1.6, roughnessMap: pcbMaps.pack, roughness: 1, metalnessMap: pcbMaps.pack, metalness: 1 })
  const edge = std({ color: '#8d9a62', roughness: .8 })
  board.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 20 }), [face, edge]))
  for (const [x, y] of holes.slice(0, 4)) board.add(screw(x, y, T + .02))

  // chips, each with a row of tinned legs
  const legs = []
  const names = [['K3', 'APU-5023', '2348 TW'], ['BT 5.1', 'CX92'], ['CODEC', 'A41'], ['PMIC'], ['HAPTIC', 'DRV']]
  chips.forEach(([x, y, w, h], i) => {
    const top = std({ map: chipTop(names[i]), roughness: .58 }), side = std({ color: '#1a1b1e', roughness: .6 })
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .1), [side, side, side, side, top, side])
    board.add(at(m, x, y, T + .075))
    const pitch = .062
    for (const [len, across, ang] of [[w, h, 0], [h, w, Math.PI / 2]])
      for (let k = -Math.floor((len - .12) / pitch / 2); k <= (len - .12) / pitch / 2; k++) for (const s of [-1, 1]) {
        const u = k * pitch, v = s * (across / 2 + .035)
        legs.push(ang ? [x + v, y + u, T + .02, ang] : [x + u, y + v, T + .02, 0])
      }
  })
  board.add(many(new THREE.BoxGeometry(.03, .1, .035), M.tin, legs))

  // passives, placed in tidy banks the way a real board is
  const caps = [], res = []
  const bank = (list, x, y, nx, ny, dx, dy, a = 0) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) list.push([x + i * dx, y + j * dy, T + .035, a]) }
  for (const s of [-1, 1]) {
    bank(caps, s * .72 - (s < 0 ? .16 : 0), 1.2, 2, 6, .16, .13)
    bank(res, s * 1.75 - .1, 1.75, 2, 4, .2, .11)
    bank(caps, s * 2.2 - .25, 2.55, 4, 1, .13, 0, Math.PI / 2)
    bank(res, s * 2.2 - .25, 2.75, 4, 1, .13, 0, Math.PI / 2)
    bank(res, s * 2.62, 1.0, 1, 3, 0, .11); bank(caps, s * 1.15 - .1, -.15, 3, 2, .13, .22, Math.PI / 2)
    bank(caps, s * 4.28, 1.3, 1, 5, 0, .12); bank(res, s * 1.62 - .1, -.28, 2, 3, .19, .11)
  }
  bank(caps, -.45, .88, 8, 1, .13, 0, Math.PI / 2); bank(res, -.4, 2.28, 7, 1, .13, 0, Math.PI / 2)
  const all = [...caps, ...res], ends = all.flatMap(([x, y, z, a]) => [-1, 1].map((s) => [x + Math.cos(a) * .052 * s, y + Math.sin(a) * .052 * s, z, a]))
  board.add(many(new RoundedBoxGeometry(.09, .068, .066, 1, .008), M.ceramic, caps), many(new RoundedBoxGeometry(.09, .066, .045, 1, .006), M.resistor, res), many(new RoundedBoxGeometry(.028, .072, .07, 1, .008), M.tin, ends))

  // power inductors, crystal, shielded radio
  for (const [x, y] of [[-2.0, .45], [2.0, .45], [1.95, 1.5]]) board.add(box(.32, .32, .17, M.ferrite, x, y, T + .085, .05), turned([[0, 0], [.09, 0], [.09, .006], [0, .006]], M.copper, x, y, T + .17))
  board.add(box(.32, .14, .1, M.tin, -.75, 2.65, T + .05, .05))
  const shield = box(.62, .5, .13, M.steel, .35, 2.62, T + .065, .03)
  board.add(shield, many(new THREE.CylinderGeometry(.022, .022, .004, 12).rotateX(Math.PI / 2), cross, [-2, -1, 0, 1, 2].flatMap((i) => [-1, 0, 1].map((j) => [.35 + i * .1, 2.62 + j * .12, T + .1312]))))

  // USB-C: a hollow steel shell with a tongue inside
  const stadium = (w, h) => { const r = h / 2, s = new THREE.Shape(); s.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2); s.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5); return s }
  const usbShape = stadium(.72, .28); usbShape.holes.push(stadium(.64, .2))
  const usb = at(new THREE.Group(), 0, 2.72, T + .15)
  usb.add(new THREE.Mesh(new THREE.ExtrudeGeometry(usbShape, { depth: .55, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2, curveSegments: 20 }).rotateX(-Math.PI / 2), M.steel), box(.44, .4, .055, M.black, 0, .24, 0, .01), box(.6, .04, .19, M.black, 0, .02, 0, .01))
  usb.add(many(new THREE.BoxGeometry(.018, .2, .008), M.gold, Array.from({ length: 12 }, (_, i) => [(i - 5.5) * .033, .33, .03])))
  board.add(usb)

  // ribbon connectors with their cables
  const ffc = (x, y, w) => {
    const g = at(new THREE.Group(), x, y, T)
    g.add(box(w, .2, .11, M.ivory, 0, 0, .055, .012), box(w * .96, .07, .13, M.black, 0, .08, .07, .015))
    g.add(many(new THREE.BoxGeometry(.018, .08, .02), M.tin, Array.from({ length: Math.floor(w / .045) - 2 }, (_, i, n = Math.floor(w / .045) - 3) => [(i - n / 2) * .045, -.13, .012])))
    return g
  }
  board.add(ffc(-.72, -.38, .62), ffc(.72, -.38, .62), ffc(-3.36, .98, .5), ffc(3.36, .92, .4))
  board.add(ribbon([[-.3, T + .1], [.0, T + .5], [.45, T + .75], [.85, T + 1.25]], .46, M.flex, -.72))

  // speaker with a woven cover
  const weave = mesh([10, 10])
  board.add(turned([[.36, 0], [.36, .13], [.33, .16], [.29, .16], [.29, .13]], M.steel, 0, .32, T), at(new THREE.Mesh(new THREE.CircleGeometry(.295, 48), std({ color: '#33353a', roughness: .8, bumpMap: weave, bumpScale: 1.5, map: weave })), 0, .32, T + .135))
  board.add(wire([[.3, .2, T + .1], [.5, .1, T + .2], [.62, .3, T + .12], [.6, .75, T + .05]], M.red, .018), wire([[.3, .15, T + .1], [.55, .02, T + .22], [.68, .3, T + .12], [.66, .75, T + .05]], M.black, .018))

  // ---------- battery in its tray ----------
  const battery = at(new THREE.Group(), 0, 1.15, 0)
  const pouch = std({ color: '#a9acb2', metalness: .75, roughness: .42, bumpMap: grain([2, 2], 14), bumpScale: .5 })
  const label = at(new THREE.Mesh(new THREE.PlaneGeometry(2.36, 1.38), std({ map: batteryLabel(), roughness: .38, metalness: .1, bumpMap: grain([4, 3], 12), bumpScale: .15 })), 0, 0, .283)
  battery.add(box(2.6, 1.55, .56, pouch, 0, 0, 0, .13), label)
  battery.add(box(2.9, 1.85, .16, M.abs, 0, 0, -.3, .06)) // tray floor and walls
  for (const s of [-1, 1]) battery.add(box(.1, 1.85, .5, M.abs, s * 1.4, 0, -.12, .03), box(2.9, .1, .4, M.abs, 0, s * .88, -.17, .03), box(.3, .3, .16, M.abs, s * 1.58, .55, -.3, .08), screw(s * 1.58, .55, -.2, .09))
  battery.add(box(2.5, .2, .02, std({ color: '#b98a2a', roughness: .35 }), 0, .69, .285, .008)) // kapton tape over the cell tabs
  battery.add(box(.42, .2, .16, M.ivory, -.35, 1.62, .3, .02), many(new THREE.BoxGeometry(.05, .06, .1), M.gold, [-.12, 0, .12].map((x) => [-.35 + x, 1.72, .3])))
  ;[[M.red, -.12], [M.white, 0], [M.black, .12]].forEach(([m, x]) => battery.add(wire([[-.8 + x, .7, .28], [-.82 + x, .95, .36], [-.5 + x, 1.2, .5], [-.35 + x, 1.35, .38], [-.35 + x, 1.54, .3]], m)))

  // ---------- haptic motors, one per grip ----------
  const motors = new THREE.Group()
  const plate = paint(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256); g.fillStyle = '#2a2c31'; g.textAlign = 'center'
    g.font = `700 40px ${FONT}`; g.fillText('VCM-5', 128, 76); g.font = `500 24px ${FONT}`; g.fillText('1.2 Vrms  8 Ω', 128, 206)
  })
  for (const side of [-1, 1]) {
    const m = at(new THREE.Group(), side * 4.0, -1.1, 0)
    m.rotation.z = -side * .2
    m.add(turned([[0, -.5], [.56, -.5], [.62, -.44], [.62, -.2], [.585, -.18], [.585, .1], [.62, .12], [.62, .42], [.57, .48], [.3, .48], [.27, .45], [.2, .45], [.17, .5], [0, .5]], M.lathe, 0, 0, 0, 96))
    m.add(turned([[.586, -.17], [.6, -.17], [.6, .09], [.586, .09]], M.copper, 0, 0, 0, 96)) // exposed coil
    m.add(at(new THREE.Mesh(new THREE.CircleGeometry(.54, 48), std({ map: plate, transparent: true, roughness: .6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })), 0, 0, .4815))
    // ribbed rubber boot that damps it against the shell
    m.add(turned([[.62, -.46], [.74, -.46], [.76, -.42], [.72, -.38], [.76, -.34], [.72, -.3], [.76, -.26], [.74, -.22], [.62, -.22]], M.rubber, 0, 0, 0, 72))
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + .5; m.add(screw(Math.cos(a) * .44, Math.sin(a) * .44, .47, .055)) }
    m.add(box(.34, .2, .22, M.ivory, 0, .68, .2, .02))
    m.add(wire([[-.06, .76, .2], [-.08, 1.0, .25], [-side * .2, 1.2, .1], [-side * .5, 1.42, .2]], M.red, .026), wire([[.06, .76, .2], [.05, 1.0, .3], [-side * .1, 1.25, .14], [-side * .42, 1.48, .24]], M.black, .026))
    motors.add(m)
  }

  // ---------- adaptive trigger gearboxes ----------
  const gears = new THREE.Group()
  const gear = (r, n, depth, bore) => {
    const s = new THREE.Shape(), add = .11 * r + .02
    for (let i = 0; i < n; i++) for (const [f, q] of [[-.3, -add], [-.16, add * .6], [.16, add * .6], [.3, -add]]) { const a = (i + f) / n * Math.PI * 2; s[i || f > -.3 ? 'lineTo' : 'moveTo'](Math.cos(a) * (r + q), Math.sin(a) * (r + q)) }
    s.closePath()
    s.holes.push(new THREE.Path().absarc(0, 0, bore, 0, 7, true))
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; s.holes.push(new THREE.Path().absarc(Math.cos(a) * r * .56, Math.sin(a) * r * .56, r * .15, 0, 7, true)) }
    return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: .008, bevelThickness: .01, bevelSegments: 2, curveSegments: 14 }), M.nylon)
  }
  class Helix extends THREE.Curve { getPoint(t, v = V()) { const a = t * Math.PI * 2 * 7; return v.set(Math.cos(a) * .085, (t - .5) * .5, Math.sin(a) * .085) } }
  for (const side of [-1, 1]) {
    const g = at(new THREE.Group(), side * 3.05, 2.2, -.95)
    // moulded housing with ribs and a cover plate
    g.add(box(1.4, .95, .42, M.abs, 0, 0, -.14, .07), box(1.28, .83, .06, M.abs, 0, 0, .09, .03))
    for (let k = -3; k <= 3; k++) g.add(box(.035, .97, .3, M.abs, k * .2, 0, -.16, .01))
    for (const [x, y] of [[-.58, .36], [.58, .36], [-.58, -.36], [.58, -.36]]) g.add(screw(x, y, .12, .06))
    const wheel = at(gear(.33, 30, .1, .07), -side * .22, -.06, .16), pinion = at(gear(.13, 12, .09, .035), -side * .22, -.06, .28)
    g.add(wheel, pinion, can(.055, .4, M.tin, -side * .22, -.06, .28))
    // worm on the shaft of a small flat-sided motor
    const worm = at(new THREE.Group(), side * .22, .06, .26)
    worm.add(new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .56, 24), M.gold), new THREE.Mesh(new THREE.TubeGeometry(new Helix(), 200, .022, 8), M.gold))
    g.add(worm)
    const motor = at(new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .5, 48), M.lathe), side * .52, .1, .3)
    g.add(motor, at(new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .06, 32), M.abs), side * .52, .38, .3), box(.3, .03, .3, M.nylon, side * .37, -.18, .28, .01))
    g.add(wire([[side * .48, .41, .3], [side * .4, .6, .35], [side * .1, .62, .2], [-side * .2, .5, .1]], M.red, .022), wire([[side * .56, .41, .3], [side * .46, .66, .38], [side * .1, .68, .22], [-side * .28, .5, .1]], M.black, .022))
    gears.add(g)
  }

  // ---------- module under each thumbstick ----------
  const stickModule = () => {
    const g = new THREE.Group()
    g.add(box(1.06, 1.06, .46, M.steel, 0, 0, 0, .05), box(1.12, 1.12, .1, M.abs, 0, 0, -.22, .03))
    g.add(turned([[.52, .2], [.52, .27], [.44, .27], [.42, .22]], M.abs, 0, 0, 0)) // gimbal ring
    for (const [x, y] of [[-.42, -.42], [.42, -.42], [-.42, .42], [.42, .42]]) g.add(box(.12, .12, .05, M.tin, x, y, .235, .015))
    for (const a of [0, -Math.PI / 2]) {
      const pot = new THREE.Group()
      pot.rotation.z = a
      pot.add(box(.2, .74, .44, M.pot, .62, 0, -.01, .03), at(new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .05, 32).rotateZ(Math.PI / 2), M.nylon), .74, 0, 0), box(.02, .2, .05, M.black, .768, 0, 0, .005))
      for (const y of [-.2, 0, .2]) pot.add(box(.03, .05, .3, M.gold, .66, y, -.32, .008))
      g.add(pot)
    }
    g.add(box(.36, .2, .2, M.abs, 0, .62, -.1, .02), box(.2, .06, .1, M.nylon, 0, .73, -.1, .015)) // click switch
    return g
  }

  // ---------- ribs and screw posts inside the rear shell ----------
  const ribs = new THREE.Group()
  const plastic = std({ color: '#c9ccd3', roughness: .6, bumpMap: grain([2, 2], 4), bumpScale: .4 })
  // Inner surface of the rear shell; mirrors bendZ, halfT and WALL in tools/build-controller.mjs
  const ss = THREE.MathUtils.smoothstep
  const floorZ = (x, y) => -0.036 * Math.max(0, 2.2 - y) ** 2 - 0.016 * x * x - 0.05 * Math.max(0, y - 2.4) ** 2
    - (1.12 + 0.24 * ss(Math.abs(x), 2.2, 4.4) - 0.26 * (1 - ss(y, -3.9, -1.8)) - 0.12 * ss(y, 1.6, 3.6)) + 0.2
  // Bend a part modelled on a flat floor (z = 0) so it follows the shell.
  const seat = (geo, x = 0, y = 0, turn = 0) => {
    geo.rotateZ(turn).translate(x, y, 0)
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + floorZ(p.getX(i), p.getY(i)))
    geo.computeVertexNormals()
    ribs.add(new THREE.Mesh(geo, plastic))
  }
  const rib = (len, h, x, y, turn = 0) => seat(new THREE.BoxGeometry(len, .045, h + .06, 24, 1, 1).translate(0, 0, h / 2 - .03), x, y, turn)
  const ring = (profile, x, y) => seat(new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 56).rotateX(Math.PI / 2), x, y)
  for (const [x, y] of [[-2.65, 2.3], [2.65, 2.3], [-3.8, .5], [3.8, .5], [-4.3, -2.5], [4.3, -2.5], [0, -.1]]) {
    ring([[.21, -.05], [.17, .06], [.15, .62], [.14, .64], [.08, .64], [.07, .62], [.07, .2], [0, .2]], x, y)
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; rib(.2, .36, x + Math.cos(a) * .25, y + Math.sin(a) * .25, a) }
  }
  for (let k = -5; k <= 5; k++) rib(1.9, .13, k * .4, 1.3, Math.PI / 2)
  for (const y of [.35, .82, 1.3, 1.78, 2.25]) rib(4.05, .13, 0, y)
  for (const s of [-1, 1]) ring([[.64, -.05], [.64, .34], [.58, .34], [.58, -.05]], s * 4.1, -1.05) // motor cradle

  return { board, battery, motors, gears, ribs, stickModule }
}
