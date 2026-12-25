import * as THREE from 'three'
import { Fluid } from './fluid.js'
import { buildController, buildEnvironment } from './controller.js'
import { paintBranding } from './branding.js'
import { Tv } from './tv.js'
import { Match } from './match.js'
import { Controls } from './controls.js'
import { Sound } from './sound.js'
import { HowTo } from './howto.js'
import { buildConsole, buildHeadset } from './products.js'
import { loadGadgets, tickGadgets } from './gadgets.js'
import { buildMorph } from './morph.js'
import { Nav } from './nav.js'
import { Sense, STAGES } from './sense.js'
import { buildAbout, buildDetail, loadFonts, paintProducts, paintRoom, paintShelf, productSlots, shelfSlots } from './pages.js'
import { paintTitle } from './title.js'
import { compositeFrag, fullscreenVert, linesFrag, linesVert, roomFrag, titleFrag, titleVert, wallFrag } from './shaders.js'

const PAPER = '#0657da', INK = '#0a0a0f', TEXT = '#ffffff', SHADE = '#04368c'
const BACKDROP = 'playstation' // what sits behind the controller: 'playstation', 'name' or 'none'
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const canvas = document.querySelector('#stage')
// phones and tablets watch gameplay on the TV; everyone with a keyboard can play
const PHONE = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
document.querySelectorAll(`[data-for="${PHONE ? 'game' : 'video'}"]`).forEach((el) => el.remove())

// the loading screen: a symbol for each finished part, in the order they are drawn
const load = document.querySelector('#load')
const part = (job) => job.then((v) => { load.querySelector('svg:not(.on)')?.classList.add('on'); return v })

