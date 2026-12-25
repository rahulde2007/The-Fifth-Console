// The football game on the living-room TV. Left alone it plays itself as a
// demo; once somebody takes over, the blue team listens to their controls.
import * as THREE from 'three'
import { Footballer, loadSquad } from './footballer.js'
import { BAR, GOAL, LX, LZ, Stadium, texture } from './stadium.js'

export const TV_ASPECT = 249.5 / 135.7 // the television in room.webp
const SIZES = [1600, 1200, 880] // picture width; steps down if the computer can't keep up
const HUD = { w: 1280, h: Math.round(1280 / TV_ASPECT) }
const LENGTH = 180 // seconds a full match takes
const FONT = '"Host Grotesk", "Helvetica Neue", Arial, sans-serif'
const SPOTS = [[-.95, 0], [-.6, -.24], [-.6, .24], [-.52, -.75], [-.52, .75], [-.22, 0], [-.1, -.45], [-.1, .45], [.3, 0], [.22, -.72], [.22, .72]]
const NAMES = ['Mehta', 'Rao', 'Silva', 'Khan', 'Okoye', 'Vinci', 'Lund', 'Costa', 'राहुल ', 'Reyes', 'Singh']
// shirt and band are the two colours of the stripes; ink is the number, logo the sponsor
const KITS = [
  { shirt: '#0a4fd6', band: '#0a3fb0', trim: '#ffffff', shorts: '#f4f6fa', socks: '#0a4fd6', logo: '#ffffff' },
  { shirt: '#c01f30', band: '#f2f3f6', trim: '#c01f30', shorts: '#c01f30', socks: '#f2f3f6', logo: '#c01f30' },
]
const KEEPERS = [{ shirt: '#f0a800', band: '#e09600', trim: '#16171c', shorts: '#16171c', socks: '#f0a800', ink: '#16171c', logo: '#16171c' }, { shirt: '#22a058', band: '#1c8c4b', trim: '#0e3b22', shorts: '#0e3b22', socks: '#22a058', logo: '#ffffff' }]
// which of the six faces each shirt number has; 0 brown hair, 1 dreadlocks, 2 black curls, 3 crop, 4 blond, 5 black hair
const FACES = [[3, 5, 2, 0, 2, 3, 4, 1, 5, 2, 0], [4, 2, 0, 3, 1, 5, 2, 0, 3, 4, 2]]
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b)
const clamp = THREE.MathUtils.clamp
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

export class Match {
  constructor(renderer) {
    this.r = renderer
    this.size = 0
    this.target = new THREE.WebGLRenderTarget(SIZES[0], Math.round(SIZES[0] / TV_ASPECT), { samples: 4, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 })
    this.stick = new THREE.Vector2() // what the 3D controller's left stick shows
    this.down = { cross: 0, circle: 0, triangle: 0, square: 0 } // seconds each button stays pressed
    this.pad = null // the person's input, while they play
    this.human = false; this.paused = false; this.ended = false
    this.rumble = 0; this.goalFlash = 0; this.time = 0; this.note = ''; this.noteAge = 9; this.wipe = 0; this.slow = 1
    this.on = {} // goal, kick, whistle, save: sound and light hooks
    this.players = [0, 1].flatMap((team) => SPOTS.map(([hx, hz], i) => ({ team, i, hx, hz, gk: i === 0, x: 0, z: 0, vx: 0, vz: 0, face: 0, phase: rnd(), speed: 0, stun: 0, kick: 0, slide: 0, fall: 0, dive: 0, react: 0, pace: rnd(7.7, 7) })))
    this.ball = { x: 0, y: .11, z: 0, vx: 0, vy: 0, vz: 0 }
    this.active = this.players[8] // the player you control
    this.keys = { move: 'W A S D', pass: 'SPACE', shoot: 'CLICK', start: 'CLICK' }; this.tip = null; this.tips = {}; this.clicked = false
    this.build()
    this.reset(rnd(60, 8) * 60)
  }

  // ---------- rules ----------
  dir(team) { return team ? -1 : 1 }
  // how hard the other side tries: gentle, and a little keener when you run away with it
  get level() { return this.human ? clamp((this.score[0] - this.score[1] - 1) * .22, 0, .7) : 1 }
  say(text, age = 0) { this.note = text; this.noteAge = age; this.hudAge = 1 }
  reset(clock = 0) { this.score = [0, 0]; this.clock = clock; this.ended = false; this.hudAge = 1; this.kickoff(0) }
  start() {
    if (!this.human && !this.paused || this.ended) { this.reset(); this.say('KICK OFF'); this.tips = {}; this.on.whistle?.() }
    this.human = true; this.paused = false; this.hudAge = 1
  }
  stop() { if (this.human) { this.human = false; this.paused = !this.ended; this.pad = null; this.charge = null; this.hudAge = 1 } }

  kickoff(team) {
    for (const p of this.players) { p.x = this.dir(p.team) * Math.min(-.02, p.hx - .18) * LX; p.z = p.hz * 30; p.vx = p.vz = p.stun = p.slide = p.fall = p.dive = 0; p.face = this.dir(p.team) * Math.PI / 2 }
    const taker = this.players[team * 11 + 8]
    taker.x = -this.dir(team) * .7; taker.z = 0
    Object.assign(this.ball, { x: 0, y: .11, z: 0, vx: 0, vy: 0, vz: 0 })
    this.dead = null; this.take(taker); this.safe = 1.5; this.pause = .7; this.goalFlash = 0; this.look?.set(0, 0, 0)
  }
  // swipe the picture away, then carry on somewhere else
  cut(then) { this.wipe = .001; this.onCut = then }

  // the ball is out: put it down and send someone to it
  restart(kind, team, x, z) {
    this.owner = this.shot = this.receiver = this.charge = null
    Object.assign(this.ball, { x, y: .11, z, vx: 0, vy: 0, vz: 0 })
    const own = this.players.filter((p) => p.team === team)
    const taker = kind === 'GOAL KICK' ? own[0] : own.filter((p) => !p.gk).sort((a, b) => gap(a, this.ball) - gap(b, this.ball))[0]
    this.dead = { team, taker, age: 0 }; this.say(kind)
    if (kind === 'CORNER') this.cut(() => {
      const d = this.dir(team); let n = 0
      for (const p of this.players) if (!p.gk && p !== taker) { p.x = d * (LX - rnd(15, 4)); p.z = rnd(11, -11); if (n++ % 9 > 5) p.x = d * rnd(24, 12); p.vx = p.vz = 0 }
      taker.x = x + Math.sign(x) * .7; taker.z = z + Math.sign(z) * .7
    })
  }

