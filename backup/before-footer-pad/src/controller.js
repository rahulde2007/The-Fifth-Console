// Loads the sculpted shell and adds the parts that move: buttons, d-pad, sticks.
import * as THREE from 'three'
import { layout } from './layout.js'
import { drawLetter } from './title.js'
import { frosted, frostUniforms } from './frost.js'

const Z = new THREE.Vector3(0, 0, 1)

async function loadParts() {
  const res = await fetch(`${import.meta.env.BASE_URL}controller.bin`)
  if (!res.ok) throw new Error(`controller.bin: ${res.status}`)
  const buf = await res.arrayBuffer()
  const size = new DataView(buf).getUint32(0, true), base = 4 + size
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size)))
  const parts = {}
  for (const [name, p] of Object.entries(head.parts)) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, base + p.position[0], p.position[1]), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, base + p.normal[0], p.normal[1]), 3, true))
    g.setAttribute('ao', new THREE.BufferAttribute(new Uint8Array(buf, base + p.ao[0], p.ao[1]), 1, true))
    g.setIndex(new THREE.BufferAttribute(new (p.wide ? Uint32Array : Uint16Array)(buf, base + p.index[0], p.index[1]), 1))
    parts[name] = g
  }
  return { parts, anchors: head.anchors }
}

// Baked per-vertex occlusion darkens reflections in the seams and stick wells.
function withAO(m) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao; varying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo = ao;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAo;')
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= vAo; reflectedLight.directDiffuse *= mix(1., vAo, .6);
        reflectedLight.indirectSpecular *= vAo * vAo; reflectedLight.directSpecular *= vAo;`)
  }
  return m
}

// Triggers that can be pulled and a touchpad you can draw on with light (sense.js).
const TRAIL = 24
function pullable(m, u) {
  const base = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, { uPull: u.uPull, uBump: u.uBump, uHot: u.uHotTrigger })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uPull, uBump; varying float vPull, vBump;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPull = smoothstep(-.70, -.78, position.z); // the bumpers in front move on their own
        vBump = (1. - vPull) * (position.x < 0. ? uBump.x : uBump.y); transformed.yz -= vec2(.13, .07) * vBump;
        { float a = -.34 * vPull * (position.x < 0. ? uPull.x : uPull.y); vec2 d = position.yz - vec2(3.3, -.75);
          transformed.yz = vec2(3.3, -.75) + vec2(cos(a) * d.x - sin(a) * d.y, sin(a) * d.x + cos(a) * d.y); }`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHot; varying float vPull, vBump;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .3, .01), uHot * vPull);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .24, .0) * uHot * vPull * .4 + vec3(.02, .3, 1.1) * vBump;')
  }
  return m
}
function drawable(m, u) {
  const base = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, { uHot: u.uHotPad, uTrail: u.uTrail })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPad;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPad = position.xy;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uHot; uniform vec4 uTrail[${TRAIL}]; varying vec2 vPad;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 glow = vec3(0.);
        if (uHot > .001) {
          vec2 q = vPad * 11.; q.x += mod(floor(q.y), 2.) * .5; float dots = smoothstep(.36, .24, length(fract(q) - .5));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.95, .32, .02), vec3(.3, .08, .0), dots), uHot);
          glow = vec3(1., .28, .0) * .2 * (1. - dots) * uHot;
          for (int i = 0; i < ${TRAIL - 1}; i++) { // each piece of the stroke: x, y, how fresh, joined to the next
            vec4 a = uTrail[i], b = uTrail[i + 1]; if (a.z <= 0.) continue;
            vec2 ab = (b.xy - a.xy) * a.w, ap = vPad - a.xy; float h = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-5), 0., 1.);
            float d = length(ap - ab * h), k = mix(a.z, mix(a.z, b.z, a.w), h);
            glow = max(glow, (vec3(.12, .5, 1.6) * exp(-d * d * 14.) + vec3(1.8, 2.2, 2.6) * exp(-d * d * 160.)) * k * uHot);
          }
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow;')
  }
  return m
}

