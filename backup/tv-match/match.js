// A small football match that plays itself on the living-room TV. The pink team
// is "yours": its moves are reported back so the controller can act them out,
// and pressing the controller's buttons really passes, shoots and tackles.
import * as THREE from 'three'

export const TV_ASPECT = 249.5 / 135.7 // the television in room.webp
const W = 1280, H = Math.round(W / TV_ASPECT)
const LX = 52.5, LZ = 34, GOAL = 3.66, SIZE = 1.3
const FONT = '"Host Grotesk", "Helvetica Neue", Arial, sans-serif'
const SPOTS = [[-.95, 0], [-.6, -.24], [-.6, .24], [-.52, -.75], [-.52, .75], [-.22, 0], [-.1, -.45], [-.1, .45], [.3, 0], [.22, -.72], [.22, .72]]
const NAMES = ['Mehta', 'Rao', 'Silva', 'Khan', 'Okoye', 'Vinci', 'Lund', 'Costa', 'Kevin', 'Reyes', 'Singh']
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

function texture(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat) }
  return t
}

export class Match {
  constructor(renderer) {
    this.r = renderer
    this.target = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 })
    this.stick = new THREE.Vector2()
    this.down = { cross: 0, circle: 0, triangle: 0, square: 0 } // seconds each button stays pressed
    this.rumble = 0; this.goalFlash = 0
    this.score = [0, 0]; this.clock = 63 * 60; this.hudAge = 1; this.time = 0
    this.players = [0, 1].flatMap((team) => SPOTS.map(([hx, hz], i) => ({ team, i, hx, hz, gk: i === 0, x: 0, z: 0, vx: 0, vz: 0, face: 0, phase: rnd(6), stun: 0, pace: rnd(7.6, 6.7) })))
    this.ball = { x: 0, y: .11, z: 0, vx: 0, vy: 0, vz: 0 }
    this.active = this.players[8] // the player you control
    this.build()
    this.kickoff(0)
  }

  // ---------- rules ----------
  dir(team) { return team ? -1 : 1 }
  kickoff(team) {
    for (const p of this.players) { p.x = this.dir(p.team) * Math.min(-.02, p.hx - .18) * LX; p.z = p.hz * 30; p.vx = p.vz = p.stun = 0; p.face = this.dir(p.team) * Math.PI / 2 }
    const taker = this.players[team * 11 + 8]
    taker.x = -this.dir(team) * .8; taker.z = 0
    Object.assign(this.ball, { x: 0, y: .11, z: 0, vx: 0, vy: 0, vz: 0 })
    this.take(taker); this.pause = .7; this.after = null
  }
  take(p) { this.owner = p; this.kicker = null; this.shot = null; this.think = rnd(1.3, .5) }
  release(p, vx, vy, vz) {
    Object.assign(this.ball, { vx, vy, vz }); this.kicker = p; this.kickAge = 0; this.owner = null; p.kick = .3
    if (p.team === 0) this.rumble = Math.max(this.rumble, .25)
  }
  pass(p, far = false) {
    const d = this.dir(p.team)
    let best = null, top = -1e9
    for (const q of this.players) {
      if (q.team !== p.team || q === p || q.gk) continue
      const l = gap(p, q); if (l < 5 || l > (far ? 48 : 30)) continue
      const room = Math.min(...this.players.filter((o) => o.team !== p.team).map((o) => gap(o, q)))
      const s = (q.x - p.x) * d * (far ? .9 : .5) + Math.min(room, 9) * 1.3 - Math.abs(l - (far ? 26 : 14)) * .35 + rnd(5)
      if (s > top) { top = s; best = q }
    }
    if (!best) return this.shoot(p)
    const lead = far ? 1.1 : .45, tx = best.x + best.vx * lead + (far ? d * 5 : 0), tz = best.z + best.vz * lead, l = Math.hypot(tx - p.x, tz - p.z)
    const v = far ? 9 + l * .55 : 9.5 + l * .5
    this.release(p, (tx - p.x) / l * v, far ? 6 : .4, (tz - p.z) / l * v)
    this.receiver = best
  }
  shoot(p) {
    const gx = this.dir(p.team) * LX, tz = rnd(4.1, -4.1), dx = gx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz), v = 25 + rnd(6)
    this.release(p, dx / l * v, clamp(l * .12, 1.6, 5.5) + rnd(1.6), dz / l * v)
    this.shot = { team: p.team, saved: Math.random() < .5, by: p }; this.receiver = null
    if (p.team === 0) this.rumble = .7
  }
  tackle(p) {
    if (!this.owner || gap(p, this.owner) > 3.4) return
    p.kick = .3
    if (Math.random() < .7) { this.owner.stun = .9; this.take(p); if (p.team === 0) this.rumble = .6 }
  }
  // what you press on the controller
  press(name) {
    if (!(name in this.down) || this.pause > 0) return
    const o = this.owner
    if (o?.team === 0) { if (name === 'circle') this.shoot(o); else this.pass(o, name !== 'cross') }
    else if (o) this.tackle(this.active)
  }
  goal(team) {
    this.score[team]++; this.scorer = this.shot?.by ?? this.kicker; this.scoredBy = team
    this.goalFlash = 3.2; this.pause = 3.4; this.after = () => this.kickoff(1 - team); this.rumble = team ? .4 : 1.4; this.shot = null; this.hudAge = 1
  }

  step(dt) {
    this.time += dt
    for (const k in this.down) this.down[k] = Math.max(0, this.down[k] - dt)
    this.rumble = Math.max(0, this.rumble - dt * 1.3); this.goalFlash = Math.max(0, this.goalFlash - dt)
    const { ball, players } = this, own = this.owner
    if (this.pause > 0) { this.pause -= dt; if (this.pause <= 0) this.after?.() }
    else {
      this.clock += dt * 9
      if (this.clock > 90 * 60) { this.clock = 0; this.score = [0, 0]; return this.kickoff(0) }
    }
    const frozen = this.pause > 0

    // who chases: the closest two on each side
    const near = [0, 1].map((t) => players.filter((p) => p.team === t && !p.gk).sort((a, b) => gap(a, ball) - gap(b, ball)))
    if (own?.team === 0) this.active = own
    else if (!this.active || this.active.team || gap(near[0][0], ball) + 2.5 < gap(this.active, ball) || this.active.gk) this.active = near[0][0]

    for (const p of players) {
      const d = this.dir(p.team), attack = own ? own.team === p.team : false
      let tx = d * p.hx * 44 + ball.x * .42 + (attack ? d * 9 : -d * 4), tz = p.hz * 27 + ball.z * .28, pace = p.pace * .8
      if (p.gk) { tx = -d * (LX - 1.2 - clamp((ball.x * d + 10) * .12, 0, 7)); tz = clamp(ball.z * .16, -3, 3); pace = 5 }
      if (own === p) {
        const foe = near[1 - p.team][0], fd = gap(p, foe)
        tx = p.x + d * 9; tz = p.z + (Math.abs(p.x) > 30 ? -p.z * .3 : Math.sin(this.time * .7 + p.i) * 3)
        if (fd < 5) tz += Math.sign(p.z - foe.z || 1) * (5 - fd) * 1.6
        pace = p.pace * .92
      } else if (!own && this.receiver === p) { tx = ball.x + ball.vx * .35; tz = ball.z + ball.vz * .35; pace = p.pace * 1.1 }
      else if (!attack && !p.gk && p === near[p.team][0]) { tx = ball.x + (own ? own.vx * .3 : ball.vx * .3); tz = ball.z + (own ? own.vz * .3 : ball.vz * .3); pace = p.pace }
      else if (own && !attack && p === near[p.team][1]) { tx = ball.x - d * 5; tz = ball.z * .85; pace = p.pace * .9 }
      if (p.gk && this.shot && this.shot.team !== p.team) { tz = clamp(ball.z + ball.vz * .15, -3.4, 3.4); pace = 7.5 }
      if (frozen) {
        if (this.goalFlash > 0 && p.team === this.scoredBy && this.scorer && !p.gk) { tx = d * 44 + Math.sin(p.i * 2.4) * 3; tz = 26 + Math.cos(p.i * 2.4) * 3; pace = 6 } else pace = 0
      }
      p.stun = Math.max(0, p.stun - dt); if (p.stun) pace = .6
      const dx = clamp(tx, -LX, LX) - p.x, dz = clamp(tz, -LZ, LZ) - p.z, l = Math.hypot(dx, dz) || 1, v = pace * clamp(l / 2.5, 0, 1), ease = 1 - Math.exp(-dt * 5)
      p.vx += (dx / l * v - p.vx) * ease; p.vz += (dz / l * v - p.vz) * ease
      for (const q of players) if (q !== p) { const s = gap(p, q); if (s < 1.1 && s > .01) { p.x += (p.x - q.x) / s * dt * 2; p.z += (p.z - q.z) / s * dt * 2 } }
      p.x = clamp(p.x + p.vx * dt, -LX - 1, LX + 1); p.z = clamp(p.z + p.vz * dt, -LZ - 1, LZ + 1)
      const sp = Math.hypot(p.vx, p.vz), want = sp > .7 ? Math.atan2(p.vx, p.vz) : Math.atan2(ball.x - p.x, ball.z - p.z)
      p.face += Math.atan2(Math.sin(want - p.face), Math.cos(want - p.face)) * (1 - Math.exp(-dt * 9))
      p.speed = sp; p.phase += sp * dt * 1.75; p.kick = Math.max(0, (p.kick || 0) - dt)
    }

    if (own) {
      const f = .75 + Math.max(0, Math.sin(own.phase)) * .35
      const k = 1 - Math.exp(-dt * 16)
      ball.x += (own.x + Math.sin(own.face) * f - ball.x) * k; ball.z += (own.z + Math.cos(own.face) * f - ball.z) * k; ball.y = .15
      ball.vx = own.vx; ball.vz = own.vz
      if (!frozen) {
        const foe = near[1 - own.team][0], fd = gap(foe, own), toGoal = Math.hypot(this.dir(own.team) * LX - own.x, own.z)
        this.think -= dt
        if (fd < 1.5 && !foe.stun && Math.random() < dt * 1.5) { if (foe.team === 0) this.down.square = .2; own.stun = .7; foe.kick = .3; this.take(foe) }
        else if (this.think <= 0 || (fd < 2.4 && this.think < .5) || own.gk && this.think < .7) {
          const mine = own.team === 0
          if (toGoal < 23 && Math.abs(own.z) < 17) { if (mine) this.down.circle = .28; this.shoot(own) }
          else if (own.gk || Math.random() < .8 || fd < 2.4) { const far = own.gk || Math.random() < .28; if (mine) this.down[far ? 'triangle' : 'cross'] = .2; this.pass(own, far) }
          else this.think = rnd(1.2, .5)
        }
      }
    } else {
      this.kickAge += dt
      ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt
      ball.vy -= 9.8 * dt
      if (ball.y < .15) { ball.y = .15; ball.vy = Math.abs(ball.vy) > 1.2 ? -ball.vy * .5 : 0 }
      const drag = Math.exp(-dt * (ball.y < .2 ? .55 : .12)); ball.vx *= drag; ball.vz *= drag
      if (!frozen) {
        if (Math.abs(ball.x) > LX) {
          const side = ball.x > 0 ? 0 : 1
          if (Math.abs(ball.z) < GOAL && ball.y < 2.44) this.goal(side)
          else { const k = players[(1 - side) * 11]; k.x = Math.sign(ball.x) * (LX - 5); k.z = 0; this.shot = null; this.take(k); this.think = 1.1 }
        } else if (Math.abs(ball.z) > LZ) {
          const t = 1 - (this.kicker?.team ?? 0), q = near[t][0]
          q.x = ball.x; q.z = Math.sign(ball.z) * (LZ - .4); this.take(q); this.think = .7
        } else {
          let best = null, bd = 1.25
          for (const p of players) {
            if (p === this.kicker && this.kickAge < .5 || p.stun) continue
            if (this.shot && !p.gk && this.kickAge < 1.2) continue
            if (this.shot && p.gk && !this.shot.saved) continue
            const l = gap(p, ball), reach = p.gk && this.shot ? 2.6 : 1.25
            if (ball.y < (p.gk ? 2.6 : 1.7) && l < reach && l < Math.max(bd, reach)) { bd = l; best = p }
          }
          if (best) { if (best.gk && this.shot) this.rumble = Math.max(this.rumble, .3); this.take(best); if (best.gk) this.think = 1.4 }
        }
      } else if (this.goalFlash > 0 && Math.abs(ball.x) > LX + 1.7) { ball.vx = ball.vz = 0; ball.x = Math.sign(ball.x) * (LX + 1.7) } // caught by the net
    }

    const a = this.active, s = frozen ? 0 : 1 / 7.5
    this.stick.x += (clamp(a.vx * s, -1, 1) - this.stick.x) * (1 - Math.exp(-dt * 8)); this.stick.y += (clamp(-a.vz * s, -1, 1) - this.stick.y) * (1 - Math.exp(-dt * 8))
  }

  // ---------- picture ----------
  build() {
    const s = this.scene = new THREE.Scene()
    s.background = new THREE.Color('#0a1020')
    s.add(new THREE.HemisphereLight('#dfeaff', '#2f5a2a', 1.5))
    const sun = new THREE.DirectionalLight('#fff7e6', 2.6); sun.position.set(-20, 50, 35); s.add(sun)
    this.cam = new THREE.PerspectiveCamera(14.5, TV_ASPECT, 5, 300); this.cam.position.set(0, 24, 74); this.look = new THREE.Vector3()

    // pitch
    const M = 6, pw = (LX + M) * 2, ph = (LZ + M) * 2, k = 2048 / pw
    const turf = texture(2048, Math.round(ph * k), (g, w, h) => {
      for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#3c8a35' : '#327a2d'; g.fillRect((M + i * 5.25) * k, 0, 5.25 * k + 1, h) }
      g.fillStyle = '#2f722b'; g.fillRect(0, 0, M * k, h); g.fillRect(w - M * k, 0, M * k, h)
      for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() > .5 ? 'rgba(255,255,190,.05)' : 'rgba(0,20,0,.09)'; g.fillRect(rnd(w), rnd(h), 2, 2 + rnd(5)) }
      g.setTransform(k, 0, 0, k, w / 2, h / 2); g.strokeStyle = g.fillStyle = 'rgba(255,255,255,.92)'; g.lineWidth = .2
      g.strokeRect(-LX, -LZ, LX * 2, LZ * 2); g.beginPath(); g.moveTo(0, -LZ); g.lineTo(0, LZ); g.stroke()
      g.beginPath(); g.arc(0, 0, 9.15, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, .35, 0, 7); g.fill()
      for (const q of [-1, 1]) {
        g.strokeRect(q > 0 ? LX - 16.5 : -LX, -20.16, 16.5, 40.32); g.strokeRect(q > 0 ? LX - 5.5 : -LX, -9.16, 5.5, 18.32)
        g.beginPath(); g.arc(q * (LX - 11), 0, .3, 0, 7); g.fill()
        const a = Math.acos(5.5 / 9.15); g.beginPath(); g.arc(q * (LX - 11), 0, 9.15, q > 0 ? Math.PI - a : -a, q > 0 ? Math.PI + a : a); g.stroke()
      }
    })
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: turf })); s.add(grass)

    // stands full of people, and lit boards in front of them
    const crowd = (repeat) => new THREE.MeshBasicMaterial({ map: texture(1024, 512, (g, w, h) => {
      g.fillStyle = '#0d1226'; g.fillRect(0, 0, w, h)
      for (let y = 6; y < h; y += 17) for (let x = 4 + (y % 2) * 6; x < w; x += 12) {
        if (Math.random() < .1) continue
        g.fillStyle = ['#ff2e63', '#d8255a', '#ffd800', '#e9e9ee', '#39406e', '#222a55', '#8b2747'][Math.floor(rnd(7))]; g.globalAlpha = rnd(.42, .16)
        g.fillRect(x, y + 4 + rnd(2), 9, 11); g.fillStyle = ['#d9a583', '#8a5a3c', '#f0c8a8', '#5d3b28'][Math.floor(rnd(4))]; g.beginPath(); g.arc(x + 4.5, y + 1, 3.4, 0, 7); g.fill()
      }
      g.globalAlpha = 1
    }, repeat) })
    const stand = (w, x, z, ry, rep) => { const h = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(w, 34), crowd(rep)); m.rotation.x = -.95; m.position.set(0, 11, -13); h.add(m); h.position.set(x, 0, z); h.rotation.y = ry; s.add(h) }
    stand(170, 0, -LZ - M - 1, 0, [3.4, 1.3]); stand(110, -LX - M - 4, 0, Math.PI / 2, [2.6, 1.6]); stand(110, LX + M + 4, 0, -Math.PI / 2, [2.6, 1.6])
    this.ads = texture(2048, 64, (g, w, h) => {
      g.fillStyle = '#16115e'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'
      let x = 0
      for (const [t, bg, fg] of [['K3VIN', '#ffd800', '#16115e'], ['केVIN द विNCI', '#16115e', '#ffd800'], ['PLAY IT LOUD', '#ff2e63', '#fff'], ['△ ○ ✕ □', '#0b0d1a', '#fff']]) {
        g.fillStyle = bg; g.fillRect(x, 0, w / 4, h); g.fillStyle = fg; g.font = `800 46px ${FONT}`; g.textAlign = 'center'; g.fillText(t, x + w / 8, h / 2 + 3); x += w / 4
      }
    }, [2, 1])
    const board = new THREE.Mesh(new THREE.PlaneGeometry(pw + 6, 1.7), new THREE.MeshBasicMaterial({ map: this.ads })); board.position.set(0, .85, -LZ - 4.2); s.add(board)
    for (const q of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(ph, 1.7), board.material); b.position.set(q * (LX + 5), .85, 0); b.rotation.y = -q * Math.PI / 2; s.add(b) }

    // goals
    const white = new THREE.MeshLambertMaterial({ color: '#fff' })
    const net = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, map: texture(64, 64, (g) => { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 5; g.strokeRect(0, 0, 64, 64) }, [1, 1]) })
    for (const q of [-1, 1]) {
      const bar = (a, b) => { const v = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, v.length(), 10), white); m.position.copy(a).addScaledVector(v, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); s.add(m) }
      const P = (x, y, z) => new THREE.Vector3(q * (LX + x), y, z)
      bar(P(0, 0, -GOAL), P(0, 2.5, -GOAL)); bar(P(0, 0, GOAL), P(0, 2.5, GOAL)); bar(P(0, 2.5, -GOAL), P(0, 2.5, GOAL))
      const quad = (a, b, c, d, u, v) => { const g = new THREE.BufferGeometry().setFromPoints([a, b, c, d]); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, v], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); s.add(new THREE.Mesh(g, net)) }
      quad(P(2.1, 0, -GOAL), P(2.1, 0, GOAL), P(1, 2.5, GOAL), P(1, 2.5, -GOAL), 24, 9); quad(P(0, 2.5, -GOAL), P(0, 2.5, GOAL), P(1, 2.5, GOAL), P(1, 2.5, -GOAL), 24, 4)
      for (const e of [-GOAL, GOAL]) quad(P(0, 0, e), P(2.1, 0, e), P(1, 2.5, e), P(0, 2.5, e), 7, 9)
    }

    // players: one instanced mesh per body part
    const part = (geo, colors) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), 22), c = new THREE.Color()
      this.players.forEach((p, i) => m.setColorAt(i, c.set(colors(p))))
      m.frustumCulled = false; s.add(m); return m
    }
    const kit = (home, away, keep) => (p) => p.gk ? keep[p.team] : p.team ? away : home
    const skinTone = (p) => ['#c58f6c', '#7a4a30', '#e8bd9b', '#9a6545'][(p.i * 7 + p.team) % 4], hair = (p) => ['#1a120d', '#2b1a10', '#0e0c0b', '#6b4423'][(p.i * 5 + p.team) % 4]
    const limb = (r1, r2, l) => new THREE.CylinderGeometry(r1, r2, l, 9).translate(0, -l / 2, 0)
    const shirt = kit('#ff2e63', '#f4f5f8', ['#ffd800', '#35d07f'])
    this.parts = {
      torso: part(new THREE.CapsuleGeometry(.2, .34, 5, 12).scale(1.12, 1, .72), shirt),
      hips: part(new THREE.CylinderGeometry(.2, .24, .3, 12).scale(1, 1, .8), kit('#16115e', '#c4202f', ['#b39700', '#1f8a52'])),
      head: part(new THREE.SphereGeometry(.125, 14, 12).scale(.9, 1.12, 1), skinTone),
      hair: part(new THREE.SphereGeometry(.132, 14, 8, 0, 7, 0, 1.5).scale(.95, 1.12, 1.03), hair),
      thighL: part(limb(.1, .075, .42), skinTone), thighR: part(limb(.1, .075, .42), skinTone),
      shinL: part(limb(.075, .055, .44), kit('#16115e', '#f4f5f8', ['#ffd800', '#35d07f'])), shinR: part(limb(.075, .055, .44), kit('#16115e', '#f4f5f8', ['#ffd800', '#35d07f'])),
      footL: part(new THREE.BoxGeometry(.1, .08, .26).translate(0, -.45, .06), () => '#111'), footR: part(new THREE.BoxGeometry(.1, .08, .26).translate(0, -.45, .06), () => '#ffe14a'),
      armL: part(limb(.065, .05, .52), shirt), armR: part(limb(.065, .05, .52), shirt),
      handL: part(new THREE.SphereGeometry(.055, 8, 8).translate(0, -.56, 0), skinTone), handR: part(new THREE.SphereGeometry(.055, 8, 8).translate(0, -.56, 0), skinTone),
    }
    // floodlight shadows: a cross of soft streaks under each player
    const soft = texture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,20,0,.55)'); r.addColorStop(1, 'rgba(0,20,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64) })
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false }), 45)
    this.shade.frustumCulled = false; s.add(this.shade)
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(.2, 20, 16), new THREE.MeshLambertMaterial({ emissive: '#555', map: texture(128, 64, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#1b1b2a'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc((i * 43) % 128, 8 + (i * 23) % 52, 7, 0, 7); g.fill() } }) }))
    s.add(this.ballMesh)
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(.32, .5, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffd800' })); s.add(this.marker)

    // score bug, radar, and the goal banner
    this.hud = document.createElement('canvas'); this.hud.width = W; this.hud.height = H
    this.hudMap = new THREE.CanvasTexture(this.hud); this.hudMap.colorSpace = THREE.SRGBColorSpace; this.hudMap.generateMipmaps = false; this.hudMap.minFilter = THREE.LinearFilter
    this.hudScene = new THREE.Scene(); this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.hudScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: this.hudMap, transparent: true, depthTest: false })))
  }

  paintHud() {
    const g = this.hud.getContext('2d'), pill = (x, y, w, h, c, r = 8) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill() }
    const text = (t, x, y, size, c, align = 'center') => { g.font = `800 ${size}px ${FONT}`; g.fillStyle = c; g.textAlign = align; g.fillText(t, x, y) }
    g.clearRect(0, 0, W, H); g.textBaseline = 'middle'
    pill(40, 34, 420, 58, 'rgba(12,10,48,.92)'); pill(40, 34, 10, 58, '#ff2e63', 3)
    text('K3V', 105, 65, 34, '#fff'); pill(152, 34, 116, 58, '#ffd800', 0); text(`${this.score[0]} - ${this.score[1]}`, 210, 65, 36, '#16115e'); text('MAX', 316, 65, 34, '#fff')
    const m = Math.floor(this.clock / 60), sec = Math.floor(this.clock % 60); text(`${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`, 408, 65, 28, '#ffd800')
    text(NAMES[this.active.i].toUpperCase(), 44, H - 48, 34, '#fff', 'left')
    const rw = 220, rh = 138, rx = W / 2 - rw / 2, ry = H - rh - 24
    pill(rx, ry, rw, rh, 'rgba(8,20,16,.55)', 6); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; g.strokeRect(rx + 6, ry + 6, rw - 12, rh - 12); g.beginPath(); g.moveTo(W / 2, ry + 6); g.lineTo(W / 2, ry + rh - 6); g.stroke()
    const dot = (o, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(W / 2 + o.x / LX * (rw / 2 - 10), ry + rh / 2 + clamp(o.z / LZ, -1, 1) * (rh / 2 - 10), r, 0, 7); g.fill() }
    for (const p of this.players) dot(p, p === this.active ? 6 : 4.5, p === this.active ? '#ffd800' : p.team ? '#fff' : '#ff2e63'); dot(this.ball, 3.5, '#111')
    if (this.goalFlash > 0) {
      pill(0, H * .36, W, 170, this.scoredBy ? '#f4f5f8' : '#ff2e63', 0)
      text('GOAL!', W / 2, H * .36 + 72, 130, this.scoredBy ? '#c4202f' : '#fff')
      const who = this.scorer?.team === this.scoredBy ? this.scoredBy ? 'Max United' : NAMES[this.scorer.i] : ''; text(who, W / 2, H * .36 + 145, 34, this.scoredBy ? '#16115e' : '#fff')
    }
    this.hudMap.needsUpdate = true
  }

  render(dt) {
    const base = new THREE.Matrix4(), m = new THREE.Matrix4(), t = new THREE.Matrix4(), P = this.parts
    const set = (part, i, x, y, z, rx = 0, rz = 0) => { part.setMatrixAt(i, m.copy(base).multiply(t.makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z))) }
    this.players.forEach((p, i) => {
      const run = clamp((p.speed || 0) / 6.5, 0, 1), a = Math.sin(p.phase), swing = a * .85 * run, lean = run * .16, joy = this.goalFlash > 0 && p.team === this.scoredBy
      const bounce = Math.abs(Math.cos(p.phase)) * .06 * run, dive = p.gk && this.shot && this.shot.team !== p.team && gap(p, this.ball) < 7 ? 1.1 * Math.sign(this.ball.z - p.z || 1) * this.dir(p.team) : 0
      p.dive = (p.dive || 0) + (dive - (p.dive || 0)) * Math.min(1, dt * 12)
      base.compose(new THREE.Vector3(p.x, bounce, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, p.face, p.dive, 'YXZ')), new THREE.Vector3(SIZE, SIZE, SIZE))
      set(P.torso, i, 0, 1.24, 0); set(P.hips, i, 0, .92, 0); set(P.head, i, 0, 1.69, .03); set(P.hair, i, 0, 1.71, .015)
      for (const [L, q] of [['L', 1], ['R', -1]]) {
        const kick = q < 0 && p.kick ? -Math.sin(p.kick / .3 * Math.PI) * 1.3 : 0, th = -swing * q + kick, bend = run * (.35 + Math.max(0, Math.cos(p.phase) * -q) * 1.15) * (kick ? .2 : 1)
        set(P['thigh' + L], i, q * .11, .86, 0, th)
        // knee: hang the shin off the end of the thigh
        const ky = .86 - Math.cos(th) * .42, kz = -Math.sin(th) * .42
        set(P['shin' + L], i, q * .11, ky, kz, th + bend); set(P['foot' + L], i, q * .11, ky, kz, th + bend)
        const arm = joy ? -2.7 : swing * q * 1.1 - .25 * run, out = q * (joy ? -.35 : p.dive ? 1.6 : .22)
        set(P['arm' + L], i, q * .25, 1.47, 0, arm, out); set(P['hand' + L], i, q * .25, 1.47, 0, arm, out)
      }
      for (const [k, ang] of [[0, .5], [1, -.65]]) this.shade.setMatrixAt(i * 2 + k, m.makeRotationY(ang).multiply(t.makeScale(2.6, 1, .85)).setPosition(p.x + Math.cos(ang) * .8, .02 + k * .01, p.z - Math.sin(ang) * .8))
    })
    const b = this.ball; this.shade.setMatrixAt(44, m.makeScale(.75, 1, .55).setPosition(b.x, .04, b.z))
    for (const k in P) P[k].instanceMatrix.needsUpdate = true
    this.shade.instanceMatrix.needsUpdate = true
    this.ballMesh.position.set(b.x, b.y + .06, b.z); this.ballMesh.rotation.z -= b.vx * dt * 2.5; this.ballMesh.rotation.x += b.vz * dt * 2.5
    this.marker.position.set(this.active.x, 2.95 + Math.sin(this.time * 6) * .08, this.active.z); this.marker.rotation.y = this.time * 2
    this.ads.offset.x = this.time * .02

    // broadcast camera, a little behind the play; it pushes in for goals
    const e = 1 - Math.exp(-dt * 2.4), zoom = this.goalFlash > 0 ? 10 : 14.5
    this.look.x += (clamp(b.x + b.vx * .25, -42, 42) - this.look.x) * e; this.look.z += (b.z * .55 - 1 - this.look.z) * e
    this.cam.fov += (zoom - this.cam.fov) * e; this.cam.updateProjectionMatrix()
    this.cam.position.x = this.look.x * .82; this.cam.lookAt(this.look.x, 0, this.look.z)

    if ((this.hudAge += dt) > .1) { this.hudAge = 0; this.paintHud() }
    this.r.setRenderTarget(this.target); this.r.render(this.scene, this.cam)
    this.r.autoClear = false; this.r.render(this.hudScene, this.flat); this.r.autoClear = true
    this.r.setRenderTarget(null)
  }
}