  take(p) {
    this.owner = p; this.kicker = null; this.shot = null; this.receiver = null; this.dead = null; this.lastTeam = p.team
    this.think = rnd(1.8, .6); this.safe = p.gk ? 9 : this.human && p.team === 0 ? 1.1 : .55
    if (p.team === 0) this.active = p
    else if (this.human) this.charge = null
    // a button pressed just before the ball arrived
    if (this.human && p === this.active && p.team === 0 && this.want && this.time - this.want.at < .55) { const w = this.want; this.want = null; w.name === 'circle' ? this.shoot(p, w.power) : this.pass(p, w.name === 'triangle') }
    this.want = null
  }
  release(p, vx, vy, vz) {
    Object.assign(this.ball, { vx, vy, vz }); this.kicker = p; this.kickAge = 0; this.owner = null; this.lastTeam = p.team; p.kick = .3
    this.on.kick?.(Math.hypot(vx, vz) / 30)
    if (p.team === 0) this.rumble = Math.max(this.rumble, .22)
  }

  // where the person is pointing, on the grass and in the goal
  pointer(team = 0) {
    const m = this.pad?.mouse; if (!m) return null
    this.ray.setFromCamera(m, this.cam)
    const { origin: o, direction: d } = this.ray.ray, gx = this.dir(team) * LX, t = (gx - o.x) / d.x, g = -o.y / d.y
    return { x: o.x + d.x * g, z: o.z + d.z * g, goal: t > 0 ? { y: o.y + d.y * t, z: o.z + d.z * t } : null }
  }
  heading(p) { // which way the person wants to play it
    const s = this.pad
    if (s && Math.hypot(s.x, s.y) > .3) return Math.atan2(s.x, -s.y)
    const m = this.pointer(); if (m) return Math.atan2(m.x - p.x, m.z - p.z)
    return p.face
  }

  // the team mate a pass would go to
  pick(p, far = false) {
    const d = this.dir(p.team), mine = this.human && p.team === 0, want = mine ? this.heading(p) : 0
    let best = null, top = -1e9
    for (const q of this.players) {
      if (q.team !== p.team || q === p || q.gk) continue
      const l = gap(p, q); if (l < 4 || l > (far ? 55 : 38)) continue
      let room = 99; for (const o of this.players) if (o.team !== p.team) room = Math.min(room, gap(o, q))
      let s
      if (mine) { const off = Math.abs(turn(Math.atan2(q.x - p.x, q.z - p.z), want)); s = -off * 22 - Math.abs(l - (far ? 32 : 14)) * .4 + Math.min(room, 7) * 1.3 + (q === this.target2 ? 3 : 0) }
      else s = (q.x - p.x) * d * (far ? .9 : .5) + Math.min(room, 9) * 1.3 - Math.abs(l - (far ? 26 : 14)) * .35 + rnd(5)
      if (s > top) { top = s; best = q }
    }
    return best
  }
  pass(p, far = false) {
    const d = this.dir(p.team), mine = this.human && p.team === 0, best = this.pick(p, far)
    if (!best) return this.shoot(p, .5)
    const lead = far ? 1.2 : .5, tx = clamp(best.x + best.vx * lead + (far ? d * 5 : 0), -LX + 1, LX - 1), tz = clamp(best.z + best.vz * lead, -LZ + 1, LZ - 1), l = Math.hypot(tx - p.x, tz - p.z)
    const v = far ? 10 + l * .5 : 10.5 + l * .5, err = mine ? 0 : rnd(.04, -.04), a = Math.atan2(tx - p.x, tz - p.z) + err
    this.release(p, Math.sin(a) * v, far ? 4.9 * l / v : .3, Math.cos(a) * v)
    p.face = a; this.receiver = best
    if (mine) this.active = best
  }

  shoot(p, power = rnd(.85, .45)) {
    const d = this.dir(p.team), gx = d * LX, mine = this.human && p.team === 0, l = Math.hypot(gx - p.x, p.z)
    const foe = Math.min(...this.players.filter((q) => q.team !== p.team).map((q) => gap(p, q)))
    let tz = rnd(3.4, -3.4), ty = .3 + rnd(1.6)
    const kz = this.players[(1 - p.team) * 11].z
    if (mine) { // aimed for you: the corner the keeper has left open, unless you point at one
      const m = this.clicked ? this.pointer() : null, s = this.pad
      tz = (kz > .25 || Math.abs(kz) <= .25 && p.z > 0 ? -1 : 1) * 2.75; ty = .35 + power * 1.25
      if (m?.goal && Math.abs(m.goal.z) < 6 && m.goal.y > -1.5 && m.goal.y < 5) { tz = clamp(m.goal.z, -3.1, 3.1); ty = clamp(m.goal.y, .25, 2) }
      else if (s && Math.abs(s.y) > .6 && Math.abs(s.x) < .6) tz = -Math.sign(s.y) * 2.85
    }
    const spread = mine ? .1 + Math.max(0, l - 24) * .05 : .45 + l * .035 + (foe < 2 ? .35 : 0) + (this.human && p.team ? 1.7 * (1 - this.level) : 0)
    tz += (Math.random() + Math.random() - 1) * spread * 1.5; ty = Math.max(.12, ty + (Math.random() + Math.random() - .85) * spread)
    const v = (mine ? 24 : 18) + power * (mine ? 8 : 15), dx = gx - p.x, dz = tz - p.z, dl = Math.hypot(dx, dz), t = dl / v * (1 + dl * .003)
    this.release(p, dx / dl * v, (ty - .15) / t + 4.9 * t, dz / dl * v)
    p.face = Math.atan2(dx, dz); p.kick = .42
    this.shot = { team: p.team, by: p }; this.receiver = null; this.players[(1 - p.team) * 11].react = mine ? rnd(.6, .36) - this.level * .2 : this.human ? rnd(.16, .05) : rnd(.4, .2)
    if (p.team === 0) this.rumble = .5 + power * .5
  }

