// The menu: a pill that opens into a picture card for whichever link you point at.
import * as THREE from 'three'
import { PS } from './branding.js'

// go: 'about' | 'products' | 'play'. act: what the product does when you get there.
const MENU = [
  { name: 'Console', product: 'ps5', items: [['4K at 120 fps', 'products', 'spin'], ['Ultra-fast SSD', 'products', 'back'], ['See the PS5', 'products', 'tilt']] },
  { name: 'DualSense', product: 'pad', items: [['Haptic feedback', 'products', 'shake'], ['Adaptive triggers', 'products', 'tilt'], ['Built-in mic', 'products', 'spin'], ['About the controller', 'about']] },
  { name: 'Headset', product: 'headset', items: [['3D Audio', 'products', 'spin'], ['Two hidden mics', 'products', 'back']] },
]
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }

export class Nav {
  // go(place, product, act)
  constructor({ go, cta }) {
    this.root = document.querySelector('#nav'); this.open = -1
    this.pictures = MENU.map(() => el('canvas', { width: 1360, height: 860 }))
    this.tabs = MENU.map(({ name }, i) => {
      const label = el('span', { textContent: name }); label.dataset.text = name
      const b = el('button', { type: 'button' }, label); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', `menu-${i}`)
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.show(i) })
      b.addEventListener('click', (e) => { this.show(this.open === i && e.pointerType !== 'mouse' ? -1 : i) })
      return b
    })
    this.lists = MENU.map(({ items, product }, i) => el('ul', { id: `menu-${i}`, inert: true }, ...items.map(([text, place, act], n) => {
      const b = el('button', { type: 'button', textContent: text }); b.addEventListener('click', () => { this.show(-1); go(place, product, act) })
      const li = el('li', {}, b); li.style.setProperty('--n', n); return li
    })))
    const home = el('button', { type: 'button', className: 'home' }); home.setAttribute('aria-label', 'Back to top')
    home.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path fill="currentColor" d="M8.984 2.596v17.547l3.915 1.261V6.688c0-.69.304-1.151.794-.991.636.18.76.814.76 1.505v5.875c2.441 1.193 4.362-.002 4.362-3.152 0-3.237-1.126-4.675-4.438-5.827-1.307-.448-3.728-1.186-5.39-1.502zm4.656 16.241l6.296-2.275c.715-.258.826-.625.246-.818-.586-.192-1.637-.139-2.357.123l-4.205 1.5V14.98l.24-.085s1.201-.42 2.913-.615c1.696-.18 3.785.03 5.437.661 1.848.601 2.04 1.472 1.576 2.072-.465.6-1.622 1.036-1.622 1.036l-8.544 3.107V18.86zM1.807 18.6c-1.9-.545-2.214-1.668-1.352-2.32.801-.586 2.16-1.052 2.16-1.052l5.615-2.013v2.313L4.205 17c-.705.271-.825.632-.239.826.586.195 1.637.15 2.343-.12L8.247 17v2.074c-.12.03-.256.044-.39.073-1.939.331-3.996.196-6.038-.479z"/></svg>'
    home.addEventListener('click', () => { this.show(-1); go('top') })
    const play = el('button', { type: 'button', className: 'cta', textContent: cta }); play.addEventListener('click', () => { this.show(-1); go('play') })
    this.root.append(el('div', { className: 'pictures' }, ...this.pictures), el('div', { className: 'bar' }, home, el('div', { className: 'tabs' }, ...this.tabs), play), el('div', { className: 'lists' }, ...this.lists))
    this.root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.show(-1) })
    this.root.addEventListener('focusout', (e) => { if (e.relatedTarget && !this.root.contains(e.relatedTarget)) this.show(-1) })
    this.root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.open >= 0) { this.tabs[this.open].focus(); this.show(-1) } })
    document.addEventListener('pointerdown', (e) => { if (!this.root.contains(e.target)) this.show(-1) })
  }

  show(i) {
    if (i === this.open) return
    this.open = i; this.root.classList.toggle('open', i >= 0)
    if (i >= 0) this.root.style.setProperty('--items', MENU[i].items.length)
    for (const list of [this.tabs, this.lists, this.pictures]) list.forEach((e, n) => e.classList.toggle('on', n === i))
    this.tabs.forEach((b, n) => b.setAttribute('aria-expanded', n === i)); this.lists.forEach((l, n) => { l.inert = n !== i })
  }
  hide(on) { if (on !== this.hidden) { this.hidden = on; if (on) this.show(-1); this.root.classList.toggle('away', on); this.root.inert = on } }

  // Studio shots of the page's own models, taken once while loading.
  // The renderer's size is changed here; the caller sets it back.
  shoot(renderer, environment, models) {
    const W = 1360, H = 860, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, W / H, 1, 100), tone = renderer.toneMapping
    scene.environment = environment; scene.environmentIntensity = .55; cam.position.z = 26
    const key = new THREE.DirectionalLight('#ffffff', 2.6), rim = new THREE.DirectionalLight('#2f8cff', 5), cyan = new THREE.DirectionalLight('#00d9ff', 1.6)
    key.position.set(-6, 9, 8); rim.position.set(9, 3, -7); cyan.position.set(-8, -5, -4); scene.add(key, rim, cyan)
    renderer.setPixelRatio(1); renderer.setSize(W * 2, H * 2, false); renderer.setRenderTarget(null); renderer.toneMapping = THREE.ACESFilmicToneMapping
    const POSE = { ps5: { s: 1.12, x: 3.9, y: -.6, r: [.1, .7, .06] }, pad: { s: 1.02, x: 3.1, y: -.3, r: [-.5, -.5, .28] }, headset: { s: 1.02, x: 3.5, y: -.6, r: [.08, -.72, -.1] } }
    MENU.forEach(({ product }, i) => {
      const o = models[product], p = POSE[product], home = o.parent, was = { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.x, v: o.visible }
      o.visible = true; o.position.set(p.x, p.y, 0); o.rotation.set(...p.r); o.scale.setScalar(p.s); scene.add(o)
      renderer.render(scene, cam)
      const g = this.pictures[i].getContext('2d')
      let r = g.createRadialGradient(W * .7, H * .42, 40, W * .7, H * .42, W * .75); r.addColorStop(0, '#0f6bff'); r.addColorStop(.35, '#0647b4'); r.addColorStop(.75, '#04163f'); r.addColorStop(1, '#030a1e')
      g.fillStyle = r; g.fillRect(0, 0, W, H)
      g.save(); g.globalAlpha = .1; g.translate(W * .33, -H * .16); g.scale(50, 50); g.fillStyle = '#fff'; g.fill(PS); g.restore()
      g.save(); g.shadowColor = 'rgba(0,6,30,.65)'; g.shadowBlur = 70; g.shadowOffsetY = 36; g.imageSmoothingQuality = 'high'; g.drawImage(renderer.domElement, 0, 0, W, H); g.restore()
      r = g.createLinearGradient(0, H, W * .62, H * .35); r.addColorStop(0, 'rgba(2,6,20,.9)'); r.addColorStop(1, 'rgba(2,6,20,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H)
      r = g.createLinearGradient(0, 0, 0, H * .3); r.addColorStop(0, 'rgba(2,6,20,.6)'); r.addColorStop(1, 'rgba(2,6,20,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H)
      home.add(o); o.position.copy(was.p); o.rotation.copy(was.r); o.scale.setScalar(was.s); o.visible = was.v
    })
    renderer.toneMapping = tone
  }
}
