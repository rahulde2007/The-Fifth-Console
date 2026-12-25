// Stadium sound made from noise and tones; nothing to download.
export class Sound {
  constructor() { this.on = true }
  start() {
    if (!this.ctx) {
      const c = this.ctx = new AudioContext(), n = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = n.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      this.noise = n; this.out = c.createGain(); this.out.gain.value = .5; this.out.connect(c.destination)
      this.crowd = c.createGain(); this.crowd.gain.value = 0; this.crowd.connect(this.out)
      for (const [f, q, g] of [[420, .7, .5], [900, .9, .3], [180, .6, .4]]) { const s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); s.buffer = n; s.loop = true; s.playbackRate.value = .8 + f / 3000; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; v.gain.value = g; s.connect(b).connect(v).connect(this.crowd); s.start(0, Math.random() * 3) }
    }
    this.ctx.resume(); this.level(.16)
  }
  stop() { this.level(0) }
  level(v, t = .5) { if (this.ctx) this.crowd.gain.setTargetAtTime(this.on ? v : 0, this.ctx.currentTime, t) }
  toggle() { this.on = !this.on; if (this.out) this.out.gain.value = this.on ? .5 : 0; return this.on }
  hit(freq, dur, gain, type = 'sine', drop = .4) {
    if (!this.ctx || this.crowd.gain.value < .001) return
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * drop, t + dur); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur)
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur)
  }
  kick(k) { this.hit(150, .12, .35 + k * .5) }
  post() { this.hit(980, .5, .3, 'triangle', .97); this.level(.4, .1); setTimeout(() => this.level(.16, 1), 900) }
  save() { this.hit(110, .15, .7); this.level(.4, .1); setTimeout(() => this.level(.16, 1), 1200) }
  goal(us) { this.level(us ? .95 : .4, .08); setTimeout(() => this.level(.16, 1.5), us ? 4200 : 1800) }
  whistle(long) { for (let i = 0; i < (long ? 3 : 1); i++) setTimeout(() => { this.hit(2350, .32, .12, 'square', 1.01); this.hit(2480, .32, .1, 'square', 1) }, i * 420) }
}
