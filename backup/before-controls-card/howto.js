// The how-to-play card beside the TV and the reminders shown during the game.
const MOUSE = '<svg class="mouse" viewBox="0 0 34 46" width="34" height="46" aria-hidden="true"><path d="M16 2v17H3v-4A13 13 0 0 1 16 2z" fill="#0657da"/><rect x="2" y="1.5" width="30" height="43" rx="15" fill="none" stroke="currentColor" stroke-width="3"/><path d="M17 2v18M3 20h28" stroke="currentColor" stroke-width="3"/></svg>'
const make = (tag, cls, ...kids) => { const el = document.createElement(tag); if (cls) el.className = cls; el.append(...kids); return el }
const key = (label, cls = '') => make('kbd', cls, label)
const mouse = () => { const el = make('span', ''); el.innerHTML = MOUSE; el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Left click'); return el }
const arrows = () => make('span', 'wasd', key('W'), key('A'), key('S'), key('D'))
const PAD = { PlayStation: ['✕', '○', 'R2', 'Options'], Xbox: ['A', 'B', 'RT', 'Menu'], Gamepad: ['A', 'B', 'RT', 'Start'] }

// what each control looks like, what it does, and a little more about it
const list = (pad) => {
  if (!pad) return [[arrows(), 'Run', 'Arrow keys work too'], [mouse(), 'Shoot', 'Or press Enter'], [key('Space', 'wide'), 'Pass', 'Steals the ball when you defend'], [key('Shift', 'mid'), 'Sprint']]
  const [a, b, r] = PAD[pad], face = (t, c) => key(t, `face ${c}`)
  return [[key('L', 'stick'), 'Run', 'Left stick'], [face(b, 'red'), 'Shoot'], [face(a, 'blue'), 'Pass', 'Steals the ball when you defend'], [key(r, 'mid'), 'Sprint']]
}

export class HowTo {
  constructor(start) {
    this.el = document.querySelector('#howto'); this.strip = document.querySelector('#hints')
    this.el.querySelector('button').addEventListener('click', start)
    this.show(null)
  }
  // pad: null, 'PlayStation', 'Xbox' or 'Gamepad'
  show(pad) {
    this.el.querySelector('h3').textContent = pad ? `${pad === 'Gamepad' ? 'Controller' : `${pad} controller`} connected` : 'Four controls, that’s it'
    this.el.querySelector('dl').replaceChildren(...list(pad).map(([k, what, more]) => make('div', '', make('dt', '', k), make('dd', '', make('b', '', what), ...(more ? [make('small', '', more)] : [])))))
    this.el.querySelector('.tip').textContent = pad ? 'Press any button to start.' : 'Got a PS5 or Xbox controller? Plug it in.'
    const items = list(pad).map(([k, what]) => make('li', '', k, what))
    this.strip.replaceChildren(make('ul', '', ...items.slice(0, 2)), make('ul', '', ...items.slice(2), make('li', '', key(pad ? PAD[pad][3] : 'Esc'), 'Pause')))
  }
  // names for the prompts inside the game
  keys(pad) { const p = PAD[pad]; return p ? { move: 'LEFT STICK', pass: p[0], shoot: p[1] } : { move: 'W A S D', pass: 'SPACE', shoot: 'CLICK' } }
  card(on) { if (on !== this.shown) { this.shown = on; this.el.classList.toggle('on', on); this.el.inert = !on } }
  playing(on) { this.strip.classList.toggle('on', on) }
}
