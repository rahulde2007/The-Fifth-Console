// Makes real things shake: a DualSense (over WebHID, triggers included), any other
// gamepad, a phone, or the trackpad of a Mac.
//
// Trackpads: browsers have no API for them. Safari on a Mac does play a real haptic
// tick when an <input switch> flips under a pressed, moving pointer, so an invisible
// one rides under the pointer and slides from side to side whenever a tick is due.
// While developing on a Mac, tools/feel.swift does all this directly, in any browser.
import { depth } from './pads.js'

const UA = navigator.userAgent
export const MAC = /Macintosh/.test(UA) && !navigator.maxTouchPoints
const SAFARI = /Version\/[\d.]+.*Safari/.test(UA) && !/Chrome|Chromium|Edg/.test(UA)
const hasSwitch = 'switch' in HTMLInputElement.prototype
const WIDE = 60, TALL = 24

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n })
export const crc32 = (bytes) => { let c = ~0; for (const b of bytes) c = c >>> 8 ^ TABLE[(c ^ b) & 255]; return ~c >>> 0 }

// Sony's controller, spoken to directly. Offsets follow Linux's hid-playstation driver.
export class DualSense {
  static get possible() { return 'hid' in navigator }
  static filters = [0x0ce6, 0x0df2].map((productId) => ({ vendorId: 0x054c, productId }))
  constructor() {
    this.device = null; this.l2 = this.r2 = 0; this.touch = null; this.tilt = null; this.down = new Set(); this.sticks = [0, 0, 0, 0]; this.seq = 0; this.sent = ''; this.at = 0; this.busy = false
    if (!DualSense.possible) return
    navigator.hid.addEventListener('disconnect', ({ device }) => { if (device === this.device) this.device = null })
    // allowed on an earlier visit: no need to ask again
    navigator.hid.getDevices().then((l) => { const d = l.find((d) => d.vendorId === 0x054c && DualSense.filters.some((f) => f.productId === d.productId)); if (d) return this.open(d) }).catch(() => {})
    addEventListener('pagehide', () => this.send(0, 0, null, true))
  }
  async ask() { const [d] = await navigator.hid.requestDevice({ filters: DualSense.filters }); if (d) await this.open(d) }
  async open(d) {
    if (!d.opened) await d.open()
    this.wireless = d.collections.some((c) => c.outputReports?.some((r) => r.reportId === 0x31))
    if (this.wireless) await d.receiveFeatureReport(0x05).catch(() => {}) // switches it to full reports
    d.addEventListener('inputreport', (e) => this.read(e.reportId, e.data))
    this.device = d; this.sent = ''
  }
  read(id, v) {
    const o = id === 0x31 ? 1 : 0
    if (id !== 0x31 && !(id === 0x01 && v.byteLength > 40)) return
    this.l2 = v.getUint8(o + 4) / 255; this.r2 = v.getUint8(o + 5) / 255
    const face = v.getUint8(o + 7); this.down.clear()
    const more = v.getUint8(o + 8), last = v.getUint8(o + 9), hat = face & 15, on = (yes, name) => { if (yes) this.down.add(name) }
    ;['square', 'cross', 'circle', 'triangle'].forEach((n, i) => on(face & 16 << i, n)); on(hat === 7 || hat < 2, 'up'); on(hat > 0 && hat < 4, 'right'); on(hat > 2 && hat < 6, 'down'); on(hat > 4 && hat < 8, 'left')
    ;['l1', 'r1', '', '', 'create', 'options', 'l3', 'r3'].forEach((n, i) => on(n && more & 1 << i, n)); ['home', 'pad', 'mute'].forEach((n, i) => on(last & 1 << i, n))
    this.sticks = [0, 1, 2, 3].map((i) => v.getUint8(o + i) / 127.5 - 1)
    // which way is down, from the accelerometer: steady, and it cannot drift
    const x = v.getInt16(o + 21, true), y = v.getInt16(o + 23, true), z = v.getInt16(o + 25, true)
    this.tilt = { roll: Math.atan2(x, Math.hypot(y, z)), pitch: Math.atan2(z, y) }
    const t = o + 32, a = v.getUint8(t + 2)
    this.touch = v.getUint8(t) & 128 ? null : { x: (v.getUint8(t + 1) | (a & 15) << 8) / 1920, y: (a >> 4 | v.getUint8(t + 3) << 4) / 1080 }
  }
  // the bytes for one report; triggers: [L2, R2], each [mode, ...numbers]
  report(left, right, triggers) {
    const c = new Uint8Array(47)
    c[0] = 0x0f; c[2] = right * 255; c[3] = left * 255 // both motors and both triggers
    c.set(triggers?.[1] ?? [0], 10); c.set(triggers?.[0] ?? [0], 21)
    if (!this.wireless) return [0x02, c]
    const b = new Uint8Array(77); b[0] = (this.seq = this.seq + 1 & 15) << 4; b[1] = 0x10; b.set(c, 2)
    new DataView(b.buffer).setUint32(73, crc32([0xa2, 0x31, ...b.subarray(0, 73)]), true)
    return [0x31, b]
  }
  send(left, right, triggers, now) {
    if (!this.device?.opened) return
    const key = [Math.round(left * 24), Math.round(right * 24), triggers].join(), t = performance.now()
    if (key === this.sent || !now && (this.busy || t - this.at < 25)) return
    this.sent = key; this.at = t; this.busy = true
    this.device.sendReport(...this.report(left, right, triggers)).catch(() => {}).finally(() => { this.busy = false })
  }
}