function canvasTexture(size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size
  draw(c.getContext('2d'), size)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const symbols = {
  triangle: (g) => { g.moveTo(128, 78); g.lineTo(177, 162); g.lineTo(79, 162); g.closePath() },
  circle: (g) => g.arc(128, 128, 50, 0, 7),
  cross: (g) => { g.moveTo(86, 86); g.lineTo(170, 170); g.moveTo(170, 86); g.lineTo(86, 170) },
  square: (g) => g.rect(84, 84, 88, 88),
}

// Clear-cap look: pale core, darker refracted ring, symbol printed underneath.
const faceTexture = (name) => canvasTexture(256, (g) => {
  const r = g.createRadialGradient(128, 128, 60, 128, 128, 128)
  r.addColorStop(0, '#dfe2e7'); r.addColorStop(.52, '#d3d7dd'); r.addColorStop(.74, '#aab0ba'); r.addColorStop(.84, '#e9ecf0'); r.addColorStop(1, '#b9bec8')
  g.fillStyle = r; g.fillRect(0, 0, 256, 256)
  g.strokeStyle = '#4a4e57'; g.lineWidth = 12; g.lineJoin = 'round'
  g.beginPath(); symbols[name](g); g.stroke()
})

const knurl = () => canvasTexture(256, (g, s) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, s, s)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const px = (x + (y % 2) / 2) * 16, py = y * 16, r = g.createRadialGradient(px + 8, py + 8, 0, px + 8, py + 8, 8)
    r.addColorStop(0, '#fff'); r.addColorStop(1, '#404040')
    g.fillStyle = r; g.beginPath(); g.arc(px + 8, py + 8, 7.5, 0, 7); g.fill()
  }
}, false)

