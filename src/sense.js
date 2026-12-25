// "Feel it": four things a DualSense can do, played out by the 3D controller and,
// through haptics.js, by whatever the visitor is holding.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { DualSense, Haptics } from './haptics.js'
import { learnTriggers, NAMES, readPad } from './pads.js'
import { embers } from './sparks.js'
import { shards } from './frost.js'

export const STAGES = 4
const TRIGGERS = 0, TOUCH = 1, MOTION = 2, MIC = 3
const clamp = THREE.MathUtils.clamp, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
const GRIP = [new THREE.Vector3(-4.2, -3.4, -1.4), new THREE.Vector3(4.2, -3.4, -1.4)] // inside the two ends, just above the tips
const WING = [new THREE.Vector3(-5.5, .3, -.4), new THREE.Vector3(5.5, .3, -.4)]
const PAD = { x: 1.8, top: 3.35, bottom: 1.95 }

// light is laid over the scene, brightest first, so it glows without washing out
const glow = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }
const NOISE = `
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
  float fbm(vec2 p){ return n2(p) * .55 + n2(p * 2.1 + 7.) * .3 + n2(p * 4.3 + 3.) * .15; }`

// a jet: hangs from its top edge; wide ones are a curtain
function jet(wide) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, -.5, 0), new THREE.ShaderMaterial({
    ...glow, uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uSeed: { value: Math.random() * 40 }, uWide: { value: wide ? 1 : 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime, uPower, uSeed, uWide; ${NOISE}
      void main(){
        float x = (vUv.x - .5) * 2., y = 1. - vUv.y, t = uTime * 2.6 + uSeed;
        float lick = fbm(vec2(x * mix(2.4, 7., uWide), y * mix(2.6, 1.4, uWide) - t)), fine = fbm(vec2(x * mix(6., 18., uWide), y * 5. - t * 1.9));
        float reach = uPower * (.5 + lick * .62), body = 1. - smoothstep(reach * .25, reach, y);
        float half_ = mix(.3 + .62 * sqrt(y) - y * .3, .94, uWide), edge = 1. - smoothstep(half_ * mix(.25, .9, uWide), half_, abs(x + (lick - .5) * mix(.75, .05, uWide) * y));
        float f = body * edge * smoothstep(0., .1, uPower); f *= mix(.72 + fine * .6, .5 + fine * .9, y);
        float core = smoothstep(.62, 1.15, f * (1.25 - y * 1.5) + (fine - .5) * .5);
        vec3 c = mix(vec3(.004, .05, 1.1), vec3(.01, .32, 1.5), smoothstep(.08, .5, f)); c = mix(c, vec3(.08, .95, 1.7), smoothstep(.42, .9, f * (.7 + fine * .7))); c = mix(c, vec3(1.3, 2.2, 2.6), core);
        float a = clamp(f * 1.15, 0., 1.) * smoothstep(0., .02, y);
        gl_FragColor = vec4(c * a, a);
      }`,
  }))
  m.frustumCulled = false; return m
}

// the thrust under a grip: a white-hot core, a cyan body that breaks into tongues, and a
// blue haze around it. A front one is the part that licks past the grip's near side.
function thruster(front) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, -.5, 0), new THREE.ShaderMaterial({
    ...glow, uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uSeed: { value: Math.random() * 40 }, uFront: { value: front ? 1 : 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime, uPower, uSeed, uFront; ${NOISE}
      float two(vec2 p){ return n2(p) * .65 + n2(p * 2.1 + 7.) * .35; }
      void main(){
        float x = (vUv.x - .5) * 2., y = 1. - vUv.y, t = uTime * 2.3 + uSeed, up = smoothstep(0., .12, uPower);
        if (up <= 0.) discard;
        // the stream is calm where it leaves and ever more torn further down
        float len = mix(.34, .98, uPower) * (1. + (n2(vec2(uTime * 9., uSeed)) - .5) * .07);
        if (y > len * 1.15 || abs(x) > .82) discard; // nothing out there
        vec2 q = vec2(x * 1.7, y * 2.1 - t); float a = two(q + uSeed) - .5, b = two(q * 2.4 + vec2(a * 2.2, -t * .7)) - .5;
        float loose = smoothstep(.02, .75, y), xx = x + (a * .62 + b * .34) * loose;
        float wide = mix(.15, .34, smoothstep(.02, .30, y)) // leaves the grip narrower than its tip, then opens
          * mix(.8, 1.08, uPower) * (1. - .42 * smoothstep(.25, 1., y / len));
        float r = abs(xx) / wide, tongue = two(vec2(xx * 5.5 + b, y * 1.7 - t * 1.25)), d = y / len + (tongue - .5) * .95 * smoothstep(.12, .7, y / len);
        float tail = 1. - smoothstep(.38, 1., d), body = (1. - smoothstep(.5, 1.06, r + (tongue - .5) * .5 * loose)) * tail;
        float fibre = n2(vec2(xx * 17. + a * 3., y * 2.2 - t * 2.6)) * .6 + n2(vec2(xx * 39., y * 3.6 - t * 3.8)) * .4;
        float heat = body * (1. - r * .38) * mix(1., .42 + fibre * 1.05, smoothstep(.0, .35, y) * .85 + .12) * (1. - .42 * d);
        float core = exp(-r * r * 8.) * (1. - smoothstep(.02, .62, d)) * (.86 + .14 * sin(y / len * 34. - uTime * 30.) * (1. - d));
        float haze = exp(-pow(x / (wide * 1.3), 2.)) * (1. - smoothstep(.1, 1.1, y / len)) * smoothstep(0., .22, y) * .36;
        // the page divides by alpha before its tone curve, so colour and strength stay apart here
        float hot = clamp(heat + core * .75, 0., 1.3);
        vec3 c = mix(vec3(.001, .012, .42), vec3(.002, .06, 1.1), smoothstep(.05, .38, hot)); c = mix(c, vec3(.006, .30, 1.9), smoothstep(.36, .70, hot)); c = mix(c, vec3(.10, 1.1, 2.6), smoothstep(.66, .92, hot)); c = mix(c, vec3(2.6, 4.2, 5.), smoothstep(.9, 1.22, hot));
        float edge = (1. - smoothstep(.42, .8, abs(x))) * (1. - smoothstep(.9, 1., y)) * smoothstep(0., mix(.03, .16, uFront), y) * up * mix(1., .62, uFront);
        float alpha = clamp(smoothstep(.02, .62, hot) + haze * .8, 0., 1.) * edge;
        gl_FragColor = vec4(c * alpha, alpha);
      }`,
  }))
  m.frustumCulled = false; return m
}

