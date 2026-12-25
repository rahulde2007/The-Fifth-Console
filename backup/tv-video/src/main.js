import * as THREE from 'three'
import { Fluid } from './fluid.js'
import { buildController, buildEnvironment } from './controller.js'
import { paintBranding } from './branding.js'
import { Tv } from './tv.js'
import { buildConsole, buildHeadset } from './products.js'
import { loadFonts, paintAbout, paintProducts, paintRoom, productSlots } from './pages.js'
import { paintTitle } from './title.js'
import { compositeFrag, fullscreenVert, roomFrag, titleFrag, titleVert, wallFrag } from './shaders.js'

const PAPER = '#0657da', INK = '#00d9ff', TEXT = '#ffffff', SHADE = '#04368c'
const BACKDROP = 'playstation' // what sits behind the controller: 'playstation', 'name' or 'none'
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const canvas = document.querySelector('#stage')

start().catch((err) => {
  console.error(err)
  canvas.hidden = true
  document.querySelector('#fallback').hidden = false
})

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' })
  renderer.autoClear = true
  renderer.setClearColor(0x000000, 0)

  const [controller, photo] = await Promise.all([buildController(), new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}room.webp`), loadFonts()])
  const fluid = new Fluid(renderer)

  // Colours in the wall pass are authored in display space, so skip conversion.
  const raw = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace)
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 100)
  camera.position.z = 26

  const quad = new THREE.PlaneGeometry(2, 2)
  const wallScene = new THREE.Scene()
  const wall = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    vertexShader: fullscreenVert, fragmentShader: wallFrag, depthTest: false, depthWrite: false,
    uniforms: { tInk: { value: null }, tVel: { value: null }, uPaper: { value: raw(PAPER) }, uInk: { value: raw(INK) }, uBand: { value: raw(TEXT) }, uEdge: { value: new THREE.Vector2(-1, -1) } },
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
  const about = sheet(PAPER, TEXT), grid = sheet(TEXT, PAPER)
  const tv = new Tv()
  // photo coordinates, measured from the bottom left: the TV's glass
  const PHOTO = { w: 1200, h: 671 }, TV = new THREE.Vector4(477 / PHOTO.w, 1 - 384 / PHOTO.h, 726.5 / PHOTO.w, 1 - 248.3 / PHOTO.h)
  const room = new THREE.Mesh(title.geometry, new THREE.ShaderMaterial({
    vertexShader: titleVert, fragmentShader: roomFrag, depthTest: false, depthWrite: false,
    uniforms: {
      tPhoto: { value: photo }, tInk: { value: null }, tVel: { value: null }, uRes: title.material.uniforms.uRes,
      uFocus: { value: new THREE.Vector2((TV.x + TV.z) / 2, (TV.y + TV.w) / 2) }, uAt: { value: new THREE.Vector2(.5, .5) }, uSpan: { value: new THREE.Vector2(1, 1) },
      uLook: { value: new THREE.Vector2() }, uTv: { value: TV }, uOn: { value: 0 }, uShade: { value: 0 }, uTall: { value: 0 }, uInk: { value: raw(INK) }, uDeep: { value: raw(PAPER) }, uGlow: { value: new THREE.Color() },
    },
  }))
  const roomText = sheet(TEXT, PAPER)
  wallScene.add(wall, title, about, grid, room, roomText)
  ;[wall, title, about, grid, room, roomText].forEach((m, i) => { m.renderOrder = i })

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
  objectScene.add(rig, ps5, headset, key, tvLight)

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
  const view = { w: 1, h: 1, titleY: 0, rigY: 0, scale: 1, H: 1, h0: 1, w0: 1, slots: [] }
  let stacked = null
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
    for (const [m, map, tall] of [[about, paintAbout(w, h * ABOUT, ratio, stacked), ABOUT], [grid, paintProducts(w, h, ratio, stacked), 1], [roomText, paintRoom(w, h, ratio, stacked), 1]]) {
      m.material.uniforms.tMap.value?.dispose(); m.material.uniforms.tMap.value = map
      m.material.uniforms.uAspect.value = w / (h * tall)
      m.scale.set(W, H * tall, 1); m.position.z = -5
    }
    room.scale.set(W, H, 1); room.position.z = -5
    room.material.uniforms.uTall.value = stacked ? 1 : 0
    // product slots in world units, relative to the centre of a screen showing the grid
    const u = h0 / h
    view.slots = productSlots(w, h, stacked).map((s) => ({ x: (s.x - w / 2) * u, y: (h / 2 - s.y) * u, w: s.w * u, h: s.h * u }))
    view.scale = Math.min(w0 * (stacked ? .84 : BACKDROP !== 'none' ? .47 : .54), h0 * (BACKDROP !== 'none' ? .9 : 1.02)) / 10.6
    view.rigY = { playstation: stacked ? -h0 * .06 : -h0 * .1, name: stacked ? -h0 * .13 : -h0 * .11, none: h0 * .015 }[BACKDROP]
  }
  resize()
  addEventListener('resize', resize)

  // ---------- input ----------
  const mouse = { uv: new THREE.Vector2(.5, .5), last: new THREE.Vector2(.5, .5), seen: false, t: 0 }
  const look = new THREE.Vector2(), aim = new THREE.Vector2()
  const newSpin = () => ({ x: 0, y: 0, vx: 0, vy: 0, drag: false })
  const spin = newSpin(), spins = new Map([[rig, spin], [ps5, newSpin()], [headset, newSpin()]])
  let held = null
  const ray = new THREE.Raycaster()
  let burst = 0

  const toUv = (e, v) => v.set(e.clientX / view.w, 1 - e.clientY / view.h)
  const hit = (uv) => { ray.setFromCamera(new THREE.Vector2(uv.x * 2 - 1, uv.y * 2 - 1), camera); return ray.intersectObjects([...spins.keys()].filter((o) => o.visible), true)[0] }

  canvas.addEventListener('pointermove', (e) => {
    toUv(e, mouse.uv)
    if (!mouse.seen) { mouse.last.copy(mouse.uv); mouse.seen = true }
    aim.set(mouse.uv.x * 2 - 1, mouse.uv.y * 2 - 1)
    if (held) { held.vy = e.movementX * .42; held.vx = e.movementY * .42 }
  })
  canvas.addEventListener('pointerdown', (e) => {
    toUv(e, mouse.uv); mouse.last.copy(mouse.uv); mouse.seen = true
    const h = hit(mouse.uv)
    U.uClick.value.copy(mouse.uv)
    if (!calm) burst = 1e-3
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + .4
      fluid.splat(mouse.uv, mouse.uv.clone().add(new THREE.Vector2(Math.cos(a) / camera.aspect, Math.sin(a)).multiplyScalar(.05)), new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(1.1), .3, .035)
    }
    if (h) {
      const p = h.object.userData.press
      if (p) p.held = true
      else {
        let o = h.object
        while (!spins.has(o)) o = o.parent
        held = spins.get(o); held.drag = true; canvas.classList.add('dragging')
      }
      canvas.setPointerCapture(e.pointerId)
    } else if (onGlass(e)) tv.toggleSound()
  })
  const glass = { x: 0, y: 0, w: 0, h: 0 } // the TV on screen, in CSS pixels
  const onGlass = (e) => scroll > ROOM - .3 && Math.abs(e.clientX - glass.x) < glass.w / 2 && Math.abs(e.clientY - glass.y) < glass.h / 2
  const release = () => { if (held) held.drag = false; held = null; canvas.classList.remove('dragging'); controller.pressables.forEach((p) => (p.held = false)) }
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
    prev = now
    advance(dt)
  }

  function advance(dt) {
    time += dt
    const reveal = calm ? 1 : clamp01((time - .25) / 2.3), enter = calm ? 1 : ease(clamp01((time - .7) / 2.2))

    // liquid follows the pointer
    force.subVectors(mouse.uv, mouse.last); force.x *= camera.aspect
    const speed = force.length() / dt
    if (mouse.seen && speed > .02) {
      const f = force.clone().multiplyScalar(.55 / dt).clampLength(0, 3.5)
      fluid.splat(mouse.last, mouse.uv, f, Math.min(.4, .1 + speed * .1), .024 + Math.min(.02, speed * .006))
    }
    mouse.last.copy(mouse.uv)
    fluid.step(dt)

    // controller: float, lean to the pointer, spin when dragged, then settle back
    look.lerp(aim, 1 - Math.exp(-dt * 4.5))
    for (const s of spins.values()) {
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
    const q = step(clamp01(scroll - TRAVEL), 0, 1), dolly = step(clamp01(scroll - ROOM), 0, 1), inRoom = q > .5
    if (q > 0) {
      const size = stacked ? view.w0 * .72 : Math.min(view.w0 * .28, view.h0 * .5), shake = calm ? 0 : play.rumble * .06
      rig.position.x = mix(rig.position.x, look.x * .2, q) + Math.sin(time * 71) * shake
      rig.position.y = mix(slot.y, -view.h0 * (stacked ? .26 : .27), q) + Math.sin(time * 1.1) * .07 * bob + Math.cos(time * 83) * shake
      rig.scale.setScalar(mix(Math.min(slot.w / 10.6, slot.h / 7.6), size / 10.6 * (1 + dolly * .1), q))
      rig.rotation.x += -.5 * q + (calm ? 0 : Math.sin(q * Math.PI) * .5)
      rig.rotation.y += .24 * q + (calm ? 0 : q * Math.PI * 2) + play.stick.x * .09 * q
      rig.rotation.z += -.1 * q - play.stick.x * .05 * q
    }
    for (const b of controller.pressables) b.auto = inRoom && play.press === b.name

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
    if (!calm && enter > .9 && Math.abs(scroll - was) > .0012) {
      force.subVectors(trail.uv, trail.last); force.x *= camera.aspect; force.y += (scroll - was) * 1.2
      fluid.splat(trail.last, trail.uv, force.multiplyScalar(.5 / dt).clampLength(0, 2.2), .1, .045 * mix(1, .6, land))
    }
    trail.last.copy(trail.uv)

    // hero lettering, paragraph and grid are one tall page behind the objects
    const { H } = view
    for (const [m, y] of [[title, view.titleY], [about, -(.5 + ABOUT / 2) * H], [grid, -TRAVEL * H]]) {
      m.position.x = -look.x * .3; m.position.y = y + scroll * H - look.y * .2
      m.rotation.set(look.y * (m === title ? .1 : .03), -look.x * (m === title ? .13 : .03), 0)
    }
    wall.material.uniforms.uEdge.value.set(scroll - ABOUT > .999 ? 2 : scroll - ABOUT, scroll)

    // the room slides in, holds, and the camera moves towards the TV
    if (scroll > ABOUT) tv.load()
    tv.play(scroll > TRAVEL + .15)
    if (inRoom) autoplay(dt)
    room.visible = scroll > TRAVEL; roomText.visible = dolly > 0; grid.visible = scroll < ROOM
    if (room.visible) {
      const R = room.material.uniforms, cover = Math.min(1, camera.aspect / (PHOTO.w / PHOTO.h)), tallFit = Math.min(1, (PHOTO.w / PHOTO.h) / camera.aspect)
      const zoom = mix(1, stacked ? 1.12 : 1.7, dolly), f = R.uFocus.value
      room.position.set(0, Math.min(0, scroll - ROOM) * H, -5)
      R.uSpan.value.set(cover / zoom, tallFit / zoom)
      R.uAt.value.set(mix(.5 + (f.x - .5) / cover, .5, dolly), mix(.5 + (f.y - .5) / tallFit, stacked ? .58 : .66, dolly))
      R.uLook.value.copy(look); R.uOn.value += ((tv.playing && scroll > ROOM - .35 ? 1 : 0) - R.uOn.value) * (1 - Math.exp(-dt * 5)); R.uShade.value = dolly
      roomText.position.set(-look.x * .15, (dolly - 1) * H * .5, -5)
      const at = R.uAt.value, span = R.uSpan.value
      glass.x = (at.x + (f.x - look.x * .003 - f.x) / span.x) * view.w
      glass.y = (1 - at.y - (-look.y * .0018) / span.y - room.position.y / H) * view.h
      glass.w = (TV.z - TV.x) / span.x * view.w; glass.h = (TV.w - TV.y) / span.y * view.h
      tv.place(glass.x, glass.y, glass.w, glass.h)
      // grass-coloured light with the flicker of a moving picture
      const lit = .3 + .05 * Math.sin(time * 2.3) + .04 * Math.sin(time * 5.1 + 1)
      R.uGlow.value.setRGB(lit * .8, lit * 1.12, lit * .85, THREE.LinearSRGBColorSpace)
    }
    objectScene.environmentIntensity = mix(.9, .5, q)
    key.color.lerpColors(cool, warm, q); key.intensity = mix(1.1, 1.5, q); tvLight.intensity = 26 * q * room.material.uniforms.uOn.value
    controller.update(dt, time, inRoom ? play.stick : look, inRoom ? still : look)

    if (burst) { burst += dt / 1.1; if (burst >= 1) burst = 0 }
    U.uBurst.value = burst
    U.uGlitch.value = calm ? 0 : Math.max(0, 1 - Math.abs(time - 1.75) / .55) * .55
    U.uReveal.value = reveal
    U.uTime.value = T.uTime.value = time
    wall.material.uniforms.tInk.value = T.tInk.value = U.tInk.value = fluid.ink[0].texture
    T.tVel.value = U.tVel.value = wall.material.uniforms.tVel.value = fluid.vel[0].texture
    for (const m of [about, grid, room, roomText]) { m.material.uniforms.tInk.value = T.tInk.value; m.material.uniforms.tVel.value = T.tVel.value }

    renderer.setRenderTarget(wallRT); renderer.render(wallScene, camera)
    renderer.setRenderTarget(objectRT); renderer.render(objectScene, camera)
    renderer.setRenderTarget(null); renderer.render(postScene, flat)
  }

  // compile everything before the reveal starts so the first frames don't hitch
  await renderer.compileAsync(objectScene, camera)
  // same for the room: draw it once now instead of on the way down
  room.position.z = roomText.position.z = -5
  renderer.setRenderTarget(wallRT); renderer.render(wallScene, camera)
  renderer.setRenderTarget(objectRT); renderer.render(objectScene, camera); renderer.setRenderTarget(null)
  renderer.setAnimationLoop(frame)

  // Lets tests step time by hand.
  if (import.meta.env.DEV) window.__k3 = { tv, room, ps5, headset, jump: () => { scroll = scrollY / view.h }, ink: (hex) => [wall.material.uniforms.uInk, U.uInk].forEach((u) => u.value.copy(raw(hex))), renderer, fluid, controller, rig, camera, spin, mouse, aim, advance, pause: () => renderer.setAnimationLoop(null), play: () => { prev = 0; renderer.setAnimationLoop(frame) } }
}