const decal = (w, h, draw) => new THREE.Mesh(
  new THREE.PlaneGeometry(w, h),
  new THREE.MeshStandardMaterial({ map: canvasTexture(256, draw), transparent: true, roughness: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
)

export async function buildController() {
  const { parts, anchors } = await loadParts()
  const root = new THREE.Group()
  const mat = {
    white: withAO(new THREE.MeshPhysicalMaterial({ color: '#d6d9df', roughness: .4, clearcoat: .3, clearcoatRoughness: .4 })),
    black: withAO(new THREE.MeshPhysicalMaterial({ color: '#16171a', roughness: .42, clearcoat: .15, clearcoatRoughness: .3 })),
    light: withAO(new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveIntensity: 1.6 })),
    lining: new THREE.MeshBasicMaterial({ color: '#060607' }),
    rubber: new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: .62 }),
    gloss: new THREE.MeshPhysicalMaterial({ color: '#0c0d0f', roughness: .22, clearcoat: 1, clearcoatRoughness: .1 }),
  }
  const feel = { uPull: { value: new THREE.Vector2() }, uBump: { value: new THREE.Vector2() }, uHotTrigger: { value: 0 }, uHotPad: { value: 0 }, uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector4()) } }
  mat.triggers = pullable(withAO(mat.black.clone()), feel); mat.touchpad = drawable(withAO(mat.white.clone()), feel)
  const skin = { panelL: 'white', panelR: 'white', touchpad: 'touchpad', back: 'white', core: 'black', triggers: 'triggers', light: 'light', lining: 'lining' }
  for (const [name, geo] of Object.entries(parts)) { const m = new THREE.Mesh(geo, mat[skin[name]]); m.name = name; root.add(m) }

  const pressables = []
  const seat = (name, sink = 0) => {
    const a = anchors[name], g = new THREE.Group(), n = new THREE.Vector3(...a.n)
    g.position.set(...a.p).addScaledVector(n, -sink)
    g.quaternion.setFromUnitVectors(Z, n)
    g.name = name // morph.js finds pieces by these names
    root.add(g)
    return g
  }
  const pressable = (name, depth, ...meshes) => {
    const seatGroup = seat(name), cap = new THREE.Group()
    cap.add(...meshes); seatGroup.add(cap)
    const item = { name, cap, depth, down: 0, v: 0, held: false }
    meshes.forEach((m) => (m.userData.press = item))
    // a pressed button lights up, so its material is its own
    item.skins = meshes.map((m) => { m.material = m.material.clone(); m.material.emissive.set('#0a84ff'); m.material.emissiveIntensity = 0; return m.material })
    pressables.push(item)
  }

  // face buttons
  const R = layout.faceR
  const profile = [[0, .13], [R * .55, .125], [R * .8, .105], [R * .93, .07], [R, 0], [R, -.35]].map(([x, y]) => new THREE.Vector2(x, y))
  const curve = new THREE.SplineCurve(profile.slice(0, 5)).getPoints(20).concat(profile[5])
  const cap = new THREE.LatheGeometry(curve.reverse(), 48).rotateX(Math.PI / 2)
  const uv = cap.attributes.uv, cp = cap.attributes.position
  for (let i = 0; i < uv.count; i++) uv.setXY(i, cp.getX(i) / R / 2 + .5, cp.getY(i) / R / 2 + .5)
  for (const b of layout.face)
    pressable(b.name, .09, new THREE.Mesh(cap, new THREE.MeshPhysicalMaterial({ map: faceTexture(b.name), roughness: .3, clearcoat: 1, clearcoatRoughness: .04 })))

  // d-pad
  const padMat = new THREE.MeshPhysicalMaterial({ color: '#cdd1d8', roughness: .3, clearcoat: 1, clearcoatRoughness: .05 })
  const arrow = new THREE.MeshStandardMaterial({ color: '#6d727c', roughness: .6 })
  for (const k of layout.dpad) {
    const shape = new THREE.Shape(k.outline.map(([x, y]) => new THREE.Vector2((x - k.x) * .88, (y - k.y) * .88)))
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .3, bevelEnabled: true, bevelThickness: .06, bevelSize: .035, bevelSegments: 5 }).translate(0, 0, -.27), padMat)
    const tip = new THREE.Mesh(new THREE.CircleGeometry(.075, 3), arrow)
    tip.rotation.z = Math.atan2(k.dy, k.dx)
    tip.position.set(k.dx * .13, k.dy * .13, .094)
    pressable(k.name, .08, body, tip)
  }

  // create / options / mute
  for (const name of ['create', 'options']) {
    const p = layout[name]
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(p.r - .012, p.half * 2, 8, 20), padMat)
    m.scale.z = .75; m.rotation.z = p.rot
    pressable(name, .05, m)
    const marks = decal(.13, .13, (g) => {
      g.strokeStyle = '#8b909a'; g.lineWidth = 26; g.lineCap = 'round'; g.beginPath()
      if (name === 'options') for (const y of [60, 128, 196]) { g.moveTo(40, y); g.lineTo(216, y) }
      else for (const [a, b] of [[60, 20], [128, 128], [196, 236]]) { g.moveTo(b, a === 128 ? 40 : 70); g.lineTo(a, 200) }
      g.stroke()
    })
    const s = seat(name); marks.position.set(0, .3, .012); s.add(marks)
  }
  const mute = new THREE.Mesh(new THREE.CapsuleGeometry(layout.mute.r - .008, layout.mute.half * 2, 6, 16).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a9adb5', roughness: .35, metalness: .4 }))
  mute.position.z = -.06
  pressable('mute', .04, mute)

  // home mark: own monogram
  const mark = decal(.72, .72, (g) => {
    g.fillStyle = '#c9ccd3'
    drawLetter(g, 'ke', 60, 90, 1.25)
  })
  const home = seat('home'); mark.position.z = -.04; home.add(mark)

  // speaker grille
  const hole = new THREE.CircleGeometry(.05, 20), dark = new THREE.MeshBasicMaterial({ color: '#000' })
  const grille = seat('home')
  for (const [x, y] of layout.speaker) { const m = new THREE.Mesh(hole, dark); m.position.set(x, y - layout.home.y, -.042); grille.add(m) }

  // sticks
  const bump = knurl(); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(9, 1)
  const ring = []
  const lathe = (pts, m, seg = 64) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg).rotateX(Math.PI / 2), m)
  const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] })
  const ringMat = new THREE.MeshStandardMaterial({ color: '#232428', roughness: .7, bumpMap: bump, bumpScale: 2.2 })
  const sticks = layout.sticks.map((_, i) => {
    const s = seat('stick' + i, .5), pivot = new THREE.Group()
    s.add(pivot)
    pivot.add(
      lathe(arc(0, -.28, .68, 0, Math.PI / 2, 20), mat.gloss),
      lathe([[.34, .2], [.29, .5], [.32, .78], [.5, .86]], mat.rubber),
      lathe([...arc(.53, .97, .115, -Math.PI / 2, Math.PI * .62, 22)], ringMat, 96),
      lathe([[.49, 1.075], [.44, 1.03], [.3, 1.0], [.12, .988], [0, .985]], mat.rubber),
    )
    ring[i] = pivot.children[2].material = ringMat.clone(); ring[i].emissive.set('#0a84ff'); ring[i].emissiveIntensity = 0
    pivot.children.forEach((m) => (m.material.side = THREE.DoubleSide))
    return pivot
  })
  // floor of the wells
  for (let i = 0; i < 2; i++) { const s = seat('stick' + i, .72); s.add(new THREE.Mesh(new THREE.CircleGeometry(.72, 40), new THREE.MeshBasicMaterial({ color: '#050506' }))) }

  const lightColor = mat.light.emissive
  const ice = frostUniforms(); Object.assign(feel, ice)
  root.traverse((o) => { if (o.isMesh && o.material !== mat.light) frosted(o.material, ice) })
  const touchpad = root.getObjectByName('touchpad'), plain = mark.material.color.clone(), lit = new THREE.Color('#2f9bff')
  let click = [0, 0], homeDown = 0, padDown = 0
  return {
    root, pressables, feel,
    // left, right: where the two sticks point. hand: what the visitor's own controller is doing
    update(dt, t, left, right, hand) {
      const has = (n) => hand?.down.has(n) ? 1 : 0, soon = (a, b, k = 28) => a + (b - a) * (1 - Math.exp(-dt * k))
      for (const p of pressables) {
        p.v += ((p.held || p.auto ? 1 : 0) - p.down) * 900 * dt - p.v * 38 * dt
        p.down += p.v * dt
        p.cap.position.z = -.03 - p.down * p.depth * 1.35
        for (const m of p.skins) m.emissiveIntensity = Math.max(0, p.down) * 2.4
      }
      sticks.forEach((s, i) => {
        const own = hand?.busy, to = own ? hand.sticks[i] : i ? right : left, far = own ? .44 : .34, k = 1 - Math.exp(-dt * (own ? 30 : 9))
        s.rotation.x += (-to.y * far - s.rotation.x) * k
        s.rotation.y += (to.x * far - s.rotation.y) * k
        click[i] = soon(click[i], has(i ? 'r3' : 'l3')); s.position.z = -click[i] * .16
        ring[i].emissiveIntensity = soon(ring[i].emissiveIntensity, own ? Math.min(1, to.length()) * .3 + click[i] * 1.2 : 0, 18)
      })
      feel.uBump.value.set(soon(feel.uBump.value.x, has('l1')), soon(feel.uBump.value.y, has('r1')))
      homeDown = soon(homeDown, has('home')); mark.material.color.lerpColors(plain, lit, homeDown)
      padDown = soon(padDown, has('pad')); touchpad.position.z = -padDown * .07
      lightColor.setHSL(.6, 1, .5 + Math.sin(t * 1.4) * .06)
    },
  }
}

// Studio: big soft boxes in a room tinted by the blue wall.
export function buildEnvironment(renderer) {
  const s = new THREE.Scene()
  const add = (geo, color, k, pos) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m) }
  add(new THREE.SphereGeometry(30, 24, 16), '#7f7f92', .3, [0, 0, .01])
  add(new THREE.PlaneGeometry(16, 7), '#ffffff', 5.5, [-3, 12, 9])
  add(new THREE.PlaneGeometry(3, 16), '#ffffff', 5, [-15, 2, 5])
  add(new THREE.PlaneGeometry(4, 14), '#dce8ff', 4, [15, 1, 3])
  add(new THREE.PlaneGeometry(26, 14), '#4d8dff', .5, [0, -13, 2])
  add(new THREE.PlaneGeometry(26, 20), '#0657da', 1.2, [0, 0, -16])
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, .02)
  p.dispose()
  return rt.texture
}
