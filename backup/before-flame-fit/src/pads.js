// Any gamepad, read as if it were a standard one: face buttons 0 to 3, triggers 6 and 7,
// sticks on axes 0 to 3. Browsers only do this for controllers they know.
//
// Button numbers by standard position. "android": pads that call themselves an Android
// gamepad (ShanWan, Ant Esports and many others). "direct": older DirectInput pads.
const LAYOUT = {
  android: { buttons: [0, 1, 3, 4, 6, 7, 8, 9, 10, 11, 13, 14, , , , , 12], sticks: [0, 1, 2, 5], triggers: [3, 4], hat: 9 },
  direct: { buttons: [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11, , , , , 12], sticks: [0, 1, 2, 5], triggers: [3, 4], hat: 9 },
}
LAYOUT.ps3 = { ...LAYOUT.direct, buttons: [2, 1, 3, 0, ...LAYOUT.direct.buttons.slice(4)] }
const STORE = 'k3-triggers', known = new Map(), OFF = { pressed: false, value: 0 }
const saved = () => { try { return JSON.parse(localStorage.getItem(STORE)) ?? {} } catch { return {} } }
const raw = () => [...navigator.getGamepads?.() ?? []].filter((p) => p?.connected && p.buttons.length > 3)

const memory = (p) => {
  if (!known.has(p.id)) known.set(p.id, { rested: {}, analog: [false, false], since: [0, 0], order: null, set: saved()[p.id] ?? null })
  return known.get(p.id)
}
// an axis that rests at -1 is a trigger; until it has been seen at rest it says nothing
const squeeze = (p, m, i) => { const v = p.axes[i]; if (v === undefined) return 0; if (v < -.9) m.rested[i] = true; return m.rested[i] ? Math.max(0, (v + 1) / 2) : 0 }
const learned = (p, m, s) => s.button !== undefined ? p.buttons[s.button]?.value ?? 0 : Math.min(1, Math.max(0, (p.axes[s.axis] - s.rest) / (s.full - s.rest)))

// A trigger that is only a switch, like ZL and ZR on a Switch pad, has no pressure to
// give: it starts hard and is all the way down a third of a second later.
export function depth(m, i, v, now) {
  if (v > .02 && v < .98) m.analog[i] = true
  if (v <= .02) { m.since[i] = 0; return 0 }
  if (m.analog[i]) return v
  m.since[i] ||= now
  return Math.min(1, .6 + (now - m.since[i]) / 1000 * 1.2)
}

export function readPad() {
  const list = raw(), p = list.reduce((a, b) => !a || (b.timestamp ?? 0) > (a.timestamp ?? 0) ? b : a, null) // the one in use
  if (!p) return null
  const m = memory(p), now = performance.now(), standard = p.mapping === 'standard'
  let buttons, axes, t
  if (standard) { buttons = [...p.buttons]; axes = [...p.axes]; t = [p.buttons[6]?.value ?? 0, p.buttons[7]?.value ?? 0] }
  else {
    const L = LAYOUT[/android/i.test(p.id) || p.buttons.length >= 15 ? 'android' : /ps3|0575/i.test(p.id) ? 'ps3' : 'direct'], at = (n) => p.buttons[L.buttons[n]] ?? OFF
    buttons = Array.from({ length: 17 }, (_, n) => at(n)); axes = L.sticks.map((i) => p.axes[i] ?? 0)
    const h = p.axes[L.hat]; if (h !== undefined && h !== 0 && h >= -1.01 && h <= 1.01) { const n = Math.round((h + 1) * 3.5), on = (...k) => k.includes(n) ? { pressed: true, value: 1 } : OFF; buttons[12] = on(7, 0, 1); buttons[15] = on(1, 2, 3); buttons[13] = on(3, 4, 5); buttons[14] = on(5, 6, 7) }
    const [a, b] = L.triggers.map((i) => squeeze(p, m, i)), l = at(6).value, r = at(7).value
    if (!m.order && !!l !== !!r && Math.abs(a - b) > .2) m.order = (a > b) === !!l ? 'same' : 'swapped' // which axis belongs to which side
    const [x, y] = m.order === 'swapped' ? [b, a] : [a, b]
    t = [x > .02 ? x : l, y > .02 ? y : r]
  }
  if (m.set) t = m.set.map((s) => learned(p, m, s))
  t = t.map((v, i) => depth(m, i, v, now))
  t.forEach((v, i) => { buttons[6 + i] = { pressed: v > .1, value: v } })
  const nintendo = /057e|2563|android|pro controller|switch|nintendo/i.test(p.id)
  return { id: p.id, standard, buttons, axes, labels: nintendo ? ['ZL', 'ZR'] : /xbox|045e|xinput/i.test(p.id) ? ['LT', 'RT'] : ['L2', 'R2'], vibrationActuator: p.vibrationActuator, set: !!m.set }
}

// Learn the triggers by asking for them. say(step) gets 0, 1, then 'done', or 'cancel'.
export function learnTriggers(say) {
  const p0 = raw().find((p) => p.mapping !== 'standard') ?? raw()[0]; if (!p0) return () => {}
  const snap = (p) => ({ b: p.buttons.map((b) => b.value), a: [...p.axes] }), found = []
  let rest = snap(p0), quiet = true, frame = 0, over = false
  const end = (how) => { over = true; cancelAnimationFrame(frame); clearTimeout(timer); say(how) }, timer = setTimeout(() => end('cancel'), 15000)
  const look = () => {
    if (over) return
    frame = requestAnimationFrame(look)
    const p = raw().find((q) => q.id === p0.id); if (!p) return
    const b = p.buttons.findIndex((x, i) => x.value - (rest.b[i] ?? 0) > .5), a = p.axes.findIndex((x, i) => Math.abs(x - rest.a[i]) > .9)
    if (!quiet) { if (b < 0 && a < 0) { quiet = true; if (found.length === 2) { const all = saved(); all[p.id] = found; try { localStorage.setItem(STORE, JSON.stringify(all)) } catch {} const m = memory(p); m.set = found; m.analog = [false, false]; end('done') } else say(found.length) } return }
    if (b < 0 && a < 0) return
    // an axis knows the pressure, so it wins over the switch at its end
    const s = a >= 0 ? { axis: a, rest: rest.a[a], full: Math.sign(p.axes[a] - rest.a[a]) } : { button: b }
    if (found.some((f) => f.axis === s.axis && f.button === s.button)) return
    found.push(s); quiet = false
  }
  say(0); look()
  return () => end('cancel')
}

// what the 3D controller calls each standard button
export const NAMES = ['cross', 'circle', 'square', 'triangle', 'l1', 'r1', 'l2', 'r2', 'create', 'options', 'l3', 'r3', 'up', 'down', 'left', 'right', 'home', 'pad']
