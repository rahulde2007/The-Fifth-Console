import * as THREE from 'three'
import { Fluid } from './fluid.js'
import { buildController, buildEnvironment } from './controller.js'
import { paintBranding } from './branding.js'
import { createStory } from './story.js'
import { paintTitle } from './title.js'
import { compositeFrag, fullscreenVert, titleFrag, titleVert, wallFrag } from './shaders.js'

const PAPER = '#16115e', INK = '#ff2e63', TEXT = '#ffd800', SHADE = '#d98e00'
const BACKDROP = 'playstation' // what sits behind the controller: 'playstation', 'name' or 'none'
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const canvas = document.querySelector('#stage')

start().catch((err) => {
  console.error(err)
  canvas.hidden = true
  document.querySelector('#fallback').hidden = false
})

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.autoClear = true
  renderer.setClearColor(0x000000, 0)

  const controller = await buildController()
  const fluid = new Fluid(renderer)

  // Colours in the wall pass are authored in display space, so skip conversion.
  const raw = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace)
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 100)
  camera.position.z = 26

  const quad = new THREE.PlaneGeometry(2, 2)
  const wallScene = new THREE.Scene()
  const wall = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    vertexShader: fullscreenVert, fragmentShader: wallFrag, depthTest: false, depthWrite: false,
    uniforms: { tInk: { value: null }, uPaper: { value: raw(PAPER) }, uInk: { value: raw(INK) } },
  }))
  wall.frustumCulled = false; wall.renderOrder = -1
  const title = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    vertexShader: titleVert, fragmentShader: titleFrag, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { tMap: { value: null }, tInk: { value: null }, tVel: { value: null }, uRes: { value: new THREE.Vector2() }, uTime: { value: 0 }, uAspect: { value: 1 }, uFade: { value: 1 }, uText: { value: raw(TEXT) }, uShade: { value: raw(SHADE) }, uDeep: { value: raw(PAPER) } },
  }))
  title.visible = BACKDROP !== 'none'
  wallScene.add(wall, title)

  const objectScene = new THREE.Scene()
  objectScene.environment = buildEnvironment(renderer)
  objectScene.environmentIntensity = .78
  const key = new THREE.DirectionalLight('#fff6e8', 2.1)
  key.position.set(-7, 12, 13)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 8, bottom: -8, near: 2, far: 36 })
  key.shadow.normalBias = .03; key.shadow.bias = -.0006; key.shadow.radius = 3
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const rig = new THREE.Group()
  rig.add(controller.root)
  objectScene.add(rig, key)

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
  const view = { w: 1, h: 1, titleY: 0, rigY: 0, scale: 1 }
  let stacked = null
  function resize() {
    // the canvas is as tall as the largest viewport, so a collapsing mobile
    // address bar doesn't trigger a resize while scrolling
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
    view.scale = Math.min(w0 * (stacked ? .84 : BACKDROP !== 'none' ? .47 : .54), h0 * (BACKDROP !== 'none' ? .9 : 1.02)) / 10.6
    // room needed by the exploded stack: sideways on wide screens, upright on tall ones
    view.openScale = stacked ? Math.min(w0 * .7 / 11.5, h0 * .7 / 14) : Math.min(w0 * .84 / 19.5, h0 * .8 / 10.5)
    view.rigY = { playstation: stacked ? -h0 * .06 : -h0 * .1, name: stacked ? -h0 * .13 : -h0 * .11, none: h0 * .015 }[BACKDROP]
  }
  resize()
  const story = createStory(controller)
  // draw the open controller once up front, so scrolling doesn't stall on first use
  controller.explode(1)
  objectScene.traverse((o) => (o.frustumCulled = false))
  renderer.setRenderTarget(objectRT); renderer.render(objectScene, camera); renderer.setRenderTarget(null)
  objectScene.traverse((o) => (o.frustumCulled = true))
  controller.explode(0)
  addEventListener('resize', resize)

  // ---------- input ----------
  const mouse = { uv: new THREE.Vector2(.5, .5), last: new THREE.Vector2(.5, .5), seen: false, t: 0 }
  const look = new THREE.Vector2(), aim = new THREE.Vector2()
  const spin = { x: 0, y: 0, vx: 0, vy: 0, drag: false }
  const ray = new THREE.Raycaster()
  let burst = 0

  const toUv = (e, v) => v.set(e.clientX / view.w, 1 - e.clientY / view.h)
  const hit = (uv) => { ray.setFromCamera(new THREE.Vector2(uv.x * 2 - 1, uv.y * 2 - 1), camera); return ray.intersectObject(rig, true)[0] }

  canvas.addEventListener('pointermove', (e) => {
    toUv(e, mouse.uv)
    if (!mouse.seen) { mouse.last.copy(mouse.uv); mouse.seen = true }
    aim.set(mouse.uv.x * 2 - 1, mouse.uv.y * 2 - 1)
    if (spin.drag) { spin.vy = e.movementX * .42; spin.vx = e.movementY * .42 }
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
      else { spin.drag = true; canvas.classList.add('dragging') }
      canvas.setPointerCapture(e.pointerId)
    }
  })
  const release = () => { spin.drag = false; canvas.classList.remove('dragging'); controller.pressables.forEach((p) => (p.held = false)) }
  addEventListener('pointerup', release)
  addEventListener('pointercancel', release)
  addEventListener('blur', release)
  document.addEventListener('pointerleave', () => { mouse.seen = false; aim.set(0, 0) })

  // ---------- loop ----------
  const ease = (x) => 1 - (1 - x) ** 4
  const clamp01 = (x) => Math.min(1, Math.max(0, x))
  const force = new THREE.Vector2()
  let time = 0, prev = 0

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
    if (!spin.drag) { spin.vx += (-spin.x * 9 - spin.vx * 2.6) * dt; spin.vy += (-spin.y * 9 - spin.vy * 2.6) * dt }
    spin.x += spin.vx * dt; spin.y += spin.vy * dt
    if (spin.drag) { spin.vx *= Math.exp(-dt * 14); spin.vy *= Math.exp(-dt * 14) }
    const bob = calm ? 0 : 1
    const s = story.update(dt), o = s.pose, mix = THREE.MathUtils.lerp
    controller.explode(s.open)
    controller.root.position.z = -1.4 * o
    const pose = stacked ? { x: -.98, y: .3, z: .12 } : { x: .34, y: -.98, z: .02 }
    const lean = 1 - .7 * o
    rig.position.set(look.x * .35 * lean, mix(view.rigY, stacked ? 0 : .35, o) + Math.sin(time * 1.1) * .14 * bob * lean - (1 - enter) * 13, 0)
    rig.scale.setScalar(mix(view.scale, view.openScale, o) * (.6 + .4 * enter))
    rig.rotation.set(
      mix(-.3, pose.x, o) - look.y * .38 * lean + spin.x + Math.sin(time * .8) * .03 * bob + (1 - enter) * 1.6,
      mix(-.24, pose.y, o) + s.turn + look.x * .55 * lean + spin.y + Math.sin(time * .6) * .05 * bob * lean - (1 - enter) * 5,
      mix(.1, pose.z, o) - look.x * .06 * lean + Math.sin(time * .7) * .02 * bob,
    )
    T.uFade.value = 1 - THREE.MathUtils.smoothstep(o, 0, .45)
    title.position.x = -look.x * .3; title.position.y = view.titleY - look.y * .2 + o * 5
    title.rotation.set(look.y * .1, -look.x * .13, 0)
    controller.update(dt, time, look)

    if (burst) { burst += dt / 1.1; if (burst >= 1) burst = 0 }
    U.uBurst.value = burst
    U.uGlitch.value = calm ? 0 : Math.max(0, 1 - Math.abs(time - 1.75) / .55) * .55
    U.uReveal.value = reveal
    U.uTime.value = T.uTime.value = time
    wall.material.uniforms.tInk.value = T.tInk.value = U.tInk.value = fluid.ink[0].texture
    T.tVel.value = U.tVel.value = fluid.vel[0].texture

    renderer.setRenderTarget(wallRT); renderer.render(wallScene, camera)
    renderer.setRenderTarget(objectRT); renderer.render(objectScene, camera)
    renderer.setRenderTarget(null); renderer.render(postScene, flat)
    story.label(camera, view, stacked)
  }

  // compile everything before the reveal starts so the first frames don't hitch
  await renderer.compileAsync(objectScene, camera)
  renderer.setAnimationLoop(frame)

  // Lets tests step time by hand.
  if (import.meta.env.DEV) window.__k3 = { story, ink: (hex) => [wall.material.uniforms.uInk, U.uInk].forEach((u) => u.value.copy(raw(hex))), renderer, fluid, controller, rig, camera, spin, mouse, aim, advance, pause: () => renderer.setAnimationLoop(null), play: () => { prev = 0; renderer.setAnimationLoop(frame) } }
}
