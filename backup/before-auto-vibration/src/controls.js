// Keyboard, mouse and gamepad, all turned into the same few controller buttons.
import { readPad } from './pads.js'

const MOVE = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
const KEYS = { Space: 'cross', Enter: 'circle', KeyK: 'circle', KeyJ: 'cross', KeyE: 'triangle', KeyF: 'square', KeyQ: 'switch' }
const PAD = { 0: 'cross', 1: 'circle', 2: 'square', 3: 'triangle', 4: 'switch' } // standard mapping: PS5 and Xbox alike
const START = 9 // the only button that starts, pauses and resumes

export class Controls {
  // on: { ready() → may a key start the game?, start, stop, over() → is the match finished?, again, press(name), lift(name), pad(name | null) }
  constructor(on) {
    this.on = on; this.active = false; this.source = 'keyboard'
    this.x = this.y = this.rx = this.ry = 0; this.sprint = false; this.mouse = null
    this.held = new Set(); this.was = []; this.name = null; this.busy = 0
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const { code } = e
      if (!this.active) { if (code.startsWith('Key') && MOVE[code] && on.ready()) { this.held.add(code); this.source = 'keyboard'; on.start() } return }
      if (code === 'Escape' || code === 'KeyP') return on.stop()
      if (!MOVE[code] && !KEYS[code] && !code.startsWith('Shift')) return
      e.preventDefault(); this.source = 'keyboard'
      if (e.repeat) return
      this.held.add(code); if (KEYS[code]) on.press(KEYS[code])
    })
    addEventListener('keyup', ({ code }) => { if (this.held.delete(code) && KEYS[code] && this.active) on.lift(KEYS[code]) })
    addEventListener('blur', () => { this.held.clear(); if (this.active) on.stop() })
    addEventListener('gamepadconnected', () => this.poll()); addEventListener('gamepaddisconnected', () => { this.was = []; this.poll() })
  }

  isDown(name) { return [...this.held].some((c) => KEYS[c] === name) || !!this.was[Object.keys(PAD).find((k) => PAD[k] === name)] }

  // call once a frame
  poll() {
    const pad = readPad()
    this.pad = pad
    const name = pad ? /054c|dualsense|dualshock|playstation|wireless controller/i.test(pad.id) ? 'PlayStation' : /xbox|045e|xinput/i.test(pad.id) ? 'Xbox' : 'Gamepad' : null
    const run = name === 'Gamepad' ? pad.labels[1] : null
    if (name !== this.name || run !== this.run) { this.name = name; this.run = run; this.on.pad(name, run) }
    let x = 0, y = 0
    for (const c of this.held) if (MOVE[c]) { x += MOVE[c][0]; y += MOVE[c][1] }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l }
    this.sprint = this.held.has('ShiftLeft') || this.held.has('ShiftRight'); this.rx = this.ry = 0
    if (pad) {
      const dead = (a, b) => { const l = Math.hypot(a, b); return l < .16 ? [0, 0] : [a / l * Math.min(1, (l - .16) / .8), -b / l * Math.min(1, (l - .16) / .8)] }
      const down = pad.buttons.map((b) => b.pressed || b.value > .4), [px, py] = dead(pad.axes[0], pad.axes[1]); [this.rx, this.ry] = dead(pad.axes[2] ?? 0, pad.axes[3] ?? 0)
      const dx = (down[15] ? 1 : 0) - (down[14] ? 1 : 0), dy = (down[12] ? 1 : 0) - (down[13] ? 1 : 0)
      if (px || py || dx || dy) { x = px || dx; y = py || dy; this.source = 'gamepad' }
      if (down[7] || down[5]) this.sprint = true
      if (Object.keys(PAD).some((i) => down[i])) this.busy = performance.now()
      down.forEach((d, i) => {
        if (d === !!this.was[i]) return
        if (d) this.source = 'gamepad'
        if (i === START) {
          // some pads send Start along with another button; that is not someone pausing
          if (!d || performance.now() - this.busy < 350) return
          if (this.active) this.on.over() ? this.on.again() : this.on.stop(); else if (this.on.ready()) this.on.start()
        } else if (PAD[i] && this.active && !this.on.over()) d ? this.on.press(PAD[i]) : this.on.lift(PAD[i])
      })
      this.was = down
    }
    this.x = x; this.y = y
  }
  // the pointer only aims for people using a mouse
  get input() { return { x: this.x, y: this.y, sprint: this.sprint, mouse: this.source === 'keyboard' ? this.mouse : null } }

  buzz(k) {
    if (this.source === 'gamepad' && k > .05) this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 60 + k * 260, strongMagnitude: Math.min(1, k), weakMagnitude: Math.min(1, k * .7) })?.catch?.(() => {})
  }
}