// a ribbon of light behind a moving point
const LONG = 70
function ribbon() {
  const g = new THREE.BufferGeometry(), idx = []
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LONG * 6), 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('aSide', new THREE.BufferAttribute(Float32Array.from({ length: LONG * 2 }, (_, i) => i % 2 * 2 - 1), 1)); g.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(LONG * 2), 1).setUsage(THREE.DynamicDrawUsage))
  for (let i = 0; i < LONG - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  g.setIndex(idx)
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...glow, uniforms: { uOn: { value: 0 } },
    vertexShader: 'attribute float aSide, aAge; varying float vS, vA; void main(){ vS = aSide; vA = aAge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying float vS, vA; uniform float uOn; void main(){
      float d = abs(vS), core = smoothstep(.34, .1, d), halo = pow(1. - d, 2.2), a = clamp((core + halo * .55) * vA * uOn, 0., 1.);
      gl_FragColor = vec4(mix(vec3(.02, .3, 2.2), vec3(1., 2.2, 3.), core) * a, a); }`,
  }))
  m.frustumCulled = false; m.points = []
  return m
}

// small round-headed robots, all one mesh
function robots(n) {
  const at = (g, x, y, z, color, rx = 0, rz = 0) => {
    g = g.index ? g.toNonIndexed() : g; g.rotateX(rx).rotateZ(rz).translate(x, y, z); const c = new THREE.Color(color), k = g.attributes.position.count
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: k * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); g.deleteAttribute('uv'); return g
  }
  const W = '#eef3fb', B = '#0657da', K = '#0a0c12', E = '#39d5ff', limb = (l) => new THREE.CapsuleGeometry(.1, l, 4, 10)
  const g = mergeGeometries([
    at(new RoundedBoxGeometry(.86, .66, .68, 4, .26), 0, .62, 0, W), at(new RoundedBoxGeometry(.68, .4, .2, 4, .1), 0, .61, .29, K),
    at(new THREE.SphereGeometry(.07, 12, 10), -.16, .62, .385, E), at(new THREE.SphereGeometry(.07, 12, 10), .16, .62, .385, E),
    at(new THREE.CylinderGeometry(.13, .13, .95, 16), 0, .62, 0, B, 0, Math.PI / 2),
    at(new RoundedBoxGeometry(.5, .52, .4, 4, .16), 0, .03, 0, W), at(new RoundedBoxGeometry(.26, .16, .1, 3, .04), 0, .08, .19, B),
    at(limb(.28), -.42, .16, 0, W, 0, -.9), at(limb(.28), .42, .16, 0, W, 0, .9), at(limb(.24), -.16, -.4, 0, W, 0, -.12), at(limb(.24), .16, -.4, 0, W, 0, .12),
    at(new THREE.SphereGeometry(.13, 12, 10), -.62, .34, 0, B), at(new THREE.SphereGeometry(.13, 12, 10), .62, .34, 0, B),
    at(new RoundedBoxGeometry(.22, .14, .32, 3, .06), -.2, -.6, .05, B), at(new RoundedBoxGeometry(.22, .14, .32, 3, .06), .2, -.6, .05, B),
  ])
  const m = new THREE.InstancedMesh(g, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .28, clearcoat: .8, clearcoatRoughness: .15, emissive: '#0b3a8a', emissiveIntensity: .35 }), n)
  m.frustumCulled = false; m.list = Array.from({ length: n }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), size: 1 }))
  return m
}

function sparks(n) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('aSize', new THREE.BufferAttribute(Float32Array.from({ length: n }, () => .7 + Math.random() ** 3 * 2.4), 1))
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    ...glow, uniforms: { uPx: { value: 1 } },
    vertexShader: 'attribute float aLife, aSize; varying float vL; uniform float uPx; void main(){ vL = aLife; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = aLife > 0. ? uPx * aSize * (.5 + aLife * .7) : 0.; }',
    fragmentShader: `varying float vL; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float core = smoothstep(.45, .1, d), a = clamp((core + pow(1. - d, 2.) * .6) * smoothstep(0., .35, vL), 0., 1.);
      gl_FragColor = vec4(mix(vec3(.02, .3, 2.2), vec3(1.2, 2.3, 3.2), core * smoothstep(.2, .9, vL)) * a, a); }`,
  }))
  m.frustumCulled = false; m.v = new Float32Array(n * 3); m.next = 0; m.n = n
  return m
}

const micRing = () => new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.ShaderMaterial({
  ...glow, depthTest: false, uniforms: { uOn: { value: 0 }, uLevel: { value: 0 }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vP; uniform float uOn, uLevel, uTime;
    void main(){ float d = length(vP), an = atan(vP.y, vP.x), r = .58 + uLevel * (.12 + .012 * sin(an * 14. + uTime * 16.)) + sin(uTime * 2.4) * .015;
      float line = smoothstep(.055, .02, abs(d - r)) + smoothstep(.03, .008, abs(d - r * .62)) * .7, halo = exp(-pow((d - r) * 6., 2.)) * .55, disc = smoothstep(r, r * .3, d) * (.22 + uLevel * .5);
      float a = clamp(line + halo + disc, 0., 1.) * uOn; vec3 c = mix(vec3(1.6, .5, .05), vec3(2.6, 1.7, .8), clamp(line, 0., 1.)); c = mix(c, vec3(1.3, .5, 2.6), uLevel * .5 * smoothstep(r * 1.1, 0., d)); gl_FragColor = vec4(c * a, a); }`,
}))