  tackle(p) {
    if (p.slide > 0 || p.stun > 0 || p.gk) return
    const o = this.owner
    if (this.human && p === this.active && o && !o.gk) { // close enough: just take it; far away: hand over to someone nearer
      const l = gap(p, this.ball)
      if (l < 2.3) { p.kick = .3; p.face = Math.atan2(this.ball.x - p.x, this.ball.z - p.z); o.stun = .8; this.on.kick?.(.25); this.take(p); this.rumble = .5; return }
      if (l > 7) { this.switchPlayer(); return }
    }
    this.on.slide?.()
    const a = o ? Math.atan2(this.ball.x - p.x, this.ball.z - p.z) : p.face
    if (o && gap(p, o) < 7.5) p.face = a
    const v = this.human && p === this.active ? 11 : 9; p.slide = .75; p.vx = Math.sin(p.face) * v; p.vz = Math.cos(p.face) * v
  }
  switchPlayer() {
    const next = this.players.filter((p) => p.team === 0 && !p.gk && p !== this.active && p.stun <= 0).sort((a, b) => this.chase(a) - this.chase(b))[0]
    if (next) this.active = next
  }
  // distance to the ball, kinder to players who are goal side of it
  chase(p) { return Math.hypot(p.x - this.ball.x - this.ball.vx * .4, p.z - this.ball.z - this.ball.vz * .4) + (this.dir(p.team) * (p.x - this.ball.x) > 1 ? 5 : 0) }

  press(name) {
    if (this.ended) { if (this.human) { this.reset(); this.say('KICK OFF'); this.on.whistle?.() } return }
    if (name === 'switch' && this.human && !this.dead && this.owner?.team !== 0) return this.switchPlayer()
    if (!(name in this.down) || this.paused || this.pause > 0 || this.goalFlash > 0) return
    const o = this.owner, mine = o?.team === 0
    if (!this.human) { // a click on the 3D controller during the demo
      if (mine) name === 'circle' ? this.shoot(o) : this.pass(o, name !== 'cross')
      return
    }
    if (name === 'circle' && (mine || !o && this.lastTeam === 0)) { this.charge = { at: this.time, by: 'circle' }; return }
    if (mine) { if (o === this.active) this.pass(o, name !== 'cross') } else if (o) this.tackle(this.active)
    else if (name === 'cross' && this.lastTeam === 1 && !this.dead) this.switchPlayer()
    else this.want = { name, at: this.time }
  }
  lift(name) {
    if (name !== 'circle' || !this.charge) return
    const power = clamp((this.time - this.charge.at) / .85, .25, 1); this.charge = null
    if (this.owner === this.active && this.owner.team === 0) this.shoot(this.owner, power)
    else if (!this.owner) this.want = { name, power, at: this.time }
  }

  goal(team) {
    const by = this.shot?.by ?? this.kicker
    this.score[team]++; this.scorer = by?.team === team ? by : null; this.scoredBy = team; this.owner = this.shot = this.receiver = this.charge = null
    this.goalFlash = 4.6; this.slow = .28; this.rumble = team ? .5 : 1.6; this.hudAge = 1; this.noteAge = 9
    this.on.goal?.(team)
  }

