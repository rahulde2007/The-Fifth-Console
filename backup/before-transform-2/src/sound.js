// Match-day sound, built from scratch: a crowd of a few hundred synthetic voices,
// chants, claps, a pea whistle, leather on ball. Nothing to download.
const RATE = 44100, rnd = (a = 1, b = 0) => b + Math.random() * (a - b)
const VOWEL = { a: [[740, 1], [1180, .6], [2600, .22]], o: [[460, 1], [820, .5], [2500, .08]], u: [[330, 1], [720, .3], [2300, .05]], e: [[500, 1], [1850, .4], [2550, .2]], i: [[320, 1], [2250, .35], [3000, .18]] }

// n people singing one sound: pitches [[time, Hz]…], vowels [[time, name]…]
function sing(c, out, at, dur, n, pitches, vowels, { attack = .08, release = .3, gain = 1, loose = .035, spread = .05 } = {}) {
  const bus = [-1, 1].map((side) => {
    const g = c.createGain(), p = c.createStereoPanner(); p.pan.value = side * .7
    VOWEL[vowels[0][1]].forEach((_, k) => {
      const f = c.createBiquadFilter(), v = c.createGain(); f.type = 'bandpass'; f.Q.value = 4 + k * 2
      for (const [t, name] of vowels) { const [hz, amp] = VOWEL[name][k]; t ? (f.frequency.linearRampToValueAtTime(hz, at + t), v.gain.linearRampToValueAtTime(amp, at + t)) : (f.frequency.setValueAtTime(hz, at), v.gain.setValueAtTime(amp, at)) }
      g.connect(f).connect(v).connect(p)
    })
    p.connect(out); return g
  })
  for (let i = 0; i < n; i++) {
    const o = c.createOscillator(), g = c.createGain(), high = i % 4 === 0 ? 2 : 1, off = 1 + (Math.random() + Math.random() - 1) * loose * 2, s = at + rnd(spread), e = at + dur + rnd(release), wob = c.createOscillator(), depth = c.createGain()
    o.type = 'sawtooth'
    for (const [t, hz] of pitches) t ? o.frequency.linearRampToValueAtTime(hz * high * off, s + t) : o.frequency.setValueAtTime(hz * high * off, s)
    wob.frequency.value = rnd(6.5, 4); depth.gain.value = pitches[0][1] * rnd(.022, .006); wob.connect(depth).connect(o.frequency)
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(gain * rnd(1.3, .5) / Math.sqrt(n), s + attack * rnd(1.5, .6)); g.gain.setValueAtTime(gain * rnd(1.1, .6) / Math.sqrt(n), at + dur * .8); g.gain.linearRampToValueAtTime(0, e)
    o.connect(g).connect(bus[i % 2]); o.start(s); wob.start(s); o.stop(e + .01); wob.stop(e + .01)
  }
}
const noise = (c, sec, pink) => {
  const b = c.createBuffer(2, RATE * sec, RATE)
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let p = 0, q = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (pink) { p = .985 * p + .13 * w; q = .86 * q + .2 * w; d[i] = (p + q + w * .12) * .6 } else d[i] = w } }
  return b
}
// hands: a scatter of short bright bursts
const clap = (d, at, k, dull = 1) => { const n = Math.floor(rnd(.022, .01) * RATE), s = Math.floor(at * RATE), hp = rnd(.75, .35); let y = 0, z = 0; for (let i = 0; i < n && s + i < d.length; i++) { const w = Math.random() * 2 - 1; y += (w - y) * (.62 * dull); z += (y - z) * (1 - hp); d[s + i] += (y - z) * k * Math.exp(-i / n * 5) * Math.min(1, i / 20) } }
const hands = (c, sec, list) => { const b = c.createBuffer(2, RATE * sec, RATE); for (const [at, k] of list) { const p = Math.random(); clap(b.getChannelData(0), at, k * (1 - p * .7)); clap(b.getChannelData(1), at + rnd(.0006), k * (.3 + p * .7)) } return b }