// ShanWan's chip, inside many Ant Esports and Redgear pads. Browsers give these no
// rumble of their own, but the chip takes a plain 8-byte command:
// rumble, 8, right motor, left motor, how long (255: until told otherwise), 0, 0, 0.
export class ShanWan {
  static filters = [{ vendorId: 0x2563 }]
  constructor() {
    this.device = null; this.raw = [0, 0]; this.feel = { analog: [false, false], since: [0, 0] }; this.sent = ''; this.at = 0; this.busy = false
    addEventListener('pagehide', () => this.send(0, 0, true))
    this.helper = false // the dev server can reach the pad by itself
    import.meta.hot?.on('k3:pad', ({ on }) => { this.helper = on; this.raw = [0, 0] }); import.meta.hot?.on('k3:press', ({ raw }) => { if (!this.device) this.raw = raw }); import.meta.hot?.send('k3:hello')
    if (!DualSense.possible) return
    navigator.hid.addEventListener('disconnect', ({ device }) => { if (device === this.device) { this.device = null; this.raw = [0, 0] } })
    const find = () => navigator.hid.getDevices().then((l) => { const d = l.find((d) => ShanWan.fits(d)); if (d && !this.device) return this.open(d) }).catch(() => {})
    find(); navigator.hid.addEventListener('connect', find) // allowed once, remembered from then on
  }
  // how far each trigger is pulled, or null while the chip reports neither
  get pull() { const t = this.raw.map((v, i) => depth(this.feel, i, v, performance.now())); return t[0] || t[1] ? t : null }
  get ready() { return !!this.device || this.helper }
  static fits(d) { return d.vendorId === 0x2563 && d.collections.some((c) => c.outputReports?.some((r) => r.reportId === 0)) }
  async open(d) {
    if (!d.opened) await d.open()
    d.addEventListener('inputreport', ({ data: v }) => { // the last two pressure bytes belong to the triggers
      if (v.byteLength < 19) return
      this.raw = [6, 7].map((bit, i) => v.getUint8(17 + i) / 255 || (v.getUint8(0) >> bit & 1))
    })
    this.device = d; this.sent = ''
  }
  send(left, right, now) {
    if (!this.ready) return
    const b = Uint8Array.of(2, 8, right * 255, left * 255, 255, 0, 0, 0), key = b.map((x) => x >> 3).join(), t = performance.now()
    clearTimeout(this.rest); if (left || right) this.rest = setTimeout(() => this.send(0, 0, true), 250) // never left running
    // said again while it lasts, or the motors would be switched off as forgotten
    if (key === this.sent && !now && !((left || right) && t - this.at > 120) || !now && (this.busy || t - this.at < 16)) return
    this.sent = key; this.at = t
    if (!this.device) return import.meta.hot?.send('k3:rumble', { l: left, r: right })
    this.busy = true
    this.device.sendReport(0, b).catch(() => { this.sent = '' }).finally(() => { this.busy = false })
  }
}