  // ---------- one tick ----------
  step(real, pad = null) {
    this.time += real; this.noteAge += real; this.pad = this.human ? pad : null
    if (this.wipe > 0) { const was = this.wipe; this.wipe += real / .9; if (was < .5 && this.wipe >= .5) { this.onCut?.(); this.onCut = null; this.snap = true } if (this.wipe >= 1) this.wipe = 0 }
    for (const k in this.down) this.down[k] = Math.max(0, this.down[k] - real)
    this.rumble = Math.max(0, this.rumble - real * 1.4)
    if (this.paused || this.ended) { this.stick.multiplyScalar(.9); return }
    this.slow += ((this.goalFlash > 3.3 ? .28 : 1) - this.slow) * (1 - Math.exp(-real * 5))
    const dt = real * this.slow, { ball, players } = this
    const own = this.owner, party = this.goalFlash > 0
    if (party) { this.goalFlash -= real; if (this.goalFlash <= .45 && !this.wipe) { const t = 1 - this.scoredBy; this.cut(() => this.kickoff(t)) } if (this.goalFlash <= 0) this.goalFlash = .001 }
    if (this.pause > 0) this.pause -= dt
    else if (!party && !this.dead) this.clock += dt * 5400 / LENGTH
    if (this.clock >= 5400 && !party && !this.shot) {
      this.clock = 5400; this.on.whistle?.(true)
      if (this.human) { this.ended = true; this.charge = null; this.hudAge = 1; return }
      return this.cut(() => this.reset()), void (this.clock = 5399)
    }
    const frozen = this.pause > 0 || this.wipe > 0 && this.onCut
    this.safe = Math.max(0, (this.safe || 0) - dt)

    const steer = this.pad && Math.hypot(this.pad.x, this.pad.y) > .15, level = this.level
    // who goes for the ball: the best placed two on each side
    const near = [0, 1].map((t) => players.filter((p) => p.team === t && !p.gk && p.stun <= 0).sort((a, b) => this.chase(a) - this.chase(b)))
    if (this.dead?.team === 0) this.active = this.dead.taker
    else if (own?.team === 0) this.active = own
    else if (!this.human) { if (this.active.team || this.active.gk || this.chase(near[0][0]) + 2.5 < this.chase(this.active)) this.active = near[0][0] || this.active }
    else if (this.active.gk || this.active.stun > 0 && this.active.fall > 0 || !this.receiver && this.chase(this.active) > this.chase(near[0][0] || this.active) + (steer ? 5 : 2)) this.active = near[0][0] || this.active

    for (const p of players) {
      const d = this.dir(p.team), attack = own ? own.team === p.team : this.lastTeam === p.team, mine = this.human && p === this.active
      let tx = d * p.hx * 44 + ball.x * .42 + (attack ? d * 9 : -d * 4), tz = p.hz * 27 + ball.z * .28, pace = p.pace * .82
      if (attack && p.i >= 6 && ball.x * d > -15) { tx = d * Math.min(43, ball.x * d + (p.i >= 8 ? 13 : 4) + Math.sin(this.time * .5 + p.i * 2) * 5); tz = p.hz * 24 + Math.sin(this.time * .4 + p.i) * 4 }
      if (p.gk) { tx = -d * (LX - .9 - clamp((ball.x * d + 12) * .16, 0, 8)); tz = clamp(ball.z * .15, -2.8, 2.8); pace = 5 }
      if (this.dead) {
        if (p === this.dead.taker) { tx = ball.x + Math.sign(ball.x) * .3; tz = ball.z + Math.sign(ball.z || 1) * .3; pace = 8.5 }
        else if (p.team !== this.dead.team) { const l = gap(p, ball); if (l < 7) { tx = p.x + (p.x - ball.x) / (l || 1) * 4; tz = p.z + (p.z - ball.z) / (l || 1) * 4 } }
      } else if (own === p) {
        const foe = near[1 - p.team][0] || p, fd = gap(p, foe)
        tx = p.x + d * 9; tz = p.z + (Math.abs(p.x) > 30 ? -p.z * .3 : Math.sin(this.time * .7 + p.i) * 3)
        if (fd < 5) tz += Math.sign(p.z - foe.z || 1) * (5 - fd) * 1.6
        pace = p.gk ? 0 : p.pace * .9
      } else if (!own && this.receiver === p) { const t = clamp(gap(p, ball) / 16, .1, .9); tx = ball.x + ball.vx * t; tz = ball.z + ball.vz * t; pace = p.pace * 1.1 }
      else if (!p.gk && (!attack || !own && !this.receiver) && p === near[p.team][0]) { const t = own ? .3 : clamp(gap(p, ball) / 14, .1, 1); tx = ball.x + ball.vx * t - (own ? d * .4 : 0); tz = ball.z + ball.vz * t; pace = p.pace }
      else if (own && !attack && p === near[p.team][1]) { tx = ball.x - d * 5; tz = ball.z * .85; pace = p.pace * .88 }
      if (p.gk && this.shot && this.shot.team !== p.team) { // read the shot, then move
        p.react -= dt
        const t = clamp((p.x - ball.x) / (ball.vx || 1), 0, 2), at = clamp(ball.z + ball.vz * t, -3.9, 3.9), off = at - p.z
        if (p.react < 0) { tx = p.x; tz = at; pace = 5.4; if (t < .42 && Math.abs(off) > .55 && Math.abs(at) < 4.2) { p.dive = Math.sign(off) * d; p.vz = Math.sign(off) * Math.min(6.4, Math.abs(off) / Math.max(t, .12)) } } else pace = 0
      } else if (p.gk && p.dive && !p.stun) p.dive = 0
      if (party) { const lead = this.scorer; if (p.team === this.scoredBy && !p.gk) { tx = d * 47 + Math.sin(p.i * 2.4) * (p === lead ? 0 : 2.4); tz = 27 + Math.cos(p.i * 2.4) * (p === lead ? 0 : 2.4); pace = p === lead ? 7.6 : 6.8 } else pace = .8 }
      p.joy = party && p.team === this.scoredBy && this.slow > .5
      if (this.human && !p.gk && !party && !this.dead) pace *= p.team ? .76 + .2 * level : 1.06
      if (frozen) pace = 0
      p.stun = Math.max(0, p.stun - dt); p.fall = Math.max(0, p.fall - dt); p.kick = Math.max(0, p.kick - dt)

      let wx, wz, ease = 5.5
      const dx = clamp(tx, -LX - 1, LX + 1) - p.x, dz = clamp(tz, -LZ - 1, LZ + 1) - p.z, l = Math.hypot(dx, dz) || 1, v = pace * clamp(l / 2.2, 0, 1)
      wx = dx / l * v; wz = dz / l * v
      if (mine && !frozen && !party && !this.dead) {
        const ball2me = !own && (this.receiver === p || this.lastTeam === 0)
        if (steer) { const k = (this.pad.sprint ? 9.2 : 7.3) * Math.min(1, Math.hypot(this.pad.x, this.pad.y)), a = Math.atan2(this.pad.x, -this.pad.y); wx = Math.sin(a) * k; wz = Math.cos(a) * k; ease = 8; if (ball2me && gap(p, ball) < 6) { wx = wx * .45 + dx / l * 7.5 * .55; wz = wz * .45 + dz / l * 7.5 * .55 } }
        else if (own === p) wx = wz = 0 // otherwise your player goes to the ball unasked
        if (p.gk) wx = wz = 0
      }
      if (p.stun) { wx = wz = 0; ease = 4 }
      if (p.slide > 0) { p.slide -= dt; wx = p.vx * .2; wz = p.vz * .2; ease = 2.2; if (p.slide <= 0) { p.slide = 0; p.stun = Math.max(p.stun, .25) } }
      const e = 1 - Math.exp(-dt * ease); p.vx += (wx - p.vx) * e; p.vz += (wz - p.vz) * e
      for (const q of players) if (q !== p) { const s = gap(p, q); if (s < .85 && s > .01) { p.x += (p.x - q.x) / s * dt * 2.4; p.z += (p.z - q.z) / s * dt * 2.4 } }
      p.x = clamp(p.x + p.vx * dt, -LX - 1.4, LX + 1.4); p.z = clamp(p.z + p.vz * dt, -LZ - 1.6, LZ + 1.6)
      const sp = Math.hypot(p.vx, p.vz)
      if (!p.slide && !p.dive && !p.fall && p.kick <= 0) { const to = sp > .8 ? Math.atan2(p.vx, p.vz) : p.joy ? 0 : Math.atan2(ball.x - p.x, ball.z - p.z); p.face += turn(to, p.face) * (1 - Math.exp(-dt * (mine ? 13 : 9))) }
      p.speed = sp; p.phase = (p.phase + sp * dt / (1.15 + .36 * sp)) % 1

      // sliding through the ball
      if (p.slide > .15 && own && own.team !== p.team && !own.gk && this.safe < .3 && gap(p, ball) < (mine ? 1.9 : 1.35)) { own.stun = own.fall = 1; own.vx *= .4; own.vz *= .4; this.on.kick?.(.4); this.take(p); this.safe = 1; if (p.team === 0) this.rumble = .7; return }
    }

    if (this.dead) {
      this.dead.age += dt
      if (!frozen && (gap(this.dead.taker, ball) < .95 || this.dead.age > 6)) { const { taker } = this.dead; if (this.dead.age > 6) { taker.x = ball.x; taker.z = ball.z } this.take(taker); this.safe = 1.6; this.think = rnd(.9, .5) }
    } else if (this.owner) this.dribble(this.owner, dt, near, frozen)
    else this.roll(dt, frozen, party)

    this.coach(frozen, near)
    const a = this.active, k = 1 - Math.exp(-real * 12), px = this.pad ? this.pad.x : frozen ? 0 : clamp(a.vx / 7.5, -1, 1), py = this.pad ? this.pad.y : frozen ? 0 : clamp(-a.vz / 7.5, -1, 1)
    this.stick.x += (px - this.stick.x) * k; this.stick.y += (py - this.stick.y) * k
  }