export class Sense {
  // go(stage): scroll there; STAGES means past the end
  constructor({ scene, camera, controller, calm, go, splat }) {
    Object.assign(this, { camera, controller, calm, go, splat })
    this.haptics = new Haptics(); this.stage = -1; this.w = 0; this.live = false; this.time = 0
    this.pull = [0, 0]; this.want = [0, 0]; this.kick = [0, 0]; this.ice = [0, 0]; this.shown = [0, 0]; this.hand = { down: new Set(), sticks: [new THREE.Vector2(), new THREE.Vector2()], pull: [0, 0], busy: false, idle: 9 }; this.presses = new Map(); this.keyed = [0, 0]; this.notch = [0, 0]; this.keys = new Set(); this.pointer = null; this.pen = null; this.stroke = []; this.travel = 0
    this.tilt = new THREE.Vector2(); this.turn = new THREE.Vector2(); this.was = new THREE.Vector2(); this.shake = 0; this.blow = 0; this.breath = 0; this.mic = null; this.born = 0; this.spout = 0; this.lift = 0; this.grab = false; this.pads = {}
    this.pose = null; this.size = { w0: 1, h0: 1, stacked: false }
    this.fx = new THREE.Group(); this.fx.visible = false; scene.add(this.fx)
    this.jets = [thruster(), thruster()]; this.tongues = [thruster(true), thruster(true)]; this.more = Array.from({ length: 4 }, () => thruster()); // two beside each main flame
    this.curtain = jet(true); this.trails = [ribbon(), ribbon()]; this.bots = robots(16); this.dust = sparks(700); this.ring = micRing()
    this.light = new THREE.PointLight('#2c86ff', 0, 0, 1.4)
    this.fx.add(...this.more, ...this.jets, this.curtain, ...this.trails, this.bots, this.dust, this.ring, this.light, this.shards = shards(controller.root), this.embers = embers(), ...this.tongues)
    this.hud()
    addEventListener('keydown', (e) => {
      if (!this.live || e.metaKey || e.ctrlKey || e.altKey || !['KeyQ', 'KeyE', 'Space'].includes(e.code) || e.code === 'Space' && e.target.closest?.('button, a')) return
      e.preventDefault(); this.keys.add(e.code)
    })
    // how hard each press is: a Mac trackpad in Safari measures it, so do pens;
    // everyone else pulls down for more and eases up for less
    addEventListener('pointermove', (e) => { const p = this.presses.get(e.pointerId); if (!p) return; p.drag = (e.clientY - p.y) / (innerHeight * .12); if (e.pointerType === 'pen') p.force = e.pressure })
    addEventListener('webkitmouseforcewillbegin', (e) => { if (this.live) e.preventDefault() })
    addEventListener('webkitmouseforcechanged', (e) => { if (e.webkitForce >= 1) for (const p of this.presses.values()) p.force = (e.webkitForce - 1) / 1.6 })
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.up() })
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.closeMic(); this.haptics.stop() } })
    addEventListener('deviceorientation', (e) => { if (e.gamma === null) return; this.level ??= e.beta; this.phone = { x: clamp(e.gamma / 40, -1, 1), y: clamp((this.level - e.beta) / 40, -1, 1) } })
  }

  hud() {
    this.el = document.querySelector('#feel'); const $ = (s) => this.el.querySelector(s)
    this.words = [...document.querySelectorAll('#sense article')].map((a) => ({ name: a.querySelector('h3').textContent, how: a.querySelector('p').textContent, pad: a.querySelector('p').dataset.pad, touch: a.querySelector('p').dataset.touch, force: a.querySelector('p').dataset.force }))
    this.ui = { dots: $('ol'), title: $('h3'), how: $('.how'), status: $('.status'), back: $('.back'), next: $('.next'), link: $('.link'), teach: $('.teach'), mic: $('.mic'), gauges: [...this.el.querySelectorAll('.gauge')] }
    this.ui.dots.replaceChildren(...this.words.map(({ name }, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = i + 1; b.setAttribute('aria-label', name); b.addEventListener('click', () => this.go(i)); li.append(b); return li }))
    this.ui.back.addEventListener('click', () => this.go(this.stage - 1)); this.ui.next.addEventListener('click', () => this.go(this.stage + 1))
    this.ui.link.hidden = !DualSense.possible
    this.ui.link.addEventListener('click', () => this.haptics.ask().then((how) => { this.note = how === 'mode' ? 'This mode cannot vibrate. Hold the Home button for a few seconds to switch modes, then try again.' : null; this.say() }).catch((e) => { this.note = 'Could not reach the controller. Unplug it, plug it in and try again.'; console.warn(e.message); this.say() }))
    this.ui.teach.addEventListener('click', () => { // for controllers whose triggers are not where we expect
      this.stopAsking?.()
      this.stopAsking = learnTriggers((step) => { this.asking = step === 0 ? 'Press your left trigger, then let go.' : step === 1 ? 'Now press your right trigger, then let go.' : null; if (step === 'done' || step === 'cancel') this.stopAsking = null; this.say() })
    })
    this.ui.mic.addEventListener('click', () => this.mic ? this.closeMic() : this.openMic())
  }
  say() {
    const { ui, haptics: { kind } } = this, w = this.words[this.stage], pad = kind === 'dualsense' || !!this.gp, [L, R] = this.gp?.labels ?? ['L2', 'R2']
    const how = this.asking ?? (pad ? w.pad.replace('L2', L).replace('R2', R) : matchMedia('(pointer: coarse)').matches ? w.touch : kind === 'trackpad' && w.force || w.how)
    ui.gauges.forEach((g, i) => { g.querySelector('b').textContent = [L, R][i] })
    ui.teach.hidden = this.stage !== TRIGGERS || !this.gp || this.gp.standard && !this.gp.set
    if (ui.how.textContent !== how) ui.how.textContent = how
    const status = this.note ? this.note : pad && kind !== 'dualsense' && kind !== 'gamepad' ? (DualSense.possible ? 'Controller connected. Click “Turn on vibration” and pick it in the list.' : 'Controller connected. Open this in Chrome for vibration.') : { dualsense: 'DualSense connected. The triggers push back for real.', gamepad: 'Controller connected. You should feel this.', trackpad: 'Press and swipe. Your trackpad ticks along.', helper: 'Rest a finger on your trackpad to feel it.', mac: 'On a Mac, open this in Safari to feel it in your trackpad.', phone: 'Your phone vibrates along.', '': 'Plug in a controller to feel this.' }[kind]
    if (ui.status.textContent !== status) ui.status.textContent = status
    ui.link.hidden = !DualSense.possible || kind === 'dualsense' || kind === 'gamepad' && !/054c/i.test(this.gp?.id ?? '') || navigator.maxTouchPoints > 0
    ui.link.textContent = pad && kind !== 'gamepad' ? 'Turn on vibration' : 'Connect a DualSense'
  }
  enter(i) {
    if (i === this.stage) return
    this.stage = i; this.born = 0; this.up(); this.keys.clear(); if (i !== MIC) this.closeMic(); if (i !== TRIGGERS) this.stopAsking?.()
    const { ui } = this
    ui.title.textContent = this.words[i].name; ui.title.classList.remove('in'); void ui.title.offsetWidth; ui.title.classList.add('in')
    ;[...ui.dots.children].forEach((li, n) => { li.classList.toggle('on', n === i); if (n === i) li.firstChild.setAttribute('aria-current', 'step'); else li.firstChild.removeAttribute('aria-current') })
    ui.next.querySelector('span').textContent = i === STAGES - 1 ? 'Finish' : 'Next'; ui.mic.hidden = i !== MIC || !navigator.mediaDevices
    this.el.classList.toggle('pulling', i === TRIGGERS); this.say()
  }

  // ---------- microphone: only listened to here, never recorded or sent ----------
  async openMic() {
    this.ui.mic.disabled = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      if (this.stage !== MIC || !this.live) return stream.getTracks().forEach((t) => t.stop())
      const ctx = new AudioContext(), a = ctx.createAnalyser(); a.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(a); ctx.resume()
      this.mic = { stream, ctx, a, data: new Float32Array(1024) }; this.ui.mic.textContent = 'Turn mic off'
    } catch { this.ui.mic.textContent = 'Mic is blocked' } finally { this.ui.mic.disabled = false }
  }
  closeMic() { if (!this.mic) return; this.mic.stream.getTracks().forEach((t) => t.stop()); this.mic.ctx.close(); this.mic = null; this.ui.mic.textContent = 'Use my mic' }

  // ---------- pointer ----------
  // returns true when the press belongs to this page
  down(uv, touch, e) {
    if (!this.live) return false
    if (this.stage === MOTION) { if (touch) globalThis.DeviceOrientationEvent?.requestPermission?.().catch(() => {}); this.throwBots(4); this.haptics.pulse(.8); return false }
    this.pointer = uv; this.grab = true
    if (this.stage === TRIGGERS) this.presses.set(e?.pointerId ?? 0, { side: uv.x < .5 ? 0 : 1, y: e?.clientY ?? 0, drag: 0, force: null })
    return true
  }
  up(id) { id === undefined ? this.presses.clear() : this.presses.delete(id); if (!this.presses.size) { this.pointer = null; this.grab = false } }
  // 0 to 1: a light press is a third of the way down
  depth(side) { let d = 0; for (const p of this.presses.values()) if (p.side === side) d = Math.max(d, clamp(.6 + .4 * Math.max(p.force ?? 0, p.drag), .08, 1)); return d }
  // the spot of the touchpad under the pointer
  spot(uv) {
    if (!this.stood) return null
    const at = this.stood, ray = this.ray ??= new THREE.Raycaster(), plane = this.plane ??= new THREE.Plane(), p = this.hitAt ??= new THREE.Vector3(), n = new THREE.Vector3(0, -.12, 1).transformDirection(at)
    ray.setFromCamera({ x: uv.x * 2 - 1, y: uv.y * 2 - 1 }, this.camera); plane.setFromNormalAndCoplanarPoint(n, new THREE.Vector3(0, 2.6, 1).applyMatrix4(at))
    return ray.ray.intersectPlane(plane, p) ? p.applyMatrix4(this.back ??= at.clone().invert()) : null
  }

  // where the controller stands on each page
  target() {
    const { w0, h0, stacked } = this.size, fit = (a, b) => Math.min(w0 * a, h0 * b) / 10.6
    return [
      { y: h0 * (stacked ? .02 : innerHeight < 780 ? -.095 : -.06), s: stacked ? fit(.8, .6) : fit(.4, .7), rx: .5 }, { y: -h0 * (stacked ? .05 : .2), s: stacked ? fit(.96, .7) : fit(.62, 1.08), rx: .16 },
      { y: -h0 * .07, s: stacked ? fit(.72, .6) : fit(.42, .74), rx: -.28 }, { y: -h0 * (stacked ? .06 : .13), s: stacked ? fit(.94, .7) : fit(.58, 1.02), rx: -.5 },
    ][this.stage]
  }

  throwBots(n) {
    const free = this.bots.list.filter((b) => b.life <= 0).slice(0, n), o = this.controller.root.localToWorld(new THREE.Vector3(0, 2.9, .7)), s = this.pose?.s ?? .5
    for (const b of free) {
      b.life = 1; b.p.copy(o); b.p.x += (Math.random() - .5) * 2.4 * s; b.v.set((Math.random() < .5 ? -1 : 1) * (1.6 + Math.random() * 3.4), 6 + Math.random() * 2, .4 + Math.random() * 1.6); b.size = (.75 + Math.random() * .5) * s * .85
      b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); b.w.set((Math.random() - .5) * 9, (Math.random() - .5) * 9, (Math.random() - .5) * 9)
    }
  }

  // everything the visitor's controller is doing, in the names of the 3D one
  read(dt) {
    const h = this.hand, ds = this.haptics.ds.device ? this.haptics.ds : null, sw = this.haptics.sw.pull, gp = this.gp = readPad(), axes = ds?.sticks ?? gp?.axes ?? [0, 0, 0, 0]
    h.down.clear(); if (ds) for (const n of ds.down) h.down.add(n); else gp?.buttons.forEach((b, i) => { if (b.pressed && NAMES[i]) h.down.add(NAMES[i]) })
    h.sticks.forEach((s, i) => { s.set(axes[i * 2] ?? 0, -(axes[i * 2 + 1] ?? 0)); const l = s.length(); l < .12 ? s.set(0, 0) : s.multiplyScalar(Math.min(1, (l - .12) / .8) / l) })
    h.pull = [ds?.l2 ?? sw?.[0] ?? gp?.buttons[6]?.value ?? 0, ds?.r2 ?? sw?.[1] ?? gp?.buttons[7]?.value ?? 0]
    // for a few seconds after it was last touched, the 3D sticks are the controller's, not the mouse's
    h.idle = h.down.size || h.pull.some((p) => p > .05) || h.sticks.some((s) => s.lengthSq() > 0) ? 0 : h.idle + dt; h.busy = h.idle < 4
    this.shown = this.shown.map((v, i) => { const to = Math.max(this.pull[i], h.pull[i] < .03 ? 0 : h.pull[i]); return damp(v, to, to > v ? 45 : 16, dt) }); this.controller.feel.uPull.value.set(...this.shown)
  }

  // w: how much of the page is this section, s: scroll inside it, 0 to 3
  update(dt, time, w, s, aim, spin, rig, active) {
    this.w = w; const live = w > .5 && !active; this.read(dt)
    if (w <= 0) { if (this.fx.visible) { this.fx.visible = false; this.pose = null; this.stage = -1; this.controller.feel.uHotTrigger.value = this.controller.feel.uHotPad.value = 0; this.pull = [0, 0]; this.want = [0, 0]; this.embers.visible = false; this.tongues.forEach((j) => { j.material.uniforms.uPower.value = 0 }); this.ice = [0, 0]; this.controller.feel.uIce.value.set(0, 0); this.shards.visible = false; [...this.jets, ...this.more].forEach((j) => { j.material.uniforms.uPower.value = 0 }) } }
    if (live !== this.live) { this.live = live; this.el.classList.toggle('on', live); this.el.inert = !live; this.haptics.arm(live); if (!live) { this.up(); this.keys.clear(); this.closeMic(); this.haptics.stop() } }
    if (w <= 0) return
    this.fx.visible = true; this.enter(clamp(Math.floor(s + .5), 0, STAGES - 1)); this.born += dt
    const { stage, haptics } = this, ds = haptics.ds.device ? haptics.ds : null, feel = this.controller.feel, bob = this.calm ? 0 : 1
    const gp = this.gp, stick = (i) => Math.abs(gp?.axes[i] ?? 0) > .14 ? gp.axes[i] : 0
    if (live) {
      if ((this.tock = (this.tock ?? 0) + dt) > .4) { this.tock = 0; this.say() }
      // cross goes on, circle goes back
      const now = { cross: ds?.down.has('cross') || gp?.buttons[0]?.pressed, circle: ds?.down.has('circle') || gp?.buttons[1]?.pressed }
      if (this.pads.set && !this.asking) { if (now.cross && !this.pads.cross) this.go(stage + 1); if (now.circle && !this.pads.circle) this.go(stage - 1) }
      this.pads = { ...now, set: true }
    } else this.pads = {}

    // ---------- 1: triggers ----------
    const first = stage === TRIGGERS && live, K = this.keys, pads = this.hand.pull
    // keys have no pressure of their own: the longer they are held, the deeper
    this.keyed = this.keyed.map((v, i) => first && (K.has('Space') || K.has(i ? 'KeyE' : 'KeyQ')) ? Math.min(1, v ? v + dt * 1.2 : .6) : 0)
    this.pull = this.pull.map((v, i) => { const to = first ? Math.max(this.depth(i), this.keyed[i], pads[i] < .03 ? 0 : pads[i]) : 0
      if (to > .03 && this.want[i] <= .03) this.kick[i] = .12 // a motor needs a full shove to get going
      this.want[i] = to; this.kick[i] = Math.max(0, this.kick[i] - dt); return damp(v, to, to > v ? 45 : 16, dt) })
    this.ui.gauges.forEach((g, i) => { const n = Math.round(this.pull[i] * 100); if (g.shown !== n) { g.shown = n; g.style.setProperty('--pull', n / 100); g.querySelector('output').textContent = `${n}%` } })
    const [l, r] = this.pull
    // all the way down, it starts to freeze; let go and it slowly thaws
    this.ice = this.ice.map((v, i) => clamp(v + (first && this.want[i] > .97 ? dt / 3 : first ? -dt / 9 : -dt / 1.2), 0, 1))
    feel.uHotTrigger.value = damp(feel.uHotTrigger.value, stage === TRIGGERS ? w : 0, 6, dt)
    // ---------- 2: touchpad ----------
    const second = stage === TOUCH && live
    feel.uHotPad.value = damp(feel.uHotPad.value, stage === TOUCH ? w : 0, 6, dt)
    let pen = null, moved = 0
    if (second) {
      if (ds?.touch) pen = { x: (ds.touch.x * 2 - 1) * PAD.x, y: PAD.top + (PAD.bottom - PAD.top) * ds.touch.y }
      else if (stick(2) || stick(3)) pen = { x: stick(2) * PAD.x, y: (PAD.top + PAD.bottom) / 2 - stick(3) * .7 }
      else if (this.pointer || aim.mouse) { const p = this.spot(aim.uv); if (p && Math.abs(p.x) < 2.2 && p.y > 1.5 && p.y < 3.8) pen = { x: clamp(p.x, -PAD.x, PAD.x), y: clamp(p.y, PAD.bottom - .15, PAD.top) } }
    }
    const S = this.stroke; for (const p of S) p.life -= dt * 1.1
    while (S.length && S[0].life <= 0) S.shift()
    if (pen) {
      const last = S.at(-1), gap = this.pen && last ? Math.hypot(pen.x - last.x, pen.y - last.y) : 1
      if (!this.pen || gap > .1) { if (!this.pen && last) last.joined = 0; S.push({ x: pen.x, y: pen.y, life: 1, joined: 1 }); if (S.length > feel.uTrail.value.length) S.shift(); if (this.pen) moved = gap } else { last.life = 1 }
    }
    this.pen = pen; feel.uTrail.value.forEach((v, i) => { const p = S[i]; p ? v.set(p.x, p.y, Math.max(0, p.life), i < S.length - 1 ? p.joined : 0) : v.set(0, 0, 0, 0) })
    // ---------- 3: motion ----------
    const third = stage === MOTION
    const want = this.tiltTo ??= new THREE.Vector2()
    if (ds?.tilt) want.set(clamp(-ds.tilt.roll / .9, -1.4, 1.4), clamp(ds.tilt.pitch / .9, -1.2, 1.2)); else if (stick(0) || stick(1)) want.set(stick(0), -stick(1)); else if (this.phone && !aim.mouse) want.copy(this.phone); else want.copy(aim.look)
    this.tilt.lerp(third ? want : want.set(0, 0), 1 - Math.exp(-dt * 6))
    if (third && live && this.born > .35 && !this.calm) { this.spout = damp(this.spout, this.born < 2.4 ? 1 : 0, 6, dt); if (this.born < 2.3 && (this.drip = (this.drip ?? 0) - dt) < 0) { this.drip = .16; this.throwBots(1) } } else this.spout = damp(this.spout, 0, 8, dt)
    // ---------- 4: microphone ----------
    const fourth = stage === MIC && live; let heard = 0
    if (fourth && this.mic) { const { a, data } = this.mic; a.getFloatTimeDomainData(data); let sum = 0; for (const v of data) sum += v * v; heard = clamp((Math.sqrt(sum / data.length) - .025) * 7, 0, 1) }
    this.blow = damp(this.blow, fourth ? Math.max(this.grab || K.has('Space') ? .9 : 0, heard, ...pads) : 0, 9, dt)

    // the controller itself
    const to = this.target(), P = this.pose ??= { y: to.y, s: to.s, rx: to.rx, z: 0 }
    for (const k of ['y', 's', 'rx']) P[k] = damp(P[k], to[k], 4.5, dt)
    this.lift = damp(this.lift, (l + r) * .5, 6, dt)
    const jump = (stage === TRIGGERS ? Math.max(l, r) * .035 : stage === MIC ? this.blow * .03 : 0) * bob, mix = THREE.MathUtils.lerp, still = 1 - w
    rig.position.set(mix(rig.position.x, aim.look.x * .15 + this.tilt.x * .5 + Math.sin(time * 71) * jump, w), mix(rig.position.y, P.y + this.lift * .55 + Math.sin(time * 1.1) * .08 * bob + Math.cos(time * 83) * jump, w), 0)
    rig.scale.setScalar(mix(rig.scale.x, P.s, w))
    rig.rotation.set(
      mix(rig.rotation.x, P.rx - aim.look.y * .1 - this.tilt.y * .85 + spin.x - this.blow * .1, w),
      mix(rig.rotation.y, Math.PI * 4 + aim.look.x * .14 + this.tilt.x * .75 + spin.y, w),
      rig.rotation.z * still + ((r - l) * .2 - this.tilt.x * .7 + Math.sin(time * .7) * .015 * bob) * w)
    rig.updateMatrixWorld(true)

    // effects follow it
    const root = this.controller.root, v = new THREE.Vector3(), scale = rig.scale.x
    this.stood = root.matrixWorld.clone(); this.back = null // for finding the pointer on it
    { const e = this.ice.map((x) => 1 - (1 - x) ** 1.6); feel.uIce.value.set(...e); feel.uIceInv.value.copy(root.matrixWorld).invert(); this.shards.matrix.copy(root.matrixWorld); this.shards.matrixWorldNeedsUpdate = true; this.shards.grow(e) }
    this.jets.forEach((j, i) => {
      const u = j.material.uniforms; root.localToWorld(v.copy(GRIP[i])); j.visible = this.pull[i] > .02
      const long = Math.min(10 * scale, (v.y + this.size.h0 * .48) * 1.18) // the last part is only wisps, so the fire ends inside the screen
      j.position.copy(v); j.position.z -= .9 * scale; j.rotation.z = rig.rotation.z * .7 + (i ? .05 : -.05); j.scale.set(6.8 * scale, long, 1); u.uPower.value = this.pull[i]; u.uTime.value = time
      const f = this.tongues[i], n = f.material.uniforms; f.visible = j.visible; f.position.set(v.x, v.y - .1 * scale, v.z + 1.7 * scale); f.rotation.z = j.rotation.z; f.scale.set(5.2 * scale, long * .74, 1); n.uPower.value = this.pull[i]; n.uTime.value = time * 1.13
      for (const d of [-1, 1]) {
        const o = this.more[i * 2 + (d > 0 ? 1 : 0)], m = o.material.uniforms; o.visible = j.visible
        o.position.set(v.x + d * .42 * scale, v.y + .1 * scale, v.z - (1.1 + d * .1) * scale); o.rotation.z = j.rotation.z + d * .2; o.scale.set(6.4 * scale, long * (d === (i ? 1 : -1) ? .98 : .88), 1)
        m.uPower.value = this.pull[i]; m.uTime.value = time * (1.06 + d * .05)
      }
    })
    this.embers.run(dt, this.pull, root, scale, this.calm)
    { const u = this.curtain.material.uniforms; root.localToWorld(v.set(0, 3.25, .5)); this.curtain.visible = this.spout > .02; this.curtain.position.copy(v); this.curtain.rotation.z = Math.PI + rig.rotation.z; this.curtain.scale.set(4.1 * scale, 3.6 * scale, 1); u.uPower.value = this.spout * .72; u.uTime.value = time }
    let power = Math.max(l, r); this.light.position.set((r - l) * 2.4, rig.position.y - 3.4 * scale, 3)
    if (this.spout > .02 || this.blow > .02) { power = Math.max(this.spout, this.blow); this.light.position.copy(root.localToWorld(v.set(0, 2.6, 3))) }
    this.light.intensity = power * 16 * (.85 + Math.sin(time * 37) * .15)
    this.runTrails(third ? w : 0); this.runBots(dt); this.runDust(dt, scale)
    this.ring.position.copy(root.localToWorld(v.set(0, 0, 1.02))); this.ring.quaternion.copy(rig.quaternion); this.ring.scale.setScalar(scale); this.ring.visible = stage === MIC
    Object.assign(this.ring.material.uniforms.uOn, { value: damp(this.ring.material.uniforms.uOn.value, stage === MIC ? w : 0, 5, dt) }); this.ring.material.uniforms.uLevel.value = this.blow; this.ring.material.uniforms.uTime.value = time

    // ---------- and what your hands feel ----------
    if (!live) return
    this.turn.set(this.tilt.x, this.tilt.y).sub(this.was); this.was.copy(this.tilt)
    const swing = third ? clamp((this.turn.length() + (Math.abs(spin.vx) + Math.abs(spin.vy)) * dt * .4) / dt * .13, 0, 1) : 0
    haptics.triggers = first ? this.pull.map((p) => { const k = Math.round(p * 10) / 10; return p > .12 ? [6, Math.round(14 + k * 34), Math.round(25 + k * 200), 18] : [1, 18, 110] }) : null
    if (first) this.pull.forEach((p, i) => { const n = Math.round(p * 10); if (n !== this.notch[i]) { this.notch[i] = n; haptics.pulse(.12 + p * .3) } }) // a click for every tenth
    if (moved) { this.travel += moved; if (this.travel > .16) { this.travel = 0; haptics.pulse(.42) } }
    // strong from the first touch; all the way down, both motors give everything
    const motor = this.want.map((v, i) => v <= .03 ? 0 : this.kick[i] > 0 ? 1 : .6 + .4 * v), all = clamp((Math.max(...this.want) - .85) / .12, 0, 1)
    haptics.update(dt, Math.max(motor[0], all, swing, this.blow), Math.max(motor[1], all, swing * .8, this.blow * .8))
  }

  // what the pattern on the wall answers to, in screen heights from the middle
  backdrop(u, camera, dt) {
    const root = this.controller.root, v = new THREE.Vector3(), at = (o, x, y, z) => { root.localToWorld(v.set(x, y, z)).project(camera); o.set(v.x / 2 * camera.aspect, v.y / 2) }
    root.updateWorldMatrix(true, false)
    at(u.uGripL.value, GRIP[0].x, GRIP[0].y, GRIP[0].z); at(u.uGripR.value, GRIP[1].x, GRIP[1].y, GRIP[1].z); at(u.uMic.value, 0, 0, 1)
    const p = this.pen, w = u.uPoint.value.clone(); at(w, p ? p.x : 0, p ? p.y : (PAD.top + PAD.bottom) / 2, .8); u.uPoint.value.lerp(w, 1 - Math.exp(-dt * 12))
    u.uTouch.value = damp(u.uTouch.value, p ? 1 : 0, 5, dt); u.uPull.value.set(...this.pull); u.uTilt.value.copy(this.tilt); u.uLevel.value = this.blow
    u.uStage.value = damp(u.uStage.value, Math.max(0, this.stage), 5, dt)
  }
  runTrails(on) {
    const eye = this.camera.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), root = this.controller.root
    this.trails.forEach((m, i) => {
      const at = root.localToWorld(WING[i].clone()), list = m.points, last = list[0]; m.material.uniforms.uOn.value = on; m.visible = on > .01
      if (!m.visible) { list.length = 0; return }
      for (const p of list) p.age -= .014
      if (!last || last.p.distanceTo(at) > .05) { list.unshift({ p: at, age: 1 }); if (list.length > LONG) list.pop() }
      const pos = m.geometry.attributes.position, age = m.geometry.attributes.aAge
      for (let k = 0; k < LONG; k++) {
        const q = list[Math.min(k, list.length - 1)], n = list[Math.min(k + 1, list.length - 1)], o = list[Math.max(0, Math.min(k, list.length - 1) - 1)]
        a.subVectors(o.p, n.p); b.subVectors(eye, q.p); c.crossVectors(a, b); c.lengthSq() > 1e-9 ? c.normalize() : c.set(0, 1, 0); c.multiplyScalar(.17 * (.35 + Math.max(0, q.age) * .65))
        pos.setXYZ(k * 2, q.p.x - c.x, q.p.y - c.y, q.p.z - c.z); pos.setXYZ(k * 2 + 1, q.p.x + c.x, q.p.y + c.y, q.p.z + c.z)
        const f = k >= list.length - 1 ? 0 : Math.max(0, q.age) * Math.min(1, k / 5); age.setX(k * 2, f); age.setX(k * 2 + 1, f)
      }
      pos.needsUpdate = age.needsUpdate = true
    })
  }
  runBots(dt) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(); let any = false
    this.bots.list.forEach((b, i) => {
      if (b.life > 0) { b.v.y -= 9 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt; if (b.p.y < -this.size.h0 * .75) b.life = 0; b.age = Math.min(1, (b.age ?? 0) + dt * 5); any = true } else b.age = 0
      this.bots.setMatrixAt(i, m.compose(b.p, q.setFromEuler(b.r), s.setScalar(b.life > 0 ? b.size * b.age : 0)))
    })
    this.bots.visible = any; this.bots.instanceMatrix.needsUpdate = true
  }
  runDust(dt, scale) {
    const d = this.dust, pos = d.geometry.attributes.position, life = d.geometry.attributes.aLife, v = d.v, root = this.controller.root, o = new THREE.Vector3()
    let any = false; for (let i = 0; i < d.n; i++) { const a = life.getX(i); if (a <= 0) continue; any = true; const k = i * 3, drag = Math.exp(-dt * 1.7); v[k] *= drag; v[k + 1] = v[k + 1] * drag + dt * .5; v[k + 2] *= drag; pos.setXYZ(i, pos.getX(i) + v[k] * dt, pos.getY(i) + v[k + 1] * dt, pos.getZ(i) + v[k + 2] * dt); life.setX(i, a - dt * .75) }
    for (let n = this.blow > .06 ? Math.ceil(this.blow * 800 * dt * (.5 + Math.random())) : 0; n--;) {
      const i = d.next = (d.next + 1) % d.n, k = i * 3, x = Math.random() * 2 - 1, f = this.blow * (2.5 + Math.random() * 6) * scale * 1.6
      root.localToWorld(o.set(x * .42, 1.18 + Math.random() * .14, 1.12)); pos.setXYZ(i, o.x, o.y, o.z); life.setX(i, .6 + Math.random() * .4); v[k] = (x * .75 + (Math.random() - .5) * .5) * f; v[k + 1] = (.75 + Math.random() * .4) * f; v[k + 2] = Math.random() * 3; any = true
    }
    d.visible = any; pos.needsUpdate = life.needsUpdate = true
  }
}