export class Haptics {
  constructor() {
    this.ds = new DualSense(); this.sw = new ShanWan(); this.left = this.right = 0; this.triggers = null; this.due = 0; this.last = 0; this.ran = false; this.ticks = 0
    this.lever = null
    if (MAC && SAFARI && hasSwitch) {
      const el = this.lever = document.createElement('input'); el.type = 'checkbox'; el.setAttribute('switch', ''); el.tabIndex = -1; el.setAttribute('aria-hidden', 'true')
      el.style.cssText = `position:fixed;left:0;top:0;z-index:1;margin:0;width:${WIDE}px;height:${TALL}px;opacity:0;cursor:grab;display:none;touch-action:none`
      this.side = -1; this.x = this.y = 0; this.pressed = false
      el.addEventListener('click', (e) => e.preventDefault())
      addEventListener('pointermove', (e) => this.carry(e.clientX, e.clientY)); addEventListener('pointerdown', (e) => { this.pressed = e.target === el })
      for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => { this.pressed = false })
      document.body.append(el)
    }
  }
  // how the visitor will feel it
  get kind() {
    if (this.ds.device) return 'dualsense'
    if (this.sw.ready) return 'gamepad'
    if ([...navigator.getGamepads?.() ?? []].some((p) => p?.connected && p.vibrationActuator)) return 'gamepad'
    if (this.lever) return 'trackpad'
    if (MAC) return import.meta.hot ? 'helper' : 'mac'
    return navigator.vibrate && navigator.maxTouchPoints ? 'phone' : ''
  }
  // asks the browser for the controller itself; buzzes when it works
  async ask(filters = [...DualSense.filters, ...ShanWan.filters]) {
    const [d] = await navigator.hid.requestDevice({ filters })
    if (!d) return ''
    if (d.vendorId === 0x054c) await this.ds.open(d)
    else if (ShanWan.fits(d)) { await this.sw.open(d); this.sw.send(1, 1, true) } else return 'mode'
    return 'ok'
  }
  // Most pads just work. For one the browser cannot shake itself, this is the chip to ask
  // for, or null when there is nothing to ask.
  get locked() {
    if (!DualSense.possible || navigator.maxTouchPoints || this.sw.ready || this.ds.device) return null
    const pads = [...navigator.getGamepads?.() ?? []].filter((p) => p?.connected)
    if (pads.some((p) => p.vibrationActuator)) return null
    for (const { id } of pads) {
      const m = id.match(/vendor: *([0-9a-f]{4}) *product: *([0-9a-f]{4})/i) ?? id.match(/^([0-9a-f]{4})-([0-9a-f]{4})/i), f = m && { vendorId: parseInt(m[1], 16), productId: parseInt(m[2], 16) }
      if (f && [...DualSense.filters, ...ShanWan.filters].some((k) => k.vendorId === f.vendorId && (k.productId ?? f.productId) === f.productId)) return [f]
    }
    return null
  }
  // Switches vibration on without anyone looking for a button. Browsers insist on one
  // click and one yes for a locked pad, so the first click anywhere on the page is used.
  // around(open) runs the browser's question; say(text) shows a short message, '' hides it
  auto(say, around = (open) => open()) {
    let tried = false, asking = false, timer
    const tell = (text, ms) => { clearTimeout(timer); say(text); if (ms) timer = setTimeout(() => say(''), ms) }
    const hint = () => { if (!tried && !asking) tell(this.locked ? 'Controller connected. Click anywhere and choose Connect to feel it.' : '') }
    addEventListener('gamepadconnected', ({ gamepad }) => setTimeout(() => {
      hint()
      if (this.sw.ready) this.sw.send(.8, .8, true); else gamepad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 220, strongMagnitude: .8, weakMagnitude: .8 })?.catch?.(() => {})
    }, 700))
    addEventListener('gamepaddisconnected', () => setTimeout(hint, 300))
    addEventListener('click', (e) => {
      const filters = this.locked
      if (!filters || tried || asking || !e.isTrusted || e.target.closest?.('a, #feel .link')) return
      asking = true; tell('')
      // after the click has done its own job
      setTimeout(() => around(() => this.ask(filters)).then((how) => { tried = how !== 'ok'; if (how === 'ok') { tell('Vibration is on.', 2600) } }).catch((e) => { tried = true; console.warn('No vibration:', e.message) }).finally(() => { asking = false }))
    }, true)
  }
  // for the match, which keeps its own time
  play(left, right) { if (this.ds.device) this.ds.send(left, right, null); else if (this.sw.ready) this.sw.send(left, right) }
  arm(on) { if (this.lever) this.lever.style.display = on ? 'block' : 'none' }
  carry(x, y) { this.x = x; this.y = y; if (this.lever) this.lever.style.transform = `translate(${x - WIDE / 2 - (this.pressed ? this.side * WIDE * .32 : 0)}px,${y - TALL / 2}px)` }
  // one click of the trackpad
  tick() {
    this.ticks++
    if (this.lever) { if (this.pressed) { this.side *= -1; this.carry(this.x, this.y) } } else if (MAC) import.meta.hot?.send('k3:tick')
  }
  pulse(k) { this.left = Math.max(this.left, k); this.right = Math.max(this.right, k); this.due = Math.max(this.due, 1) }
  // once a frame, with how hard each side shakes (0 to 1)
  update(dt, left, right) {
    this.left = Math.max(left, this.left - dt * 9); this.right = Math.max(right, this.right - dt * 9)
    const l = Math.min(1, this.left), r = Math.min(1, this.right), k = Math.max(l, r), t = performance.now()
    this.due = Math.min(2, k > .04 ? this.due + dt * (6 + k * 24) : this.due)
    if (this.due >= 1) { this.due -= 1; this.tick() }
    if (this.ds.device) return this.ds.send(l, r, this.triggers)
    if (this.sw.ready) return this.sw.send(k > .04 ? l : 0, k > .04 ? r : 0)
    if (k > .04) {
      if (t - this.last < 80) return
      this.last = t; this.ran = true
      for (const p of navigator.getGamepads?.() ?? []) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 130, strongMagnitude: l, weakMagnitude: r })?.catch?.(() => {})
      if (navigator.maxTouchPoints && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(Math.round(12 + k * 45))
    } else if (this.ran) { this.ran = false; for (const p of navigator.getGamepads?.() ?? []) p?.vibrationActuator?.reset?.()?.catch?.(() => {}) }
  }
  stop() { this.left = this.right = this.due = 0; this.triggers = null; this.ds.send(0, 0, null, true); this.sw.send(0, 0, true); this.update(0, 0, 0) }
}