  // one short hint at a time, only while it is useful
  coach(frozen, near) {
    const { owner: o, active: a, tips } = this; this.tip = null; this.target2 = null
    if (!this.human || this.goalFlash > 0 || this.dead) return
    if (o === a) this.target2 = this.pick(a)
    if (frozen || this.charge) return
    const goal = Math.hypot(LX - a.x, a.z), foe = near[1][0] ? gap(near[1][0], a) : 99
    if ((tips.move ?? 0) < 2.5) { this.tip = ['move', 'RUN TOWARDS THE RIGHT GOAL']; if (Math.hypot(this.pad?.x ?? 0, this.pad?.y ?? 0) > .2) tips.move = (tips.move ?? 0) + 1 / 60 }
    else if (o === a && goal < 27) this.tip = ['shoot', 'SHOOT']
    else if (o === a && (foe < 5 && tips.pass !== 9)) this.tip = ['pass', 'PASS']
    else if (o?.team === 1 && !o.gk && gap(a, this.ball) < 7) this.tip = ['pass', 'STEAL THE BALL']
  }

  // ball at somebody's feet
  dribble(own, dt, near, frozen) {
    const { ball } = this, run = own.speed / 8, f = own.gk ? .45 : .5 + run * .3 + Math.max(0, Math.sin(own.phase * Math.PI * 4)) * .38 * run, k = 1 - Math.exp(-dt * 17)
    const beat = Math.floor(own.phase * 2 + .25); if (beat !== this.beat && own.speed > 2 && !own.gk) this.on.touch?.(own.speed / 9); this.beat = beat
    ball.x += (own.x + Math.sin(own.face) * f - ball.x) * k; ball.z += (own.z + Math.cos(own.face) * f - ball.z) * k; ball.y += ((own.gk ? 1.15 : .11) - ball.y) * k
    ball.vx = own.vx; ball.vz = own.vz; ball.vy = 0
    if (frozen) return
    if (Math.abs(ball.x) > LX || Math.abs(ball.z) > LZ) { if (!own.gk && this.safe < 1) return this.out() }
    const foe = near[1 - own.team][0]; if (!foe) return
    const fd = gap(foe, own), mine = this.human && own.team === 0, toGoal = Math.hypot(this.dir(own.team) * LX - own.x, own.z)
    this.think -= dt
    // standing tackles: easier for you than for the computer
    const human = this.human && foe === this.active
    if (!own.gk && this.safe <= 0 && fd < (human ? 1.6 : 1.25) && !foe.slide && Math.random() < dt * (human ? 7 : mine ? .16 + this.level * .6 : 1.5)) { if (foe.team === 0) this.down.square = .2; own.stun = .55; own.fall = Math.random() < .3 ? .9 : 0; foe.kick = .3; this.take(foe); return }
    if (!mine && foe.team === 1 - own.team && fd > 1.4 && fd < 2.6 && own.team === 0 && Math.random() < dt * .3) this.tackle(foe)
    if (mine) { if (own.gk && this.think < -4) this.pass(own, true); return }
    if (this.human && fd > 1.6 && fd < 2.8 && own.team === 0 && Math.random() < dt * (.03 + this.level * .2)) this.tackle(foe)
    if (this.think <= 0 || (fd < 2.4 && this.think < .5) || own.gk && this.think < .3) {
      const demo = own.team === 0
      if (toGoal < 22 && Math.abs(own.z) < 16 && !own.gk) { if (demo) this.down.circle = .28; this.shoot(own) }
      else if (own.gk || Math.random() < .62 || fd < 2.4) { const far = own.gk || Math.random() < .25; if (demo) this.down[far ? 'triangle' : 'cross'] = .2; this.pass(own, far) }
      else this.think = rnd(1.2, .5)
    }
  }

