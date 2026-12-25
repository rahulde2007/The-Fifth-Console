// The how-to-play card beside the TV and the reminders shown during the game.
const SVG = {
  // a wheel mouse seen from above, left button lit
  mouse: '<svg class="mouse" viewBox="0 0 48 70" aria-hidden="true"><rect x="1" y="4" width="46" height="66" rx="23" fill="#8f98ab"/><rect x="1" y="1" width="46" height="65" rx="23" fill="#f3f5fa"/><path class="lit" d="M22.9 1.02V28H1v-4C1 11.700 10.700 1.500 22.900 1.020z"/><path d="M25.100 1.020V28H47v-4C47 11.700 37.300 1.500 25.100 1.020z" fill="#fff"/><path d="M24 1v27M1 28.800h46" stroke="#b9c1d2" stroke-width="1.600"/><rect x="20" y="9" width="8" height="14" rx="4" fill="#0a0a0f"/><path d="M22 13.200h4M22 16h4M22 18.800h4" stroke="#6d7587" stroke-width="1.200"/></svg>',
  // a thumbstick with the four ways it moves
  stick: '<svg class="pad" viewBox="0 0 72 72" aria-hidden="true"><path d="M36 1l6 7H30zM36 71l6-7H30zM1 36l7-6v12zM71 36l-7-6v12z" fill="#00d9ff"/><circle cx="36" cy="36" r="25" fill="#05060a"/><circle cx="36" cy="37.500" r="19.500" fill="#1d2029"/><circle cx="36" cy="35" r="19.500" fill="#525a6d"/><circle cx="36" cy="35" r="14.500" fill="#2e323e"/><circle cx="36" cy="35" r="14.500" fill="none" stroke="#6d7587" stroke-width="1.200"/></svg>',
  shift: '<svg class="glyph" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2l5.700 6H10.600v5.200H5.400V8H2.300z" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3.500 2.200v11.600a.8.8 0 0 0 1.200.7l9.400-5.800a.8.8 0 0 0 0-1.400L4.700 1.500a.8.8 0 0 0-1.200.7z" fill="currentColor"/></svg>',
}
const FACE = {
  cross: ['#7fb2ff', '<path d="M24 24l16 16M40 24L24 40"/>'], circle: ['#ff6b81', '<circle cx="32" cy="32" r="9.500"/>'],
  a: ['#5fd068', '<path d="M24.500 41L32 22.500 39.500 41M27.200 35h9.600"/>'], b: ['#ff6b6b', '<path d="M26 23v18h7.200a4.900 4.900 0 0 0 0-9.800H26h6.300a4.100 4.100 0 0 0 0-8.200z"/>'],
}
const face = (name) => `<svg class="pad" viewBox="0 0 64 66" aria-hidden="true"><circle cx="32" cy="35" r="29" fill="#05060a"/><circle cx="32" cy="32" r="28" fill="#2e323e"/><circle cx="32" cy="31" r="25" fill="#3b404e"/><g fill="none" stroke="${FACE[name][0]}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${FACE[name][1]}</g></svg>`

const make = (tag, cls, ...kids) => { const el = document.createElement(tag); if (cls) el.className = cls; el.append(...kids); return el }
const draw = (svg, label) => { const el = make('span', 'icon'); el.innerHTML = svg; el.setAttribute('role', 'img'); el.setAttribute('aria-label', label); return el }
const key = (label, code, cls = '') => { const el = make('kbd', cls, label); if (code) el.dataset.key = code; return el }
const wasd = () => make('span', 'wasd', ...'WASD'.split('').map((k) => key(k, `Key${k}`)))
const mouse = () => { const el = draw(SVG.mouse, 'Left click'); el.dataset.key = 'mouse'; return el }
const shift = () => { const el = key('', 'Shift', 'mid'); el.innerHTML = `${SVG.shift}Shift`; return el }

const PAD = {
  PlayStation: { pass: ['cross', '✕'], shoot: ['circle', '○'], run: 'R2', pause: 'Options' },
  Xbox: { pass: ['a', 'A'], shoot: ['b', 'B'], run: 'RT', pause: 'Menu' },
  Gamepad: { pass: ['a', 'A'], shoot: ['b', 'B'], run: 'RT', pause: 'Start' },
}
// control, what it does, the other way to do it
const list = (pad) => {
  const p = PAD[pad]
  return p
    ? [[draw(SVG.stick, 'Left stick'), 'Run', 'Left stick'], [draw(face(p.shoot[0]), p.shoot[1]), 'Shoot', 'Hold for power'], [draw(face(p.pass[0]), p.pass[1]), 'Pass', 'or steal the ball'], [key(p.run, '', 'trigger'), 'Sprint', 'Hold']]
    : [[wasd(), 'Run', 'or arrow keys'], [mouse(), 'Shoot', 'or Enter'], [key('Space', 'Space', 'wide'), 'Pass', 'or steal the ball'], [shift(), 'Sprint', 'Hold']]
}

export class HowTo {
  constructor(start) {
    this.el = document.querySelector('#howto'); this.strip = document.querySelector('#hints')
    const button = this.el.querySelector('button'); button.innerHTML = `${SVG.play}<span>Play now</span>`; button.addEventListener('click', start)
    // keys on screen go down with the real ones
    const press = (code, on) => this.strip.querySelectorAll(`[data-key="${code}"]`).forEach((k) => k.classList.toggle('down', on))
    const name = (e) => ({ ArrowUp: 'KeyW', ArrowLeft: 'KeyA', ArrowDown: 'KeyS', ArrowRight: 'KeyD', ShiftLeft: 'Shift', ShiftRight: 'Shift' })[e.code] ?? e.code
    addEventListener('keydown', (e) => press(name(e), true)); addEventListener('keyup', (e) => press(name(e), false))
    addEventListener('pointerdown', (e) => { if (e.button === 0) press('mouse', true) }); addEventListener('pointerup', () => press('mouse', false))
    addEventListener('blur', () => this.strip.querySelectorAll('.down').forEach((k) => k.classList.remove('down')))
    this.show(null)
  }
  // pad: null, 'PlayStation', 'Xbox' or 'Gamepad'
  show(pad, run) {
    if (run) PAD.Gamepad.run = run // the name printed on this one
    this.el.querySelector('h3').textContent = pad ? 'Controller connected' : 'How to play'
    this.el.querySelector('dl').replaceChildren(...list(pad).map(([k, what, more]) => make('div', '', make('dt', '', k), make('dd', '', make('b', '', what), ...(more ? [make('small', '', more)] : [])))))
    this.el.querySelector('.tip').textContent = pad ? `Press ${PAD[pad].pause} to play or pause` : 'PS5 and Xbox controllers work too'
    const items = list(pad).map(([k, what]) => make('li', '', k, what))
    this.strip.replaceChildren(make('ul', '', ...items.slice(0, 2)), make('ul', '', ...items.slice(2), make('li', '', key(pad ? PAD[pad].pause : 'Esc', 'Escape'), 'Pause')))
  }
  // names for the prompts inside the game
  keys(pad) { const p = PAD[pad]; return p ? { move: 'LEFT STICK', pass: p.pass[1], shoot: p.shoot[1], start: `PRESS ${p.pause.toUpperCase()}` } : { move: 'W A S D', pass: 'SPACE', shoot: 'CLICK', start: 'CLICK' } }
  card(on) { if (on !== this.shown) { this.shown = on; this.el.classList.toggle('on', on); this.el.inert = !on } }
  playing(on) { this.strip.classList.toggle('on', on) }
}