start().catch((err) => {
  console.error(err)
  load.classList.add('done')
  canvas.hidden = true
  document.querySelector('#fallback').hidden = false
})

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' })
  renderer.autoClear = true
  renderer.setClearColor(0x000000, 0)

  const [controller, photo] = await Promise.all([part(buildController()), part(new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}room.webp`)), part(loadFonts())])
  const fluid = new Fluid(renderer)

  // Colours in the wall pass are authored in display space, so skip conversion.
  const raw = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace)
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 100)
  camera.position.z = 26

  const quad = new THREE.PlaneGeometry(2, 2)
  const wallScene = new THREE.Scene()
  const wall = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    vertexShader: fullscreenVert, fragmentShader: wallFrag, depthTest: false, depthWrite: false,
    uniforms: { tInk: { value: null }, uPaper: { value: raw(PAPER) }, uInk: { value: raw(INK) }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uField: { value: 0 }, uStage: { value: 0 }, uTouch: { value: 0 }, uLevel: { value: 0 }, ...Object.fromEntries(['uGripL', 'uGripR', 'uPoint', 'uMic', 'uTilt', 'uPull'].map((k) => [k, { value: new THREE.Vector2() }])) },
  }))
  wall.frustumCulled = false
  const title = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    vertexShader: titleVert, fragmentShader: titleFrag, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { tMap: { value: null }, tInk: { value: null }, tVel: { value: null }, uRes: { value: new THREE.Vector2() }, uTime: { value: 0 }, uAspect: { value: 1 }, uText: { value: raw(TEXT) }, uShade: { value: raw(SHADE) }, uDeep: { value: raw(PAPER) } },
  }))
  title.visible = BACKDROP !== 'none'
  // paragraph and product grid: same liquid lettering, one flat colour each
  const sheet = (text, deep) => {
    const m = new THREE.Mesh(title.geometry, title.material.clone())
    Object.assign(m.material.uniforms, { uTime: title.material.uniforms.uTime, uRes: title.material.uniforms.uRes })
    m.material.uniforms.uText.value = m.material.uniforms.uShade.value = raw(text); m.material.uniforms.uDeep.value = raw(deep)
    return m
  }
  const about = new THREE.Mesh(title.geometry, new THREE.ShaderMaterial({
    vertexShader: linesVert, fragmentShader: linesFrag, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { tMap: { value: null }, tInk: { value: null }, tVel: { value: null }, uRes: title.material.uniforms.uRes, uTime: title.material.uniforms.uTime, uText: { value: raw(TEXT) }, uDeep: { value: raw(PAPER) }, uEdge: { value: raw(INK) }, uScroll: { value: 0 }, uEnter: { value: 9 }, uTall: { value: .5 }, uAspect: { value: 1 } },
  }))
  about.frustumCulled = false
  // the words beside a product that has been opened
  const detail = new THREE.Mesh(title.geometry, about.material.clone())
  Object.assign(detail.material.uniforms, { uRes: title.material.uniforms.uRes, uTime: title.material.uniforms.uTime }); detail.material.uniforms.uTall.value = 1
  detail.frustumCulled = detail.visible = false
  // the footer: who made this, over the name in big cut-out letters
  const dev = new THREE.Mesh(title.geometry, detail.material.clone())
  Object.assign(dev.material.uniforms, { uRes: title.material.uniforms.uRes, uTime: title.material.uniforms.uTime })
  dev.frustumCulled = dev.visible = false
  const grid = sheet(TEXT, PAPER)
  const tv = PHONE ? new Tv() : null, match = PHONE ? null : new Match(renderer)
  // photo coordinates, measured from the bottom left: the TV's glass
  const PHOTO = { w: 1200, h: 671 }, TV = new THREE.Vector4(477 / PHOTO.w, 1 - 384 / PHOTO.h, 726.5 / PHOTO.w, 1 - 248.3 / PHOTO.h)
  const room = new THREE.Mesh(title.geometry, new THREE.ShaderMaterial({
    vertexShader: titleVert, fragmentShader: roomFrag, depthTest: false, depthWrite: false,
    uniforms: {
      tPhoto: { value: photo }, tInk: { value: null }, tVel: { value: null }, uRes: title.material.uniforms.uRes,
      uFocus: { value: new THREE.Vector2((TV.x + TV.z) / 2, (TV.y + TV.w) / 2) }, uAt: { value: new THREE.Vector2(.5, .5) }, uSpan: { value: new THREE.Vector2(1, 1) },
      uLook: { value: new THREE.Vector2() }, uTv: { value: TV }, uOn: { value: 0 }, uShade: { value: 0 }, uTall: { value: 0 }, uInk: { value: raw(INK) }, uDeep: { value: raw(PAPER) }, uGlow: { value: new THREE.Color() }, uLeave: { value: 0 }, uFrom: { value: new THREE.Vector2(.5, .3) }, uNext: { value: raw('#010a30') }, uTime: title.material.uniforms.uTime,
      tGame: { value: match?.target.texture ?? null }, tHud: { value: match?.hudMap ?? null }, uGame: { value: match ? 1 : 0 }, uWipe: { value: 0 }, uPlay: { value: 0 },
    },
  }))
  const roomText = sheet(TEXT, PAPER), morphText = sheet(TEXT, PAPER), shelf = sheet(TEXT, PAPER)
  shelf.material.uniforms.uHide = { value: 0 }; roomText.material.uniforms.uHide = { value: 0 }
  const sign = sheet(TEXT, PAPER); sign.material.uniforms.uShade.value = raw(SHADE); sign.material.uniforms.uHide = { value: 1 }; sign.visible = false
  wallScene.add(wall, title, about, grid, room, roomText, morphText, shelf, detail, sign, dev)
  ;[wall, title, about, grid, room, roomText, morphText, shelf, detail, sign, dev].forEach((m, i) => { m.renderOrder = i })

  const objectScene = new THREE.Scene()
  objectScene.environment = buildEnvironment(renderer)
  objectScene.environmentIntensity = .9
  const key = new THREE.DirectionalLight('#ffffff', 1.1)
  key.position.set(-5, 9, 10)
  const rig = new THREE.Group()
  rig.add(controller.root)
  const ps5 = new THREE.Group().add(buildConsole()), headset = new THREE.Group().add(buildHeadset())
  // light thrown by the TV, used only in the room
  const tvLight = new THREE.PointLight('#bfe8c4', 0, 0, 1); tvLight.position.set(0, 7, -3)
  const cool = key.color.clone(), warm = new THREE.Color('#ffc98a')
  const morph = buildMorph(controller, ps5.children[0], camera)
  objectScene.add(rig, ps5, headset, morph.root, key, tvLight)

  const wallRT = new THREE.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: false })
  const objectRT = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType })
  const post = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    vertexShader: fullscreenVert, fragmentShader: compositeFrag, depthTest: false, depthWrite: false,
    uniforms: {
      tWall: { value: wallRT.texture }, tObject: { value: objectRT.texture }, tInk: { value: null }, tVel: { value: null },
      uRes: { value: new THREE.Vector2() }, uClick: { value: new THREE.Vector2(.5, .5) }, uInk: { value: raw(INK) },
      uTime: { value: 0 }, uReveal: { value: 0 }, uBurst: { value: 0 }, uGlitch: { value: 0 },
    },
  }))
  post.frustumCulled = false
  const postScene = new THREE.Scene().add(post), flat = new THREE.Camera()
  const U = post.material.uniforms, T = title.material.uniforms

  // ---------- layout ----------
  const ABOUT = .5 // height of the paragraph band, in screens; matches #about in style.css
  const TRAVEL = 1 + ABOUT // screens of scroll until the product grid fills the view
  const ROOM = TRAVEL + 1 // and until the living room does
  const credit = document.querySelector('#room a')
  const END = ROOM + 1, GAP = END + STAGES, LAST = GAP + 4 // the room starts to leave, the four senses are over, and the console is finished
  const SHELF = LAST + 1 // the console stands among the other products
  const FOOT = SHELF + 1 // and the footer, the end of the page
  const sense = new Sense({ scene: objectScene, camera, controller, calm, go: (i) => scrollTo({ top: (END + 1 + i) * view.h, behavior: calm ? 'auto' : 'smooth' }) })
  const paper = raw(PAPER), night = raw('#010a30'), ink = raw(INK), neon = raw('#0657da')
  const view = { w: 1, h: 1, titleY: 0, rigY: 0, scale: 1, H: 1, h0: 1, w0: 1, slots: [], shelf: [] }
  let stacked = null, gadgets = []
  // ---------- one product up close ----------
  // t runs in seconds: the product flies out first, then the blocks, then the words
  const opened = { i: -1, on: false, t: 0, ready: false, focus: -1 }, OPEN_FOR = 2.3
  const articles = [...document.querySelectorAll('#shelf article')], closer = document.querySelector('#close')
  function paintDetail() {
    const { w, h } = view, m = detail.material.uniforms, set = buildDetail(articles[opened.i], w, h, Math.min(renderer.getPixelRatio(), renderer.capabilities.maxTextureSize / Math.max(w, h)), stacked)
    m.tMap.value?.dispose(); if (detail.geometry !== title.geometry) detail.geometry.dispose()
    m.tMap.value = set.map; detail.geometry = set.geo; m.uAspect.value = w / h
    detail.scale.set(view.H * camera.aspect, view.H, 1); detail.position.z = -5
  }
  function openProduct(i, keys = false) {
    if (opened.i >= 0 || (i && !gadgets[i - 1])) return
    Object.assign(opened, { i, keys, on: true, t: 0, ready: false }); paintDetail()
    if (Math.abs(scrollY / view.h - SHELF) > .01) scrollTo({ top: SHELF * view.h, behavior: calm ? 'auto' : 'smooth' })
    document.body.classList.add('detail'); closer.inert = false; if (keys) closer.focus({ preventScroll: true })
  }
  function closeProduct() {
    if (!opened.on) return
    opened.on = false; document.body.classList.remove('detail'); closer.inert = true
    if (opened.keys && scroll > SHELF - .1) articles[opened.i].querySelector('button').focus({ preventScroll: true })
  }
  // the box of the shelf under the pointer, or -1
  const boxAt = (uv) => opened.i >= 0 || scroll < SHELF - .35 ? -1 : view.cells.findIndex((c) => { const x = uv.x * view.w, y = (1 - uv.y) * view.h + (scroll - SHELF) * view.h; return x > c.left && x < c.left + c.cw && y > c.top && y < c.top + c.ch })
  closer.addEventListener('click', closeProduct)
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeProduct() })
  articles.forEach((a, i) => {
    const b = a.querySelector('button')
    b.addEventListener('click', () => openProduct(i, true))
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) { opened.focus = i; scrollTo({ top: SHELF * view.h }) } }); b.addEventListener('blur', () => { opened.focus = -1 })
  })
  function resize() {
    // as tall as the largest viewport, so a collapsing mobile address bar doesn't resize it
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h || (w === view.w && h === view.h && renderer.getPixelRatio() === Math.min(devicePixelRatio, 2))) return
    view.w = w; view.h = h
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    const res = renderer.getDrawingBufferSize(new THREE.Vector2())
    wallRT.setSize(res.x, res.y); objectRT.setSize(res.x, res.y)
    U.uRes.value.copy(res); T.uRes.value.copy(res)
    fluid.resize(w, h)
    camera.aspect = w / h; camera.updateProjectionMatrix()

    const portrait = w / h < 0.95
    const brand = BACKDROP === 'playstation'
    if (portrait !== stacked || brand) {
      stacked = portrait
      T.tMap.value?.dispose()
      const max = Math.min(4096, renderer.capabilities.maxTextureSize)
      const t = brand ? paintBranding(w / h, Math.min(res.y, max, max * h / w)) : paintTitle(stacked, max)
      T.tMap.value = t.map; T.uAspect.value = title.userData.aspect = t.aspect
    }
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    title.position.z = -5
    const H = 2 * half * (camera.position.z + 5), W = H * camera.aspect
    const tw = brand ? W : Math.min(W * (stacked ? .98 : .93), H * (stacked ? 9 : 2.6))
    title.scale.set(tw, tw / title.userData.aspect, 1)
    view.titleY = brand ? 0 : stacked ? H * .2 : H * .285
    const h0 = 2 * half * camera.position.z, w0 = h0 * camera.aspect
    Object.assign(view, { H, h0, w0 })
    const ratio = Math.min(renderer.getPixelRatio(), renderer.capabilities.maxTextureSize / Math.max(w, h))
    const set = buildAbout(w, h * ABOUT, ratio, stacked)
    if (about.geometry !== title.geometry) about.geometry.dispose()
    about.geometry = set.geo; about.material.uniforms.uTall.value = ABOUT
    for (const [m, map, tall] of [[about, set.map, ABOUT], [grid, paintProducts(w, h, ratio, stacked), 1], [roomText, paintRoom(w, h, ratio, stacked), 1], [morphText, paintRoom(w, h, ratio, stacked, '#morph'), 1], [shelf, paintShelf(w, h, ratio, stacked), 1]]) {
      m.material.uniforms.tMap.value?.dispose(); m.material.uniforms.tMap.value = map
      m.material.uniforms.uAspect.value = w / (h * tall)
      m.scale.set(W, H * tall, 1); m.position.z = -5
    }
    room.scale.set(W, H, 1); room.position.z = -5
    room.material.uniforms.uTall.value = stacked ? 1 : 0
    // product slots in world units, relative to the centre of a screen showing the grid
    const u = h0 / h
    const world = (s) => ({ x: (s.x - w / 2) * u, y: (h / 2 - s.y) * u, w: s.w * u, h: s.h * u })
    view.slots = productSlots(w, h, stacked).map(world); view.shelf = shelfSlots(w, h, stacked).map(world)
    view.cells = shelfSlots(w, h, stacked)
    // where an opened product stands: left half, or the top on tall screens
    view.stage = stacked ? { x: 0, y: h0 * .185, w: w0 * .84, h: h0 * .3 } : { x: -w0 * .225, y: -h0 * .02, w: w0 * .44, h: h0 * .72 }
    if (opened.i >= 0) paintDetail()
    // footer: the words, the name along the bottom, and the controller beside them
    const area = stacked ? { x: 22, width: w - 44, top: h * .095, room: h * .2, big: 58 } : { x: w * .06, width: w * .42, top: h * .105, room: h * .295, big: Math.min(132, w * .085) }
    const say = buildDetail(document.querySelector('#dev .words'), w, h, ratio, stacked, area), D = dev.material.uniforms, N = sign.material.uniforms
    D.tMap.value?.dispose(); if (dev.geometry !== title.geometry) dev.geometry.dispose()
    D.tMap.value = say.map; dev.geometry = say.geo; D.uAspect.value = w / h; dev.scale.set(W, H, 1); dev.position.z = sign.position.z = -5
    if (!N.tMap.value) { const t = paintTitle(false, Math.min(4096, renderer.capabilities.maxTextureSize)); N.tMap.value = t.map; N.uAspect.value = t.aspect }
    const sw = stacked ? W * .9 : Math.min(W * .88, H * .27 * N.uAspect.value), sh = sw / N.uAspect.value
    sign.scale.set(sw, sh, 1); view.signX = stacked ? 0 : -W * .44 + sw / 2; view.signY = H * (.5 - (stacked ? .915 : .945)) + sh / 2
    view.pad = stacked ? { x: 0, y: h0 * .075, w: Math.min(w0 * .78, h0 * .34) } : { x: w0 * .25, y: h0 * .13, w: Math.min(w0 * .4, h0 * .7) }
    view.scale = Math.min(w0 * (stacked ? .84 : BACKDROP !== 'none' ? .47 : .54), h0 * (BACKDROP !== 'none' ? .9 : 1.02)) / 10.6
    view.rigY = { playstation: stacked ? -h0 * .06 : -h0 * .1, name: stacked ? -h0 * .13 : -h0 * .11, none: h0 * .015 }[BACKDROP]
  }
  resize()
  addEventListener('resize', resize)

  // ---------- input ----------
  const mouse = { uv: new THREE.Vector2(.5, .5), last: new THREE.Vector2(.5, .5), seen: false, t: 0 }
  const look = new THREE.Vector2(), aim = new THREE.Vector2()
  const newSpin = () => ({ x: 0, y: 0, vx: 0, vy: 0, drag: false })
  const spin = newSpin(), spins = new Map([[rig, spin], [ps5, newSpin()], [headset, newSpin()], [morph.root, spin]])
  let held = null
  const ray = new THREE.Raycaster()
  let burst = 0

  const toUv = (e, v) => v.set(e.clientX / view.w, 1 - e.clientY / view.h)
  const hit = (uv) => { ray.setFromCamera(new THREE.Vector2(uv.x * 2 - 1, uv.y * 2 - 1), camera); return ray.intersectObjects([...spins.keys()].filter((o) => o.visible), true)[0] }

  const onMove = (e) => {
    toUv(e, mouse.uv)
    if (!mouse.seen) { mouse.last.copy(mouse.uv); mouse.seen = true }
    aim.set(mouse.uv.x * 2 - 1, mouse.uv.y * 2 - 1)
    if (controls) { controls.mouse = toGlass(e); controls.source = 'keyboard' }
    if (footer.live) footer.point(hit(mouse.uv)?.object.userData.press?.name)
    if (held) { held.vy = e.movementX * .42; held.vx = e.movementY * .42 }
  }
  // The footer's links are the controller's buttons: pointing at a link presses the
  // button, and pressing the button in 3D follows the link.
  const footer = {
    root: document.querySelector('#dev'), live: false, t: 0, hot: '', over: '',
    links: new Map([...document.querySelectorAll('#dev [data-press]')].map((a) => [a.dataset.press, a])),
    point(name) { this.over = this.links.has(name) ? name : ''; for (const [n, a] of this.links) a.classList.toggle('on', n === this.over) },
  }
  const splash = (name) => {
    const cap = padCap(name)
    if (!cap || calm) return
    const at = cap.getWorldPosition(new THREE.Vector3()).project(camera), uv = new THREE.Vector2(at.x / 2 + .5, at.y / 2 + .5)
    for (let i = 0; i < 5; i++) { const d = new THREE.Vector2(Math.cos(i * 1.257 + .5), Math.sin(i * 1.257 + .5)); fluid.splat(uv, uv.clone().addScaledVector(d, .03), d.multiplyScalar(.9), .2, .02) }
  }
  for (const [name, a] of footer.links) {
    const on = () => { if (footer.hot !== name) { footer.hot = name; splash(name) } }, off = () => { if (footer.hot === name) footer.hot = '' }
    a.addEventListener('pointerenter', on); a.addEventListener('focus', on); a.addEventListener('pointerleave', off); a.addEventListener('blur', off)
  }
  // The same buttons on a real controller open the links. Only a fresh press counts, so a
  // button still held from the screen before does nothing. A browser that blocks the new
  // tab gets the page in this one.
  const wasDown = new Set(); let opening = 0
  function padLinks() {
    const down = sense.hand.down
    for (const [name, a] of footer.links) {
      a.classList.toggle('pad', footer.live && down.has(name))
      if (!footer.live || footer.t < 1 || opening || !down.has(name) || wasDown.has(name)) continue
      splash(name)
      opening = setTimeout(() => { opening = 0; const tab = open(a.href, '_blank'); if (tab) tab.opener = null; else location.href = a.href }, 260) // see it press first
    }
    wasDown.clear(); for (const n of down) wasDown.add(n)
  }
  function padCap(name) { let m = null; controller.root.traverse((o) => { if (!m && o.userData.press?.name === name) m = o }); return m }
  document.querySelector('#top').addEventListener('click', () => scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }))
  // a click, not a drag: open that product, or close it by clicking beside it
  const tap = { x: 0, y: 0, at: 0, off: true }
  canvas.addEventListener('pointerup', (e) => {
    if (tap.off || controls?.active || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8 || performance.now() - tap.at > 500) return
    tap.off = true; toUv(e, mouse.uv)
    if (opened.on) { if (opened.t > .5 && !hit(mouse.uv)) closeProduct() }
    else if (footer.live) footer.links.get(hit(mouse.uv)?.object.userData.press?.name)?.click()
    else { const i = boxAt(mouse.uv); if (i >= 0) openProduct(i) }
  })
  const onDown = (e) => {
    Object.assign(tap, { x: e.clientX, y: e.clientY, at: performance.now(), off: e.button !== 0 })
    toUv(e, mouse.uv); mouse.last.copy(mouse.uv); mouse.seen = true
    if (sense.down(mouse.uv, e.pointerType === 'touch', e)) { if (e.target === canvas) canvas.setPointerCapture(e.pointerId); return }
    const h = hit(mouse.uv)
    if (controls?.active) { // in the game: left shoots, right passes, and the 3D buttons work too
      const name = h?.object.userData.press?.name ?? (e.button === 2 ? 'cross' : 'circle')
      if (h?.object.userData.press) h.object.userData.press.held = true
      controls.mouse = toGlass(e); controls.source = 'keyboard'
      clicked = name; match.clicked = true; match.press(name)
      canvas.setPointerCapture(e.pointerId); return
    }
    U.uClick.value.copy(mouse.uv)
    if (!calm) burst = 1e-3
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + .4
      fluid.splat(mouse.uv, mouse.uv.clone().add(new THREE.Vector2(Math.cos(a) / camera.aspect, Math.sin(a)).multiplyScalar(.05)), new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(.95), .25, .028)
    }
    if (h) {
      const p = h.object.userData.press
      if (p) { p.held = true; if (match && atTv()) match.press(p.name) }
      else {
        let o = h.object
        while (!spins.has(o)) o = o.parent
        held = spins.get(o); held.drag = true; canvas.classList.add('dragging')
      }
      if (e.target === canvas) canvas.setPointerCapture(e.pointerId)
    } else if (onGlass(e)) match ? startGame() : tv.toggleSound()
  }
  // on a Mac in Safari the pointer rests on an invisible switch in the senses (haptics.js)
  for (const el of [canvas, sense.haptics.lever]) { el?.addEventListener('pointermove', onMove); el?.addEventListener('pointerdown', onDown) }
  canvas.addEventListener('touchmove', (e) => { if (sense.grab && e.cancelable) e.preventDefault() }, { passive: false })
  canvas.addEventListener('contextmenu', (e) => { if (controls?.active) e.preventDefault() })
  const glass = { x: 0, y: 0, w: 0, h: 0 } // the TV on screen, in CSS pixels
  const atTv = () => scroll > ROOM - .3 && scroll < END + .3
  const onGlass = (e) => atTv() && Math.abs(e.clientX - glass.x) < glass.w / 2 && Math.abs(e.clientY - glass.y) < glass.h / 2
  const toGlass = (e) => new THREE.Vector2(THREE.MathUtils.clamp((e.clientX - glass.x) / glass.w * 2, -1.1, 1.1), THREE.MathUtils.clamp(-(e.clientY - glass.y) / glass.h * 2, -1.1, 1.1))

  // ---------- the game ----------
  let clicked = ''
  const sound = match && new Sound(), howto = match && new HowTo(() => startGame())
  const controls = match && new Controls({
    ready: atTv, start: () => startGame(), stop: () => stopGame(),
    press: (name) => { match.clicked = false; match.press(name) }, lift: (name) => match.lift(name),
    over: () => match.ended, again: () => match.press('cross'),
    pad: (name, run) => howto.show(name, run),
  })
  function startGame() {
    if (controls.active) return
    controls.active = true; try { sound.start(); sound.ui() } catch (e) { console.warn('No sound:', e); sound.playing = false } match.start(); howto.playing(true); canvas.classList.add('playing')
    document.activeElement?.blur?.()
    scrollTo({ top: END * view.h, behavior: calm ? 'auto' : 'smooth' }); began = time
  }
  function stopGame() {
    if (!controls.active) return
    controls.active = false; sound.ui(false); sound.stop(); match.stop(); howto.playing(false); canvas.classList.remove('playing')
  }
  if (match) {
    match.on = {
      kick: (k) => sound.kick(k), post: () => sound.post(), save: () => sound.save(), whistle: (long) => sound.whistle(long),
      net: () => sound.net(), touch: (k) => sound.touch(k), slide: () => sound.slide(), miss: (team) => sound.miss(team),
      goal: (team) => { sound.goal(team); if (!calm && controls.active) party = 1.2 },
    }
    addEventListener('keydown', (e) => { if (e.code === 'KeyM' && controls.active) sound.toggle() })
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopGame() })
  }
  const toast = document.querySelector('#toast')
  sense.haptics.auto((text) => { if (text) toast.textContent = text; toast.classList.toggle('on', !!text) }, async (open) => {
    const was = controls?.active // the browser's question pauses the match; carry on after it
    try { return await open() } finally { if (was && !controls.active) startGame() }
  })
  const nav = new Nav({
    cta: match ? 'Play now' : 'Watch',
    go(place, product, act) {
      if (controls?.active) stopGame()
      const y = { top: 0, about: ABOUT + .22, products: TRAVEL, play: END, sense: END + 1 + act }[place]
      scrollTo({ top: y * view.h, behavior: calm ? 'auto' : 'smooth' })
      if (place === 'play') return void (match && startGame())
      if (place === 'sense') return
      const s = spins.get({ ps5, pad: rig, headset }[product])
      if (act && !calm) setTimeout(() => { if (act === 'shake') jolt = 1; else { s.vy += { spin: 16, back: 11, tilt: 3 }[act]; s.vx += act === 'tilt' ? 7 : 0 } }, 950)
    },
  })
  let jolt = 0
  let began = 0, party = 0, zoomIn = 0, slowAvg = 1 / 60, slowFor = 0

  const release = (e) => {
    sense.up(e?.pointerId)
    if (clicked) { match.lift(clicked); clicked = '' }
     if (held) held.drag = false; held = null; canvas.classList.remove('dragging'); controller.pressables.forEach((p) => (p.held = false)) }
  addEventListener('pointerup', release)
  addEventListener('pointercancel', release)
  addEventListener('blur', release)
  document.addEventListener('pointerleave', () => { mouse.seen = false; aim.set(0, 0) })

  // ---------- loop ----------
  const ease = (x) => 1 - (1 - x) ** 4
  const clamp01 = (x) => Math.min(1, Math.max(0, x))
  const force = new THREE.Vector2()
  const mix = THREE.MathUtils.lerp, step = THREE.MathUtils.smoothstep
  const trail = { at: new THREE.Vector3(), uv: new THREE.Vector2(), last: new THREE.Vector2() }
  const still = new THREE.Vector2()
  // someone is playing: sticks steer, buttons get tapped, shots rumble
  const play = { stick: new THREE.Vector2(), to: new THREE.Vector2(), turn: 0, press: '', wait: 1, rumble: 0 }
  function autoplay(dt) {
    if ((play.turn -= dt) < 0) { const a = Math.random() * Math.PI * 2; play.to.set(Math.cos(a), Math.sin(a) * .8).multiplyScalar(.5 + Math.random() * .5); play.turn = .35 + Math.random() * 1.1 }
    play.stick.lerp(play.to, 1 - Math.exp(-dt * 7))
    if ((play.wait -= dt) < 0) {
      play.press = play.press ? '' : ['cross', 'cross', 'cross', 'triangle', 'square', 'circle'][Math.floor(Math.random() * 6)]
      play.wait = play.press ? .13 + Math.random() * .12 : .5 + Math.random() * 1.4
      if (play.press === 'circle') play.rumble = .6
    }
    play.rumble = Math.max(0, play.rumble - dt * 1.4)
  }
  let time = 0, prev = 0, scroll = scrollY / view.h

  function frame(now) {
    const dt = Math.min(1 / 30, prev ? (now - prev) / 1000 : 1 / 60)
    if (match && prev && now - prev < 200) { slowAvg += ((now - prev) / 1000 - slowAvg) * .03; slowFor = scroll > ROOM - .5 ? slowFor + dt : 0; if (slowFor > 3 && match.fit(slowAvg)) { slowFor = 0; slowAvg = 1 / 60 } }
    prev = now
    advance(dt)
  }

  function advance(dt) {
    time += dt
    const reveal = calm ? 1 : clamp01((time - .25) / 2.3), enter = calm ? 1 : ease(clamp01((time - .7) / 2.2))

    // liquid follows the pointer
    force.subVectors(mouse.uv, mouse.last); force.x *= camera.aspect
    const speed = force.length() / dt
    if (mouse.seen && speed > .02 && !controls?.active && !(sense.live && sense.stage === 1)) { // the touch pad draws its own light
      const f = force.clone().multiplyScalar(.55 / dt).clampLength(0, 3.5)
      fluid.splat(mouse.last, mouse.uv, f, Math.min(.31, .078 + speed * .078), .019 + Math.min(.015, speed * .0046))
    }
    mouse.last.copy(mouse.uv)
    fluid.step(dt)

    // controller: float, lean to the pointer, spin when dragged, then settle back
    look.lerp(aim, 1 - Math.exp(-dt * 4.5))
    for (const s of new Set(spins.values())) {
      if (!s.drag) { s.vx += (-s.x * 9 - s.vx * 2.6) * dt; s.vy += (-s.y * 9 - s.vy * 2.6) * dt }
      s.x += s.vx * dt; s.y += s.vy * dt
      if (s.drag) { s.vx *= Math.exp(-dt * 14); s.vy *= Math.exp(-dt * 14) }
    }
    const bob = calm ? 0 : 1

    // scroll, eased; everything on the page moves with this one value
    const was = scroll
    scroll += (scrollY / view.h - scroll) * (calm ? 1 : 1 - Math.exp(-dt * 9))
    const p = clamp01(scroll / TRAVEL), land = step(p, 0, 1), past = (scroll - TRAVEL) * view.h0

    // the controller turns and shrinks on its way from the hero to its slot,
    // stepping aside for the paragraph (above it on tall screens)
    const slot = view.slots[1], lean = mix(1, .5, land)
    const aside = step(p, .06, .36) * (1 - step(p, .66, .97)) * (stacked ? 0 : view.w0 * .3)
    const above = stacked ? step(p, 0, .5) * (1 - step(p, .7, 1)) * view.h0 * .39 : 0
    rig.position.set(
      mix(0, slot.x, land) + aside + look.x * .35 * lean,
      mix(view.rigY, slot.y, land) + above + (p === 1 ? past : 0) + Math.sin(time * 1.1) * .14 * bob * mix(1, .45, land) - (1 - enter) * 13, 0)
    rig.scale.setScalar(mix(view.scale, Math.min(slot.w / 10.6, slot.h / 7.6), 1 - (1 - p) ** 2.2) * (.6 + .4 * enter))
    rig.rotation.set(
      -.3 - look.y * .38 * lean + spin.x + Math.sin(time * .8) * .03 * bob + (1 - enter) * 1.6 + Math.sin(p * Math.PI) * .35,
      -.24 + look.x * .55 * lean + spin.y + Math.sin(time * .6) * .05 * bob - (1 - enter) * 5 + (calm ? 0 : land * Math.PI * 2),
      .1 - look.x * .06 + Math.sin(time * .7) * .02 * bob - Math.sin(p * Math.PI) * .3,
    )

    // then it leaves the grid and follows you into the room, tipping back into
    // the pose of a pad in your hands
    const q = step(clamp01(scroll - TRAVEL), 0, 1), dolly = step(clamp01(scroll - ROOM), 0, 1), leave = step(clamp01(scroll - END), 0, 1), inRoom = q > .5 && leave < .2
    if (controls) {
      controls.poll()
      if (controls.active && (scroll < ROOM + .55 || scroll > END + .4) && time - began > 1.6) stopGame()
      zoomIn += ((controls.active ? 1 : 0) - zoomIn) * (calm ? 1 : 1 - Math.exp(-dt * 4.5)); if (zoomIn < .001) zoomIn = 0
      if (scroll > TRAVEL + .3) sound.prepare()
      howto.card(scroll > ROOM + .45 && scroll < END + .1 && !controls.active)
    }
    const pilot = match ? match.stick : play.stick, buzz = match ? match.rumble : play.rumble, zi = step(zoomIn, 0, 1)
    if (q > 0) {
      const size = stacked ? view.w0 * .72 : Math.min(view.w0 * .28, view.h0 * .5), shake = calm ? 0 : buzz * .06 * (1 - leave)
      rig.position.x = mix(rig.position.x, look.x * .2, q) + Math.sin(time * 71) * shake
      rig.position.y = mix(slot.y, -view.h0 * mix(stacked ? .26 : .27, stacked ? .3 : .415, zi), q) + Math.sin(time * 1.1) * .07 * bob + Math.cos(time * 83) * shake
      rig.scale.setScalar(mix(Math.min(slot.w / 10.6, slot.h / 7.6), size / 10.6 * (1 + dolly * .1) * mix(1, stacked ? .8 : .56, zi), q))
      rig.rotation.x += -.5 * q + (calm ? 0 : Math.sin(q * Math.PI) * .5)
      rig.rotation.y += .24 * q + (calm ? 0 : q * Math.PI * 2) + pilot.x * .09 * q
      rig.rotation.z += -.1 * q - pilot.x * .05 * q
    }
    // past the TV it rises to the middle, turns once and becomes the console
    const change = clamp01((scroll - GAP - .75) / (LAST - GAP - 1.05))
    if (leave > 0) {
      const P = rig.position, r = rig.rotation
      const beside = stacked ? 0 : view.w0 * .11 * (1 - step(scroll, GAP + 1.3, GAP + 1.85)) * step(scroll, GAP, GAP + .8) // clear of the words
      P.x = mix(P.x, look.x * .25 + beside, leave); P.y = mix(P.y, (stacked ? -.06 : -.01) * view.h0 + Math.sin(time * 1.1) * .1 * bob, leave)
      const open = step(change, .22, .5) * (1 - step(change, .72, .98)) // stands back while it is in pieces
      rig.scale.setScalar(mix(rig.scale.x, Math.min(view.h0 * .74 / 10.6, view.w0 * .8 / 10.6) * mix(1, stacked ? .6 : .82, open), leave))
      r.x = mix(r.x, .06 + open * .1 - look.y * .2 + spin.x, leave); r.z = mix(r.z, 0, leave)
      r.y = mix(r.y, Math.PI * 4 + look.x * .35 + spin.y, leave) - .5 * step(change, 0, .16) + 1.28 * step(change, .24, .55) - .16 * step(change, .8, 1)
    }
    const wide = step(scroll, END + .36, END + .82) * (1 - step(scroll, GAP + .12, GAP + .6))
    sense.size = { w0: view.w0, h0: view.h0, stacked }; sense.dust.material.uniforms.uPx.value = renderer.domElement.height / 100
    sense.update(dt, time, wide, clamp01((scroll - END - 1) / (STAGES - 1)) * (STAGES - 1), { uv: mouse.uv, look, mouse: mouse.seen }, spin, rig, !!controls?.active)
    // lights out while the effects are on
    const dark = scroll < END ? 0 : 1 - step(scroll, GAP + .15, GAP + .75)
    wall.material.uniforms.uPaper.value.lerpColors(paper, night, dark); wall.material.uniforms.uInk.value.lerpColors(ink, neon, dark)
    { const u = wall.material.uniforms; u.uField.value = dark; u.uTime.value = calm ? 0 : time; if (dark > 0) { u.uRes.value.copy(title.material.uniforms.uRes.value); sense.backdrop(u, camera, dt) } }
    // then it shrinks into the first box of the shelf
    const stand = step(clamp01(scroll - LAST), 0, 1)
    if (stand > 0) {
      const s = view.shelf[0], P = rig.position
      P.x = mix(P.x, s.x, stand); P.y = mix(P.y, s.y + Math.sin(time * .9) * .05 * bob, stand) + Math.max(0, scroll - SHELF) * view.h0; rig.rotation.y += calm ? 0 : stand * Math.PI * 2
      rig.scale.setScalar(mix(rig.scale.x, Math.min(s.h / 10.6, s.w / 8), stand))
    }
    // a product was clicked: it turns once on its way out, the others drop back
    if (opened.i >= 0) {
      opened.t = calm ? (opened.on ? OPEN_FOR : 0) : Math.min(OPEN_FOR, Math.max(0, opened.t + (opened.on ? dt : -dt * 1.8)))
      if (Math.abs(scroll - SHELF) < .02) opened.ready = true
      if (opened.on && opened.ready && Math.abs(scroll - SHELF) > .12) closeProduct()
      if (!opened.on && opened.t === 0) opened.i = -1
    }
    const out = step(opened.t, 0, 1.25), gone = step(opened.t, 0, .7), rise = (scroll - SHELF) * view.h0, S = view.stage
    const show = (o, i, wide, tall) => {
      if (opened.i < 0) return
      if (i !== opened.i) { o.scale.multiplyScalar(Math.max(.001, 1 - gone)); o.rotation.y -= gone * 1.6 * bob; return }
      const P = o.position
      P.set(mix(P.x, S.x, out), mix(P.y, S.y + rise + Math.sin(time * .9) * .08 * bob, out), Math.sin(out * Math.PI) * 4 * bob)
      o.scale.setScalar(mix(o.scale.x, Math.min(S.w / wide, S.h / tall), out)); o.rotation.y += out * Math.PI * 2 * bob
    }
    if (stand > 0) show(rig, 0, 8, 10.6)
    shelf.material.uniforms.uHide.value = gone
    detail.visible = opened.i >= 0 && opened.t > .5
    detail.material.uniforms.uEnter.value = (opened.t - .6) * .9; detail.material.uniforms.uScroll.value = calm ? 9 : (opened.t - .95) * .9
    canvas.classList.toggle('point', mouse.seen && !held && (footer.live ? !!footer.over : boxAt(mouse.uv) >= 0))
    tickGadgets(calm ? 0 : time)
    gadgets.forEach((o, i) => {
      const s = view.shelf[i + 1], turn = spins.get(o.group), [rx, ry, rz] = o.spec.turn, up = (scroll - SHELF) * view.h0, come = calm ? 0 : 1 - step(scroll, LAST + .25 + i * .06, LAST + .7 + i * .06)
      o.group.visible = scroll > LAST + .02 && scroll < FOOT && (opened.i < 0 || opened.i === i + 1 || gone < .99)
      const over = opened.i < 0 && opened.focus === i + 1 || opened.i < 0 && mouse.seen && scroll > SHELF - .1 && Math.abs((mouse.uv.x - .5) * view.w0 - s.x) < s.w * .6 && Math.abs((mouse.uv.y - .5) * view.h0 - s.y) < s.h * .65
      o.near += ((over ? 1 : 0) - o.near) * (1 - Math.exp(-dt * 7))
      o.group.position.set(s.x, s.y + up + Math.sin(time * .9 + i * 1.3) * .05 * bob, 0)
      o.group.scale.setScalar(Math.min(s.w / o.w, s.h / o.h) * o.spec.size * (1 - come * .35) * (1 + o.near * .08))
      o.group.rotation.set(rx - look.y * (.1 + o.near * .3) + turn.x, ry + look.x * (.15 + o.near * .45) + turn.y + Math.sin(time * .5 + i * 2) * .07 * bob + come * (i % 2 ? 2.8 : -2.8), rz)
      show(o.group, i + 1, o.w, o.h)
    })
    morph.root.visible = change > 0 && scroll < FOOT - .02 && (opened.i <= 0 || gone < .99); rig.visible = change <= 0
    if (change > 0) {
      morph.root.position.copy(rig.position); morph.root.rotation.copy(rig.rotation); morph.root.scale.copy(rig.scale)
      morph.update(change, time, calm)
    }
    // the controller comes back for the footer
    const foot = step(scroll, SHELF + .15, FOOT - .02)
    if (scroll > SHELF + .1) {
      const A = view.pad
      rig.visible = true; rig.scale.setScalar(A.w / 10.6)
      rig.position.set(A.x + look.x * .2, A.y + (scroll - FOOT) * view.h0 + Math.sin(time * 1.1) * .12 * bob, 0)
      rig.rotation.set(-.12 - look.y * .3 + spin.x, -.32 + look.x * .4 + spin.y - (1 - foot) * Math.PI * 2 * bob, .1 - look.x * .05 + Math.sin(time * .7) * .02 * bob)
    }
    const live = scroll > FOOT - .4 && reveal > .8
    if (live !== footer.live) { footer.live = live; footer.root.classList.toggle('on', live); footer.root.inert = !live; if (!live) { footer.hot = ''; footer.point('') } }
    footer.t = calm ? (live ? 9 : 0) : Math.min(2.2, Math.max(0, footer.t + (live ? dt : -dt * 2)))
    padLinks()
    dev.visible = sign.visible = scroll > SHELF + .02
    dev.material.uniforms.uEnter.value = footer.t * .9; dev.material.uniforms.uScroll.value = (footer.t - .35) * .9
    sign.material.uniforms.uHide.value = calm ? 0 : 1 - step(scroll, FOOT - .5, FOOT - .03)
    for (const b of controller.pressables) b.auto = live ? b.name === (footer.hot || footer.over) || sense.hand.down.has(b.name) : inRoom && (match ? match.down[b.name] > 0 || controls.active && (controls.isDown(b.name) || clicked === b.name) : play.press === b.name) || sense.hand.down.has(b.name)

    if (jolt > 0) { jolt = Math.max(0, jolt - dt * .8); rig.position.x += Math.sin(time * 75) * .07 * jolt; rig.position.y += Math.cos(time * 87) * .06 * jolt }
    nav.hide(!!controls?.active || reveal < .75)

    // its neighbours arrive with the grid and turn to face you
    for (const [o, i, tall, rx, ry] of [[ps5, 0, 10.6, .06, .62], [headset, 2, 10.4, .1, -.55]]) {
      const s = view.slots[i], turn = spins.get(o), come = calm ? 0 : 1 - step(p, .5, 1)
      o.visible = p > .3 && q < 1
      o.position.set(s.x, s.y + past + Math.sin(time * .9 + i) * .08 * bob, 0)
      o.scale.setScalar(Math.min(s.h / tall, s.w / (i ? 10.5 : 8)) * (1 - come * .25))
      o.rotation.set(rx - look.y * .2 + turn.x, ry + look.x * .35 + turn.y + Math.sin(time * .5 + i) * .12 * bob + come * (i ? -2.6 : 2.6), 0)
    }

    // the moving controller drags liquid behind it
    trail.at.copy(rig.position).project(camera)
    trail.uv.set(trail.at.x / 2 + .5, trail.at.y / 2 + .5)
    if (!calm && enter > .9 && Math.abs(scroll - was) > .0012 && trail.uv.distanceTo(trail.last) < .3) {
      force.subVectors(trail.uv, trail.last); force.x *= camera.aspect; force.y += (scroll - was) * 1.2
      fluid.splat(trail.last, trail.uv, force.multiplyScalar(.5 / dt).clampLength(0, 1.9), .08, .038 * mix(1, .6, land))
    }
    trail.last.copy(trail.uv)

    // hero lettering, paragraph and grid are one tall page behind the objects
    const { H } = view
    for (const [m, y] of [[title, scroll > END ? -LAST * H : view.titleY], [morphText, -(GAP + 1) * H], [shelf, -SHELF * H], [detail, -SHELF * H], [dev, -FOOT * H], [sign, view.signY - FOOT * H], [about, -(.5 + ABOUT / 2) * H], [grid, -TRAVEL * H]]) {
      m.position.x = -look.x * .3 + (m === sign ? view.signX : 0); m.position.y = y + scroll * H - look.y * .2
      m.rotation.set(look.y * (m === title ? .1 : .03), -look.x * (m === title ? .13 : .03), 0)
    }
    // the blocks over the paragraph follow the scroll
    about.material.uniforms.uScroll.value = calm ? 9 : scroll

    // the room slides in, holds, and the camera moves towards the TV
    if (tv) { if (scroll > ABOUT) tv.load(); tv.play(scroll > TRAVEL + .15 && scroll < END + .8); if (inRoom) autoplay(dt) }
    credit?.classList.toggle('gone', scroll > END + .04)
    room.visible = scroll > TRAVEL && scroll < END + .86; roomText.visible = room.visible && dolly > 0 && zi < .5; morphText.visible = scroll > GAP && scroll < GAP + 2; grid.visible = scroll < ROOM
    if (room.visible) {
      const R = room.material.uniforms, cover = Math.min(1, camera.aspect / (PHOTO.w / PHOTO.h)), tallFit = Math.min(1, (PHOTO.w / PHOTO.h) / camera.aspect)
      const f = R.uFocus.value
      const full = Math.min(.9 / (TV.z - TV.x) * cover, (stacked ? .9 : .76) / (TV.w - TV.y) * tallFit), zoom = mix(mix(1, stacked ? 1.12 : 1.7, dolly), full, zi * dolly) * (1 + leave * .25)
      room.position.set(0, Math.min(0, scroll - ROOM) * H, -5) // it slides in, but melts out
      R.uLeave.value = clamp01((scroll - END - .06) / .72); if (R.uLeave.value > 0) { const c = trail.at.copy(rig.position).project(camera); R.uFrom.value.set(c.x / 2 + .5, c.y / 2 + .5) }
      R.uSpan.value.set(cover / zoom, tallFit / zoom)
      R.uAt.value.set(mix(.5 + (f.x - .5) / cover, .5, dolly), mix(.5 + (f.y - .5) / tallFit, mix(stacked ? .58 : .66, stacked ? .6 : .585, zi), dolly))
      R.uLook.value.copy(look).multiplyScalar(1 - zi); R.uOn.value += (((match || tv.playing) && scroll > ROOM - .35 ? 1 : 0) - R.uOn.value) * (1 - Math.exp(-dt * 5)); R.uShade.value = dolly * (1 - zi)
      roomText.position.set(-look.x * .15, (dolly - 1) * H * .5, -5); roomText.material.uniforms.uHide.value = step(scroll, END, END + .16)
      const at = R.uAt.value, span = R.uSpan.value
      glass.x = (at.x + (f.x - R.uLook.value.x * .003 - f.x) / span.x) * view.w
      glass.y = (1 - at.y - (-R.uLook.value.y * .0018) / span.y - room.position.y / H) * view.h
      glass.w = (TV.z - TV.x) / span.x * view.w; glass.h = (TV.w - TV.y) / span.y * view.h
      if (tv) tv.place(glass.x, glass.y, glass.w, glass.h)
      else if (scroll > ROOM - .6 && scroll < END + .95) {
        match.keys = howto.keys(controls.source === 'gamepad' ? controls.name : null)
        match.step(dt, controls.active ? controls.input : null); match.render(dt)
        sound.tick(dt, match.goalFlash > 0 ? .3 : (match.shot ? .75 : 0) + clamp01((Math.abs(match.ball.x) - 18) / 34) * (match.owner?.team === (match.ball.x > 0 ? 0 : 1) ? .8 : .3), match.ball.x / 52)
        R.uWipe.value = match.wipe; R.uPlay.value = zi; controls.buzz(match.rumble); if (controls.source === 'gamepad' && controls.active) sense.haptics.play(clamp01(match.rumble), clamp01(match.rumble * .7))
        if (party > 0) { // liquid bursts out from behind the TV on a goal
          party -= dt
          const a = Math.random() * Math.PI * 2, at = new THREE.Vector2((glass.x + Math.cos(a) * glass.w * .5) / view.w, 1 - (glass.y - Math.sin(a) * glass.h * .5) / view.h)
          fluid.splat(at, at.clone().add(new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(.03)), new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(1.6), .25, .03)
        }
      }
      // grass-coloured light with the flicker of a moving picture
      const lit = .3 + .05 * Math.sin(time * 2.3) + .04 * Math.sin(time * 5.1 + 1)
      R.uGlow.value.setRGB(lit * .8, lit * 1.12, lit * .85, THREE.LinearSRGBColorSpace)
    }
    objectScene.environmentIntensity = mix(.9, .5, q * (1 - leave))
    key.color.lerpColors(cool, warm, q * (1 - leave)); key.intensity = mix(1.1, 1.5, q * (1 - leave)); tvLight.intensity = 26 * q * (1 - leave) * room.material.uniforms.uOn.value
    controller.update(dt, time, foot > 0 ? look : leave > .2 ? still.set(0, 0) : inRoom ? pilot : look, foot > 0 ? look : leave > .2 ? still : inRoom ? controls?.active ? still.set(controls.rx, controls.ry) : still.set(0, 0) : look, sense.hand)

    if (burst) { burst += dt / 1.1; if (burst >= 1) burst = 0 }
    U.uBurst.value = burst
    U.uGlitch.value = calm ? 0 : Math.max(0, 1 - Math.abs(time - 1.75) / .55) * .55
    U.uReveal.value = reveal
    U.uTime.value = T.uTime.value = time
    wall.material.uniforms.tInk.value = T.tInk.value = U.tInk.value = fluid.ink[0].texture
    T.tVel.value = U.tVel.value = fluid.vel[0].texture
    for (const m of [about, grid, room, roomText, morphText, shelf, detail, sign, dev]) { m.material.uniforms.tInk.value = T.tInk.value; m.material.uniforms.tVel.value = T.tVel.value }

    nav.update(renderer, dt, calm)
    renderer.setRenderTarget(wallRT); renderer.render(wallScene, camera)
    renderer.setRenderTarget(objectRT); renderer.render(objectScene, camera)
    renderer.setRenderTarget(null); renderer.render(postScene, flat)
  }

  // compile everything before the reveal starts so the first frames don't hitch
  await part(renderer.compileAsync(objectScene, camera))
  nav.setup(renderer, objectScene.environment, { ps5: ps5.children[0], pad: controller.root, headset: headset.children[0] })
  view.w = 0; resize()
  match?.render(1 / 60)
  // same for the room: draw it once now instead of on the way down
  room.position.z = roomText.position.z = -5; morph.root.visible = true; morph.update(.5, 0)
  renderer.setRenderTarget(wallRT); renderer.render(wallScene, camera)
  renderer.setRenderTarget(objectRT); renderer.render(objectScene, camera); renderer.setRenderTarget(null)
  await new Promise((r) => setTimeout(r, 300)) // long enough to see the last symbol light up
  load.classList.add('done')
  renderer.setAnimationLoop(frame)

  // the shelf's models arrive quietly in the background
  const shelved = loadGadgets(renderer).then(async (list) => {
    const wait = new THREE.Group().add(...list.map((o) => o.group)); wait.visible = true
    await renderer.compileAsync(wait, camera, objectScene)
    for (const o of list) { objectScene.add(o.group); spins.set(o.group, newSpin()) }
    gadgets = list
  }).catch((e) => console.error('Shelf models did not load:', e))

  // Lets tests step time by hand.
  if (import.meta.env.DEV) window.__k3 = { sense, at: { END, GAP, LAST, SHELF, FOOT }, shelved, footer, opened, openProduct, closeProduct, get gadgets() { return gadgets }, nav, morph, sound, howto, about, tv, match, controls, startGame, stopGame, glass, room, ps5, headset, jump: () => { scroll = scrollY / view.h }, ink: (hex) => [wall.material.uniforms.uInk, U.uInk].forEach((u) => u.value.copy(raw(hex))), renderer, fluid, controller, rig, camera, spin, mouse, aim, advance, pause: () => renderer.setAnimationLoop(null), play: () => { prev = 0; renderer.setAnimationLoop(frame) } }
}