  // ball on its own
  roll(dt, frozen, party) {
    const { ball, players } = this
    this.kickAge += dt
    const steps = Math.ceil(dt * Math.hypot(ball.vx, ball.vz) / .25) || 1, h = dt / steps
    for (let i = 0; i < steps; i++) {
      const was = ball.x
      ball.x += ball.vx * h; ball.y += ball.vy * h; ball.z += ball.vz * h; ball.vy -= 9.8 * h
      if (ball.y < .11) { ball.y = .11; ball.vy = Math.abs(ball.vy) > 1.1 ? -ball.vy * .55 : 0; if (ball.vy) { ball.vx *= .88; ball.vz *= .88 } }
      const drag = Math.exp(-h * (ball.y < .15 ? .52 : .1)); ball.vx *= drag; ball.vz *= drag
      // posts and crossbar
      const px = Math.sign(ball.x) * LX
      if (!party && Math.abs(ball.x - px) < .3) {
        for (const pz of [-GOAL, GOAL]) { const ax = ball.x - px, az = ball.z - pz, l = Math.hypot(ax, az); if (ball.y < BAR && l < .18) { const n = (ball.vx * ax + ball.vz * az) / l; if (n < 0) { ball.vx -= 1.7 * n * ax / l; ball.vz -= 1.7 * n * az / l; this.ping() } } }
        if (Math.abs(ball.z) < GOAL) { const ax = ball.x - px, ay = ball.y - BAR, l = Math.hypot(ax, ay); if (l < .18) { const n = (ball.vx * ax + ball.vy * ay) / l; if (n < 0) { ball.vx -= 1.7 * n * ax / l; ball.vy -= 1.7 * n * ay / l; this.ping() } } }
      }
      if (party) { // held by the net
        const end = Math.sign(ball.x) * (LX + 1.85 - ball.y * .35)
        if (Math.abs(ball.x) > Math.abs(end)) { if (Math.abs(ball.vx) > 3) { this.stadium.bulge(end, ball.y, ball.z); this.on.net?.() } ball.x = end; ball.vx *= -.12; ball.vz *= .3; ball.vy *= .3 }
        if (Math.abs(ball.x) > LX) { ball.z = clamp(ball.z, -GOAL + .15, GOAL - .15); ball.y = Math.min(ball.y, BAR - .15); ball.x = Math.sign(ball.x) * Math.max(Math.abs(ball.x), LX + .2) }
      } else if (Math.abs(ball.x) > LX + .11 && Math.abs(was) <= LX + .11 || Math.abs(ball.z) > LZ + .11) {
        if (Math.abs(ball.x) > LX && Math.abs(ball.z) < GOAL && ball.y < BAR) this.goal(ball.x > 0 ? 0 : 1)
        else return this.out()
      }
    }
    if (party || this.goalFlash > 0 || frozen) return
    // who gets there first
    let best = null, bd = 9
    for (const p of players) {
      if (p === this.kicker && this.kickAge < .5 || p.stun > .2) continue
      const against = this.shot && this.shot.team !== p.team
      if (p.gk && against) {
        const off = Math.abs(ball.z - p.z), reach = p.dive ? this.human ? p.team ? 1.25 + this.level * .4 : 2 : 1.55 : .8
        if (Math.abs(ball.x - p.x) < .7 && off < reach && ball.y < (p.dive ? 2.3 - off * .35 : 2.4)) {
          const v = Math.hypot(ball.vx, ball.vz); this.on.save?.(); this.rumble = Math.max(this.rumble, .4)
          if (v < 23 && off < 1.1) { this.take(p); p.stun = p.dive ? .7 : 0; this.think = 1.5; this.say('SAVED') }
          else { ball.vx = -Math.sign(p.x) * rnd(8, 2); ball.vz = Math.sign(ball.z - p.z || 1) * rnd(10, 4); ball.vy = rnd(5, 1); p.stun = .6; this.shot = null; this.lastTeam = p.team; this.kicker = p; this.kickAge = 0; this.say('WHAT A SAVE') }
          return
        }
        continue
      }
      const l = gap(p, ball), fast = Math.hypot(ball.vx, ball.vz) > 17
      if (this.shot && (p.team === this.shot.team || l > .6)) continue
      if (ball.y < 1.75 && l < (p === this.receiver ? 1.5 : this.human && p.team && this.receiver?.team === 0 ? .5 : fast ? .75 : 1.1) && l < bd) { bd = l; best = p }
    }
    if (best) { if (this.shot) { ball.vx *= -.2; ball.vz = rnd(5, -5); this.shot = null; this.lastTeam = best.team; this.on.kick?.(.5) } else this.take(best) }
    else if (this.shot && Math.hypot(ball.vx, ball.vz) < 8) this.shot = null
  }
  ping() { this.on.post?.(); this.rumble = Math.max(this.rumble, .6); this.say('OFF THE WOODWORK') }

  out() {
    const { ball } = this, last = this.lastTeam ?? 0
    if (this.shot) this.on.miss?.(this.shot.team)
    if (Math.abs(ball.x) > LX) {
      const end = ball.x > 0 ? 0 : 1 // the team attacking this goal
      if (last === end) this.restart('GOAL KICK', 1 - end, Math.sign(ball.x) * (LX - 5.5), Math.sign(ball.z || 1) * 5)
      else this.restart('CORNER', end, Math.sign(ball.x) * (LX - .3), Math.sign(ball.z || 1) * (LZ - .3))
    } else this.restart('THROW-IN', 1 - last, clamp(ball.x, -LX + 1, LX - 1), Math.sign(ball.z) * LZ)
  }

  // ---------- picture ----------
  build() {
    const s = this.scene = new THREE.Scene()
    s.background = new THREE.Color('#050a1c'); s.fog = new THREE.Fog('#0a1434', 90, 230)
    this.ray = new THREE.Raycaster(); this.look = new THREE.Vector3(); this.eye = new THREE.Vector3(0, 19, 62)
    this.cam = new THREE.PerspectiveCamera(14, TV_ASPECT, 2, 300)
    s.add(new THREE.HemisphereLight('#cfe0ff', '#24401c', 1.15))
    const lamp = (x, y, z, k, shadow) => {
      const l = new THREE.DirectionalLight('#f4f8ff', k); l.offset = new THREE.Vector3(x, y, z); s.add(l, l.target)
      if (shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); Object.assign(l.shadow.camera, { left: -34, right: 34, top: 26, bottom: -26, near: 10, far: 130 }); l.shadow.bias = -.0006; l.shadow.normalBias = .03; l.shadow.radius = 2.5; l.shadow.intensity = .8 }
      return l
    }
    this.lamps = [lamp(-34, 46, 26, 2.3, true), lamp(38, 44, -24, 1.5), lamp(6, 30, 50, .8)]
    this.stadium = new Stadium(s)

