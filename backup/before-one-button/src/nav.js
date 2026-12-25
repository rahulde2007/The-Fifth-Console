// The menu: a pill that opens into a card, with the product itself, live in 3D,
// standing out over the card's edge.
import * as THREE from 'three'
import { PS } from './branding.js'

// go: 'about' | 'products' | 'play'. act: what the product does when you get there.
const MENU = [
  { name: 'Console', product: 'ps5', items: [['4K at 120 fps', 'products', 'spin'], ['Ultra-fast SSD', 'products', 'back'], ['See the PS5', 'products', 'tilt']] },
  { name: 'DualSense', product: 'pad', items: [['Haptic feedback', 'products', 'shake'], ['Adaptive triggers', 'sense', 0], ['Motion sensor', 'sense', 2], ['Built-in mic', 'sense', 3], ['About the controller', 'about']] },
  { name: 'Headset', product: 'headset', items: [['3D Audio', 'products', 'spin'], ['Two hidden mics', 'products', 'back']] },
]
// how each product stands: size and turn
const POSE = { ps5: { s: .93, x: 1.5, y: -.7, r: [.12, .72, .07] }, pad: { s: .94, r: [-.42, -.5, .3] }, headset: { s: .98, r: [.1, -.7, -.1] } }
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
const roll = (text) => { const s = el('span', { className: 'roll', textContent: text }); s.dataset.text = text; return s } // slides up to a second copy of itself

