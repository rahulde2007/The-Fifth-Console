// The how-to-play card beside the TV and the reminders shown during the game.
const LISTS = {
  keyboard: [[['W', 'A', 'S', 'D'], 'Run'], [['Shift'], 'Sprint'], [['Space'], 'Pass, or switch player'], [['Left click'], 'Hold and release to shoot, or tackle'], [['E'], 'Long ball'], [['Esc'], 'Pause']],
  pad: (n) => [[['Left stick'], 'Run'], [[n ? 'R2' : 'RT'], 'Sprint'], [[n ? '✕' : 'A'], 'Pass, or switch player'], [[n ? '○' : 'B'], 'Hold and release to shoot, or tackle'], [[n ? '△' : 'Y'], 'Long ball'], [[n ? 'Options' : 'Menu'], 'Pause']],
}
const SHORT = ['Run', 'Sprint', 'Pass / switch', 'Shoot / tackle', 'Long ball', 'Pause']
const make = (tag, ...kids) => { const el = document.createElement(tag); el.append(...kids); return el }
const keys = (list) => list.map((k) => make('kbd', k))

export class HowTo {
  constructor(start) {
    this.el = document.querySelector('#howto'); this.strip = document.querySelector('#hints')
    this.el.querySelector('button').addEventListener('click', start)
    this.show(null)
  }
  // pad: null, 'PlayStation', 'Xbox' or 'Gamepad'
  show(pad) {
    const list = pad ? LISTS.pad(pad === 'PlayStation') : LISTS.keyboard
    this.el.querySelector('h3').textContent = pad ? `${pad === 'Gamepad' ? 'Controller' : `${pad} controller`} connected` : 'Play with keyboard and mouse'
    this.el.querySelector('dl').replaceChildren(...list.flatMap(([k, what]) => [make('dt', ...keys(k)), make('dd', what)]))
    this.el.querySelector('.tip').textContent = pad ? 'Press any button to start. Keyboard and mouse work too.' : 'Have a PS5 or Xbox controller? Connect it and press any button.'
    const items = list.map(([k], i) => make('li', ...keys(k), SHORT[i]))
    this.strip.replaceChildren(make('ul', ...items.slice(0, 3)), make('ul', ...items.slice(3)))
  }
  card(on) { if (on !== this.shown) { this.shown = on; this.el.classList.toggle('on', on); this.el.inert = !on } }
  playing(on) { this.strip.classList.toggle('on', on) }
}