    // shirt numbers above, sponsors below
    const print = texture(1408, 256, (g) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, 1408, 256); g.fillStyle = '#fff'; g.font = `800 112px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'
      for (let i = 0; i < 11; i++) g.fillText(i + 1, i * 128 + 64, 70, 118)
      g.font = `800 104px ${FONT}`; g.scale(1.9, 1); ['K3VIN', 'MAX'].forEach((t, i) => g.fillText(t, (352 + i * 704) / 1.9, 198))
    }, null, true)
    this.ready = loadSquad().then(async (squad) => {
      const group = new THREE.Group(), bodies = []
      for (const p of this.players) {
        const body = new Footballer(squad, { ...KITS[p.team], ...(p.gk ? KEEPERS[p.team] : {}), team: p.team, number: p.i + 1, face: FACES[p.team][p.i], body: (p.i + p.team) % 2, size: 1.05 + (p.i * 37 % 10) * .008 }, print)
        bodies.push(body); group.add(body.mesh)
      }
      // hand everything to the graphics card before the players walk on
      for (const t of new Set([...squad.bodies, ...squad.heads].flatMap((o) => [o.map, o.mask, o.bump, o.face?.map, o.face?.normalMap, o.strands?.map]))) if (t) this.r.initTexture(t)
      this.r.setRenderTarget(this.target); const compiled = this.r.compileAsync(group, this.cam, s); this.r.setRenderTarget(null); await compiled
      this.players.forEach((p, i) => { p.body = bodies[i] }); s.add(group)
      this.render(0); this.snap = true // draw one frame now, so scrolling to the TV doesn't stutter
    }).catch((e) => console.error('Players did not load:', e))
    // soft contact shadows, so feet sit on the grass from every lamp
    const soft = texture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, 'rgba(0,12,0,.6)'); r.addColorStop(1, 'rgba(0,12,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64) })
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 23)
    this.shade.frustumCulled = false; s.add(this.shade)

    // a ball with proper panels: dark where a point is closest to one of 12 corners
    const bm = new THREE.MeshStandardMaterial({ roughness: .35, emissive: '#30343c' })
    bm.onBeforeCompile = (o) => {
      o.vertexShader = o.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = normalize(position);')
      o.fragmentShader = o.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <color_fragment>', 'vec3 q = abs(normalize(vB)); float m = max(max(dot(q, vec3(0., .526, .851)), dot(q, vec3(.526, .851, 0.))), dot(q, vec3(.851, 0., .526))); diffuseColor.rgb = mix(vec3(.95), vec3(.02, .1, .5), smoothstep(.925, .935, m));')
    }
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(.15, 24, 18), bm); this.ballMesh.castShadow = true; s.add(this.ballMesh)
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(.24, .34, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color('#00d9ff').multiplyScalar(1.6) })); s.add(this.marker)
    this.halo = new THREE.Mesh(new THREE.RingGeometry(.52, .62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#00d9ff').multiplyScalar(1.3), transparent: true, opacity: .8, depthWrite: false })); s.add(this.halo)

    this.aim = new THREE.Mesh(new THREE.RingGeometry(.62, .76, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .9, depthWrite: false })); s.add(this.aim)

    this.hud = document.createElement('canvas'); this.hud.width = HUD.w; this.hud.height = HUD.h
    this.hudMap = new THREE.CanvasTexture(this.hud); this.hudMap.generateMipmaps = true; this.hudMap.minFilter = THREE.LinearMipmapLinearFilter; this.hudMap.anisotropy = 4
  }

  paintRadar(g, W, H, pill) {
    const rw = 200, rh = 126, rx = W - rw - 34, ry = H - rh - 26
    pill(rx, ry, rw, rh, 'rgba(6,16,30,.6)', 6); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; g.strokeRect(rx + 6, ry + 6, rw - 12, rh - 12); g.beginPath(); g.moveTo(rx + rw / 2, ry + 6); g.lineTo(rx + rw / 2, ry + rh - 6); g.stroke()
    const dot = (o, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(rx + rw / 2 + clamp(o.x / LX, -1, 1) * (rw / 2 - 9), ry + rh / 2 + clamp(o.z / LZ, -1, 1) * (rh / 2 - 9), r, 0, 7); g.fill() }
    for (const p of this.players) dot(p, 4.5, p.team ? '#fff' : '#3d86ff'); dot(this.active, 6.5, '#00d9ff'); dot(this.ball, 3.5, '#ffb800')
  }

  paintHud() {
    const g = this.hud.getContext('2d'), W = HUD.w, H = HUD.h, pill = (x, y, w, h, c, r = 8) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill() }
    const text = (t, x, y, size, c, align = 'center') => { g.font = `800 ${size}px ${FONT}`; g.fillStyle = c; g.textAlign = align; g.fillText(t, x, y) }
    g.clearRect(0, 0, W, H); g.textBaseline = 'middle'
    pill(36, 30, 426, 56, 'rgba(6,10,28,.88)'); pill(36, 30, 10, 56, '#0a55e0', 3); pill(320, 30, 0, 56, '#c4202f', 0)
    text('K3V', 98, 60, 33, '#fff'); pill(146, 30, 116, 56, '#fff', 0); text(`${this.score[0]} - ${this.score[1]}`, 204, 60, 36, '#0657da'); text('MAX', 312, 60, 33, '#fff'); pill(356, 30, 5, 56, '#c4202f', 0)
    const c = Math.min(5400, this.clock); text(`${String(Math.floor(c / 60)).padStart(2, '0')}:${String(Math.floor(c % 60)).padStart(2, '0')}`, 411, 60, 27, '#00d9ff')
    if (!this.human) { pill(W - 196, 30, 160, 50, this.paused ? '#ffb800' : '#e0203a'); text(this.paused ? 'PAUSED' : 'LIVE', W - 116, 57, 28, this.paused ? '#16171c' : '#fff') }
    const calm = this.goalFlash <= .5
    if (this.human && !this.ended && calm) {
      text(NAMES[this.active.i].toUpperCase(), 44, H - 62, 32, '#fff', 'left')
      pill(44, H - 38, 210, 11, 'rgba(255,255,255,.28)', 5)
      if (this.charge) { const k = clamp((this.time - this.charge.at) / .85, 0, 1); pill(44, H - 38, 210 * k, 11, k > .88 ? '#ff3b4f' : '#00d9ff', 5) }
    }
    if (calm) this.paintRadar(g, W, H, pill)
    if (this.goalFlash > .5) {
      const w = clamp((4.6 - this.goalFlash) / .25, 0, 1) * W
      pill(0, H * .7, w, 150, this.scoredBy ? '#f2f3f5' : '#0657da', 0)
      if (w === W) { text('GOAL!', W / 2, H * .7 + 62, 112, this.scoredBy ? '#c4202f' : '#fff'); text(this.scorer ? this.scoredBy ? 'Max United' : `${NAMES[this.scorer.i]}  ${Math.ceil(this.clock / 60)}'` : 'Own goal', W / 2, H * .7 + 126, 30, this.scoredBy ? '#16171c' : '#00d9ff') }
    } else if (this.noteAge < 1.5) { g.font = `800 34px ${FONT}`; const w = g.measureText(this.note).width + 56; pill(W / 2 - w / 2, 30, w, 56, 'rgba(6,10,28,.88)'); text(this.note, W / 2, 60, 34, '#fff') }
    if (this.tip && this.noteAge > 1.2) {
      const [key, what] = this.tip, k = this.keys[key]
      g.font = `800 30px ${FONT}`; const kw = Math.max(48, g.measureText(k).width + 30), w = kw + g.measureText(what).width + 58, x = W / 2 - w / 2, y = H - 92
      pill(x, y, w, 64, '#0a0a0f', 12); pill(x + 9, y + 9, kw, 46, key === 'shoot' ? '#00d9ff' : '#fff', 8); text(k, x + 9 + kw / 2, y + 34, 30, '#0a0a0f'); text(what, x + kw + 29, y + 34, 30, '#fff', 'left')
    }
    const banner = (a, b) => { g.fillStyle = 'rgba(4,10,32,.62)'; g.fillRect(0, 0, W, H); text(a, W / 2, H / 2 - 40, 104, '#fff'); g.font = `800 38px ${FONT}`; const w = g.measureText(b).width + 72; pill(W / 2 - w / 2, H / 2 + 44, w, 74, '#00d9ff', 37); text(b, W / 2, H / 2 + 84, 38, '#0a0a0f') }
    if (this.ended) { const [a, b] = this.score; banner(a > b ? 'YOU WIN' : a < b ? 'YOU LOSE' : 'DRAW', `${a} - ${b}   ${`${this.keys.start} TO PLAY AGAIN`}`) }
    else if (this.paused) banner('PAUSED', `${this.keys.start} TO RESUME`)
    else if (!this.human) { const b = `${this.keys.start} TO PLAY`; g.font = `800 36px ${FONT}`; const w = g.measureText(b).width + 70; pill(W / 2 - w / 2, H - 104, w, 68, '#00d9ff', 34); text(b, W / 2, H - 67, 36, '#0a0a0f') }
    this.hudMap.needsUpdate = true
  }

  // average frame time in seconds; drops the picture size when it stays high
  fit(avg) {
    if (avg < .021 || this.size >= SIZES.length - 1) return false
    const w = SIZES[++this.size]; this.target.setSize(w, Math.round(w / TV_ASPECT)); return true
  }

  render(dt) {
    const b = this.ball, m = new THREE.Matrix4(), run = this.paused || this.ended ? 0 : dt * this.slow, party = this.goalFlash > 0
    for (const p of this.players) { p.gaze = turn(Math.atan2(b.x - p.x, b.z - p.z), p.face); p.body?.pose(p, run || 1e-4, this.time) }
    this.players.forEach((p, i) => this.shade.setMatrixAt(i, m.makeScale(1.5, 1, 1.1).setPosition(p.x, .012, p.z)))
    const lift = 1 + b.y * .5; this.shade.setMatrixAt(22, m.makeScale(.5 * lift, 1, .5 * lift).setPosition(b.x, .014, b.z)); this.shade.instanceMatrix.needsUpdate = true
    const roll = new THREE.Vector3(b.x, 0, b.z).sub(this.ballMesh.position).setY(0), far = roll.length()
    if (far > .001 && far < 3) this.ballMesh.rotateOnWorldAxis(new THREE.Vector3(roll.z, 0, -roll.x).normalize(), far / .15)
    this.ballMesh.position.set(b.x, b.y + .04, b.z)
    const a = this.active; this.marker.visible = this.halo.visible = !party && !this.ended
    this.marker.position.set(a.x, 2.45 + Math.sin(this.time * 6) * .06, a.z); this.marker.rotation.y = this.time * 2; this.halo.position.set(a.x, .025, a.z)
    const t2 = this.target2; this.aim.visible = !!t2 && !party; if (t2) this.aim.position.set(t2.x, .025, t2.z)
    this.stadium.update(this.paused ? 0 : dt, party ? 1 : this.shot ? .5 : .1)

    // broadcast camera: high on the halfway line, closer in near goal and for goals
    const near = clamp((Math.abs(b.x) - 22) / 26, 0, 1), hero = party && this.scorer && this.slow > .6 ? this.scorer : null, e = this.snap ? 1 : 1 - Math.exp(-dt * (party ? 3.2 : 2.7)); this.snap = false
    const lead = this.owner ? this.owner.vx * .7 : b.vx * .3, tx = hero ? hero.x : clamp(b.x + clamp(lead, -7, 7), -41, 41), tz = hero ? hero.z : b.z * .62 + (b.z > 12 ? 1.5 : 0)
    this.look.x += (tx - this.look.x) * e; this.look.z += (tz - this.look.z) * e; this.look.y += ((hero ? 1.1 : 0) - this.look.y) * e
    const fov = hero ? 6.5 : party ? 10 : 14.2 - near * 1.4
    this.cam.fov += (fov - this.cam.fov) * e; this.cam.updateProjectionMatrix()
    this.eye.set(this.look.x * .8, 19 - near * 2, 62); this.cam.position.lerp(this.eye, e); this.cam.lookAt(this.look)
    for (const l of this.lamps) { l.target.position.set(this.look.x, 0, this.look.z); l.position.copy(l.target.position).add(l.offset); l.target.updateMatrixWorld() }

    if ((this.hudAge += dt) > (this.charge || party ? .03 : .1)) { this.hudAge = 0; this.paintHud() }
    const { enabled, type } = this.r.shadowMap; this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap
    this.r.setRenderTarget(this.target); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null)
    Object.assign(this.r.shadowMap, { enabled, type })
  }
}