export class Nav {
  // go(place, product, act)
  constructor({ go, cta }) {
    this.root = document.querySelector('#nav'); this.open = -1; this.aim = new THREE.Vector2(); this.look = new THREE.Vector2(); this.age = 0; this.live = 0
    this.tabs = MENU.map(({ name }, i) => {
      const b = el('button', { type: 'button' }, roll(name)); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', `menu-${i}`)
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.show(i) })
      b.addEventListener('click', (e) => { this.show(this.open === i && e.pointerType !== 'mouse' ? -1 : i) })
      return b
    })
    this.lists = MENU.map(({ items, product }, i) => el('ul', { id: `menu-${i}`, inert: true }, ...items.map(([text, place, act], n) => {
      const b = el('button', { type: 'button' }, roll(text)); b.addEventListener('click', () => { this.show(-1); go(place, product, act) })
      const li = el('li', {}, b); li.style.setProperty('--n', n); return li
    })))
    const home = el('button', { type: 'button', className: 'home' }); home.setAttribute('aria-label', 'Back to top')
    const mark = document.createElement('canvas'); mark.width = mark.height = 90; const g = mark.getContext('2d'); g.scale(3.75, 3.75); g.fillStyle = '#fff'; g.fill(PS); home.append(mark)
    home.addEventListener('click', () => { this.show(-1); go('top') })
    const play = el('button', { type: 'button', className: 'cta' }, roll(cta)); play.addEventListener('click', () => { this.show(-1); go('play') })
    this.stage = el('canvas', { className: 'product', width: 2, height: 2 }); this.stage.setAttribute('aria-hidden', 'true')
    this.root.append(el('div', { className: 'card' }), this.stage, el('div', { className: 'lists' }, ...this.lists), el('div', { className: 'bar' }, home, el('div', { className: 'tabs' }, ...this.tabs), play))
    this.root.addEventListener('pointermove', (e) => { const r = this.root.getBoundingClientRect(); this.aim.set((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1) })
    this.root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.show(-1) })
    this.root.addEventListener('focusout', (e) => { if (e.relatedTarget && !this.root.contains(e.relatedTarget)) this.show(-1) })
    this.root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.open >= 0) { this.tabs[this.open].focus(); this.show(-1) } })
    document.addEventListener('pointerdown', (e) => { if (!this.root.contains(e.target)) this.show(-1) })
  }

  show(i) {
    if (i === this.open) return
    this.open = i; this.root.classList.toggle('open', i >= 0)
    if (i >= 0) { this.root.style.setProperty('--items', MENU[i].items.length); this.next = MENU[i].product; if (this.live < .05) this.swap() }
    for (const list of [this.tabs, this.lists]) list.forEach((e, n) => e.classList.toggle('on', n === i))
    this.tabs.forEach((b, n) => b.setAttribute('aria-expanded', n === i)); this.lists.forEach((l, n) => { l.inert = n !== i })
  }
  swap() { this.now = this.next; this.age = 0; for (const k in this.models) this.models[k].visible = k === this.now }
  hide(on) { if (on !== this.hidden) { this.hidden = on; if (on) this.show(-1); this.root.classList.toggle('away', on); this.root.inert = on } }

  // copies of the page's models on a small stage of their own
  setup(renderer, environment, models) {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(24, 1, 1, 100); this.cam.position.z = 31
    this.scene.environment = environment; this.scene.environmentIntensity = .75
    const key = new THREE.DirectionalLight('#ffffff', 2.4), rim = new THREE.DirectionalLight('#5fa8ff', 4), under = new THREE.DirectionalLight('#00d9ff', 1)
    key.position.set(-6, 9, 9); rim.position.set(9, 4, -7); under.position.set(-8, -6, -3); this.scene.add(key, rim, under)
    this.models = {}
    for (const [name, root] of Object.entries(models)) {
      root.updateWorldMatrix(true, true)
      const inv = root.matrixWorld.clone().invert(), copy = new THREE.Group(), mats = new Map()
      const own = (m) => { if (!mats.has(m)) mats.set(m, Object.assign(m.clone(), { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey })); return mats.get(m) }
      root.traverse((o) => {
        if (!o.isMesh) return
        const mat = Array.isArray(o.material) ? o.material.map(own) : own(o.material), m = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, mat, o.count) : new THREE.Mesh(o.geometry, mat)
        if (o.isInstancedMesh) m.instanceMatrix = o.instanceMatrix
        m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(inv, o.matrixWorld); m.renderOrder = o.renderOrder; copy.add(m)
      })
      this.models[name] = new THREE.Group().add(copy); this.scene.add(this.models[name])
    }
    this.target = new THREE.WebGLRenderTarget(8, 8, { samples: 4, type: THREE.HalfFloatType })
    this.copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tMap: { value: this.target.texture } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 vUv; uniform sampler2D tMap; void main(){ vec4 t = texture2D(tMap, vUv); vec3 c = t.rgb / max(t.a, .001); c = clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c * t.a, t.a); }',
    })); this.copy.frustumCulled = false
    this.view = new THREE.Camera(); this.g = this.stage.getContext('2d')
    for (const m of Object.values(this.models)) m.visible = true
    // compile and size everything now, not on the first hover
    this.draw(renderer, Math.max(64, Math.min(Math.round(this.stage.clientWidth * renderer.getPixelRatio()), renderer.domElement.width, renderer.domElement.height)))
  }
  draw(renderer, size) {
    if (this.target.width !== size) this.target.setSize(size, size)
    renderer.setRenderTarget(this.target); renderer.render(this.scene, this.cam)
    renderer.setRenderTarget(null)
    const ratio = renderer.getPixelRatio(), H = renderer.domElement.height
    renderer.setViewport(0, 0, size / ratio, size / ratio); renderer.render(this.copy, this.view); renderer.setViewport(0, 0, renderer.domElement.width / ratio, H / ratio)
    if (this.stage.width !== size) this.stage.width = this.stage.height = size
    this.g.globalCompositeOperation = 'copy'; this.g.drawImage(renderer.domElement, 0, H - size, size, size, 0, 0, size, size)
  }
  // called before the page itself is drawn, which paints over the borrowed corner of the canvas
  update(renderer, dt, calm) {
    const want = this.open >= 0 && this.next === this.now ? 1 : 0
    this.live = calm ? want : this.live + (want - this.live) * (1 - Math.exp(-dt * (want ? 7 : 16)))
    if (this.live < .04 && !want) { if (this.open >= 0) this.swap(); else if (this.shown) { this.shown = false; this.stage.style.opacity = 0 } if (this.open < 0) return }
    this.age += dt; this.shown = true
    this.look.lerp(this.aim, 1 - Math.exp(-dt * 6))
    const p = POSE[this.now], m = this.models[this.now], in1 = calm ? 1 : 1 - Math.exp(-this.age * 4.2) * Math.cos(this.age * 5), k = this.live
    m.scale.setScalar(p.s * (.55 + .45 * in1) * (.8 + .2 * k))
    m.rotation.set(p.r[0] + this.look.y * .28, p.r[1] + this.look.x * .55 + (1 - in1) * -2.2 + (calm ? 0 : Math.sin(this.age * .9) * .07), p.r[2])
    m.position.set(p.x ?? 0, (p.y ?? 0) + (calm ? 0 : Math.sin(this.age * 1.4) * .12) - (1 - in1) * 1.5, 0)
    this.stage.style.opacity = Math.min(1, k * 1.4)
    const size = Math.min(Math.round(this.stage.clientWidth * renderer.getPixelRatio()), renderer.domElement.width, renderer.domElement.height)
    if (size > 8) this.draw(renderer, size)
  }
}