const BEAT = 60 / 112
export class Sound {
  constructor() { this.on = true; this.at = 0; this.heat = 0; this.chantIn = 9; this.playing = false }

  // render the crowd ahead of time, off the main thread
  prepare() { return this.ready ??= this.bake() }
  async bake() {
    // one after the other with a breath between, so the page keeps moving
    let queue = Promise.resolve()
    const make = (sec, draw) => (queue = queue.then(async () => { await new Promise((r) => setTimeout(r, 60)); const c = new OfflineAudioContext(2, Math.ceil(sec * RATE), RATE); draw(c, c.destination); return c.startRendering() }))
    const pinkish = (c, out, buf, sec, type, hz, q, env) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = q; env.forEach(([t, v], i) => i ? g.gain.linearRampToValueAtTime(v, t) : g.gain.setValueAtTime(v, 0)); s.connect(f).connect(g).connect(out); s.start(0, rnd(1)); s.stop(sec) }
    const [murmur, roar, ooh, groan, chant, second] = await Promise.all([
      make(13, (c, out) => { // hundreds of people talking and shouting at once
        const n = noise(c, 3, true); pinkish(c, out, n, 13, 'bandpass', 520, .5, [[0, .5]]); pinkish(c, out, n, 13, 'bandpass', 1500, .7, [[0, .16]])
        for (let i = 0; i < 150; i++) { const f = rnd(230, 105), v = 'aoeu'[Math.floor(rnd(4))], w = 'aoei'[Math.floor(rnd(4))], d = rnd(.8, .2); sing(c, out, rnd(12), d, 2, [[0, f], [d * .4, f * rnd(1.35, .95)], [d, f * rnd(1, .75)]], [[0, v], [d, w]], { gain: rnd(.3, .06), attack: .06, release: .12 }) }
      }),
      make(6.5, (c, out) => {
        sing(c, out, 0, 4.2, 96, [[0, 190], [.35, 330], [2.4, 300], [4.6, 215]], [[0, 'o'], [.3, 'a'], [4.2, 'a']], { attack: .16, release: 1.9, loose: .16, spread: .28, gain: 1.5 })
        sing(c, out, .2, 3.4, 40, [[0, 250], [.4, 420], [3.4, 330]], [[0, 'e'], [.4, 'e'], [3.4, 'a']], { attack: .2, release: 1.6, loose: .2, spread: .5, gain: .7 })
        const n = noise(c, 3); pinkish(c, out, n, 6.5, 'bandpass', 1300, .5, [[0, 0], [.35, .34], [2.6, .24], [6.4, 0]]); pinkish(c, out, n, 6.5, 'bandpass', 3400, .6, [[0, 0], [.45, .13], [2.4, .07], [6, 0]])
      }),
      make(2.8, (c, out) => { sing(c, out, 0, 1.5, 80, [[0, 225], [.3, 262], [1.7, 168]], [[0, 'o'], [.5, 'o'], [1.6, 'u']], { attack: .12, release: .9, loose: .09, spread: .16, gain: 1.4 }); pinkish(c, out, noise(c, 2, true), 2.8, 'bandpass', 700, .7, [[0, 0], [.2, .5], [1.4, .25], [2.7, 0]]) }),
      make(3, (c, out) => { sing(c, out, 0, 1.6, 70, [[0, 185], [.2, 190], [1.8, 112]], [[0, 'a'], [.5, 'o'], [1.6, 'u']], { attack: .1, release: 1, loose: .1, spread: .2, gain: 1.2 }) }),
      ...[[196, 'e', 'i'], [220, 'o', 'e']].map((v) => make(BEAT * 8 + 1, (c, out) => { // "Ke-vin!" clap clap clap, and an answer
        const note = (at, len, hz, a, b) => sing(c, out, at * BEAT, len * BEAT, 64, [[0, hz], [len * BEAT, hz * .985]], [[0, a], [len * BEAT, b]], { attack: .05, release: .16, loose: .018, spread: .07, gain: 1.35 })
        const [hz, a, b] = v
        if (a === 'e') { note(0, .8, hz * 1.19, 'e', 'e'); note(1, .9, hz, 'i', 'i'); note(4, .8, hz * 1.19, 'e', 'e'); note(5, .9, hz, 'i', 'i') }
        else { [[0, 1, 1], [1, .5, 1.122], [1.5, 1.4, 1.335], [4, 1, 1.335], [5, .5, 1.122], [5.5, 1.6, 1]].forEach(([t, l, k], i) => note(t, l, hz * k, i % 3 ? b : a, i % 3 ? 'e' : a)) }
        const list = []; for (const t of a === 'e' ? [2, 2.5, 3, 6, 6.5, 7] : [3, 3.5, 7, 7.5]) for (let i = 0; i < 90; i++) list.push([t * BEAT + Math.max(0, .02 + (Math.random() + Math.random() - 1) * .045), rnd(.2, .06)])
        const s = c.createBufferSource(); s.buffer = hands(c, BEAT * 8 + 1, list); s.connect(out); s.start()
        for (const t of [0, 1, 2, 2.5, 3, 4, 5, 6, 6.5, 7]) { const o = c.createOscillator(), g = c.createGain(), at = t * BEAT; o.frequency.setValueAtTime(105, at); o.frequency.exponentialRampToValueAtTime(48, at + .16); g.gain.setValueAtTime(.55, at); g.gain.exponentialRampToValueAtTime(.001, at + .32); o.connect(g).connect(out); o.start(at); o.stop(at + .34) }
      })),
    ])
    // join the murmur's end to its start
    for (let ch = 0; ch < 2; ch++) { const d = murmur.getChannelData(ch), n = RATE, e = 12 * RATE; for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i] * Math.sqrt(k) + d[e + i] * Math.sqrt(1 - k) } }
    this.baked = { murmur, roar, ooh, groan, chants: [chant, second] }
  }

  start(ctx) {
    if (!this.ctx) {
      const c = this.ctx = ctx ?? new AudioContext({ latencyHint: 'interactive', sampleRate: RATE })
      this.master = c.createGain(); this.master.gain.value = this.on ? .85 : 0
      const glue = c.createDynamicsCompressor(); glue.threshold.value = -16; glue.ratio.value = 4; glue.attack.value = .004; glue.release.value = .22
      const cap = c.createDynamicsCompressor(); cap.threshold.value = -5; cap.knee.value = 0; cap.ratio.value = 20; cap.attack.value = .001; cap.release.value = .08 // never clips
      const trim = c.createGain(); trim.gain.value = .72; this.master.connect(glue).connect(cap).connect(trim).connect(c.destination)
      // the bowl of the stadium
      const wet = c.createConvolver(), ir = c.createBuffer(2, RATE * 2.4, RATE)
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE; y += (Math.random() * 2 - 1 - y) * (.5 * Math.exp(-t * 1.6) + .06); d[i] = y * Math.exp(-t * 2.7) * Math.min(1, t * 40) } }
      wet.buffer = ir; this.room = c.createGain(); this.room.gain.value = .5; this.room.connect(wet).connect(this.master)
      this.stands = c.createGain(); this.stands.gain.value = 0; this.stands.connect(this.master); const send = c.createGain(); send.gain.value = .35; this.stands.connect(send).connect(this.room)
      this.field = c.createGain(); this.field.gain.value = 0; this.field.connect(this.master); this.echo = c.createGain(); this.echo.gain.value = .16; this.field.connect(this.echo).connect(this.room)
      this.hiss = noise(c, 1.5); this.bed = c.createGain(); this.bed.gain.value = .3; this.bright = c.createBiquadFilter(); this.bright.type = 'lowpass'; this.bright.frequency.value = 1500; const thin = c.createBiquadFilter(); thin.type = 'highpass'; thin.frequency.value = 210; this.bed.connect(this.bright).connect(thin).connect(this.stands)
      const s = c.createBufferSource(); s.buffer = noise(c, 3, true); s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 480; f.Q.value = .4; s.connect(f).connect(this.bed); s.start()
    }
    this.playing = true; this.ctx.resume?.()
    this.prepare().then(() => { if (this.crowd) return; const s = this.crowd = this.ctx.createBufferSource(); s.buffer = this.baked.murmur; s.loop = true; s.loopEnd = 12; s.connect(this.bed); s.start(0, rnd(10)) })
    this.fade(this.stands, 1, .5); this.fade(this.field, 1, .05); this.chantIn = 7
  }
  stop() { this.playing = false; if (this.ctx) { this.fade(this.stands, 0, .3); this.fade(this.field, 0, .1); this.stopChant() } }
  toggle() { this.on = !this.on; if (this.master) this.fade(this.master, this.on ? .85 : 0, .05); return this.on }
  fade(node, v, t = .3, after = 0) { node.gain.setTargetAtTime(v, this.now + after, t) }
  get now() { return this.ctx.currentTime + this.at }

  // every frame: heat 0..1 is how close somebody is to scoring; x is the ball, -1..1
  tick(dt, heat, x) {
    if (!this.playing) return
    this.heat += (heat - this.heat) * (1 - Math.exp(-dt * (heat > this.heat ? 2.4 : .9))); this.x = x
    this.surge = Math.max(0, (this.surge || 0) - dt * .3)
    const k = Math.min(1, this.heat + this.surge)
    this.bed.gain.setTargetAtTime(.34 + k * .75, this.now, .15); this.bright.frequency.setTargetAtTime(1300 + k * 3600, this.now, .2)
    if ((this.chantIn -= dt) < 0 && this.baked) { this.chantIn = rnd(27, 19); this.chant() }
  }
  stopChant() { this.song?.g.gain.setTargetAtTime(0, this.now, .5); this.song = null }
  chant() {
    const b = this.baked.chants[this.turn = this.turn ? 0 : 1], g = this.ctx.createGain(), t = this.now, loops = 3
    g.gain.setValueAtTime(.12, t); g.gain.linearRampToValueAtTime(.62, t + BEAT * 4); g.gain.setValueAtTime(.62, t + BEAT * 8 * (loops - 1)); g.gain.linearRampToValueAtTime(.05, t + BEAT * 8 * loops + .8); g.connect(this.stands)
    for (let i = 0; i < loops; i++) { const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(g); s.start(t + i * BEAT * 8) }
    this.song = { g }
  }

  play(name, gain, rate = 1, after = 0) { if (!this.playing || !this.baked) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.baked[name]; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g).connect(this.stands); s.start(this.now + after) }
  // where on the pitch a sound comes from
  spot(x = this.x || 0) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-.7, Math.min(.7, x * .7)); p.connect(this.field); return p }
  tone(out, type, from, to, dur, gain, after = 0, attack = .001) { const t = this.now + after, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + .01) }
  air(out, type, hz, q, dur, gain, after = 0, to = hz, attack = .001) { const t = this.now + after, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = this.hiss; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, rnd(1)); s.stop(t + dur + .01) }

  kick(k) { // boot on leather: a slap, the thump of the ball, and its hollow ring
    if (!this.playing) return
    const o = this.spot(), p = rnd(1.06, .94)
    this.tone(o, 'sine', (165 + k * 60) * p, 58, .11 + k * .06, .4 + k * .35); this.tone(o, 'triangle', 330 * p, 210, .05, .1 + k * .16)
    this.air(o, 'bandpass', (1500 + k * 1300) * p, .8, .028 + k * .02, .35 + k * .75); this.air(o, 'lowpass', 420, .7, .07, .5 * k + .1)
  }
  touch(k) { if (!this.playing) return; const o = this.spot(), p = rnd(1.12, .9); this.tone(o, 'sine', 150 * p, 78, .055, .1 + k * .06); this.air(o, 'bandpass', 1100 * p, .9, .018, .07) }
  slide() { if (!this.playing) return; this.air(this.spot(), 'bandpass', 2600, .6, .5, .3, 0, 700, .05) }
  net() { if (!this.playing) return; const o = this.spot(); this.air(o, 'highpass', 3000, .5, .34, .4, 0, 1700, .012); this.air(o, 'bandpass', 900, .8, .2, .3, .02) }
  post() { if (!this.playing) return; const o = this.spot(); [[523, .4, .9], [1187, .26, .7], [1986, .17, .5], [3110, .1, .3]].forEach(([f, g, d]) => this.tone(o, 'sine', f, f * .998, d, g)); this.air(o, 'bandpass', 2400, .7, .03, .6); this.play('ooh', .75, 1.04, .08); this.surge = .7 }
  save() { if (!this.playing) return; const o = this.spot(); this.tone(o, 'sine', 120, 62, .12, .75); this.air(o, 'bandpass', 850, .6, .06, .6); this.play('ooh', .65, 1, .06); this.applause(.4, .9); this.surge = .5 }
  miss(team) { if (!this.playing) return; this.play(team ? 'ooh' : 'groan', team ? .35 : .8, team ? .94 : 1.05, .05); this.surge = .4 }
  applause(gain, after = 0) { if (!this.playing) return; this.claps ??= hands(this.ctx, 3.4, Array.from({ length: 620 }, () => { const t = rnd(3.2) * Math.random() ** .3; return [t, rnd(.22, .05) * (1 - t / 3.4)] })); const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.claps; g.gain.value = gain; s.connect(g).connect(this.stands); s.start(this.now + after) }
  goal(team) {
    if (!this.playing) return
    this.stopChant()
    if (team) { this.play('groan', .95, .92); this.surge = 0; this.chantIn = 14; return }
    this.play('roar', .95); this.play('roar', .65, .87, .5); this.play('roar', .5, 1.1, 1.3); this.applause(.7, 1.6); this.surge = 1.4; this.chantIn = 4.6
  }
  whistle(long) { // a pea rattling in a small tin
    if (!this.playing) return
    const blow = (after, dur) => {
      const c = this.ctx, t = this.now + after, g = c.createGain(), am = c.createGain(), pea = c.createOscillator(), depth = c.createGain(), o = this.spot(0)
      am.gain.value = .62; pea.frequency.setValueAtTime(30, t); pea.frequency.linearRampToValueAtTime(42, t + dur * .4); depth.gain.value = .38; pea.connect(depth).connect(am.gain)
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.17, t + .018); g.gain.setValueAtTime(.17, t + dur - .05); g.gain.linearRampToValueAtTime(0, t + dur)
      for (const [f, k] of [[2730, 1], [2925, .65], [5460, .12]]) { const w = c.createOscillator(), v = c.createGain(), bend = c.createGain(); v.gain.value = k; w.frequency.setValueAtTime(f * .94, t); w.frequency.linearRampToValueAtTime(f, t + .03); bend.gain.value = 34; pea.connect(bend).connect(w.frequency); w.connect(v).connect(am); w.start(t); w.stop(t + dur + .02) }
      const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain(); n.buffer = this.hiss; nf.type = 'bandpass'; nf.frequency.value = 2900; nf.Q.value = 5; ng.gain.value = .35; n.connect(nf).connect(ng).connect(am); n.start(t); n.stop(t + dur + .02)
      am.connect(g).connect(o); pea.start(t); pea.stop(t + dur + .02)
    }
    long ? (blow(0, .28), blow(.42, .28), blow(.84, 1.1)) : blow(0, .55)
    if (!long) this.surge = .4; else this.applause(.6, .8)
  }
  // menu blips
  ui(up = true) { if (!this.ctx) return; const o = this.master; (up ? [523, 784, 1047] : [660, 440]).forEach((f, i) => this.tone(o, 'sine', f, f, .16, .13, i * .055, .006)) }
}
