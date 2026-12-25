// Stable-fluids solver: velocity carries an ink field that the page thresholds
// into hard-edged liquid.
import * as THREE from 'three'

const vert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`
const head = /* glsl */ `precision highp float; varying vec2 vUv; uniform vec2 texel;`

const frag = {
  // Capsule-shaped splat between the previous and current pointer positions.
  splat: `uniform sampler2D tTarget; uniform vec2 a, b; uniform float aspect, radius, cap; uniform vec3 value;
    void main(){
      vec2 p = vUv - a, d = b - a; p.x *= aspect; d.x *= aspect;
      float h = clamp(dot(p, d) / max(dot(d, d), 1e-8), 0., 1.);
      float r = length(p - d * h) / radius;
      vec3 c = texture2D(tTarget, vUv).xyz + value * exp(-r * r);
      gl_FragColor = vec4(min(c, vec3(cap)), 1.);
    }`,
  advect: `uniform sampler2D tVel, tSrc; uniform float dt, decay;
    void main(){
      vec2 p = vUv - dt * texture2D(tVel, vUv).xy;
      gl_FragColor = texture2D(tSrc, p) / (1. + decay * dt);
    }`,
  // velocity is stored in screen-heights per second on both axes, x divided by aspect
  curl: `uniform sampler2D tVel; uniform float aspect;
    void main(){
      float l = texture2D(tVel, vUv - vec2(texel.x, 0.)).y, r = texture2D(tVel, vUv + vec2(texel.x, 0.)).y;
      float b = texture2D(tVel, vUv - vec2(0., texel.y)).x, t = texture2D(tVel, vUv + vec2(0., texel.y)).x;
      gl_FragColor = vec4((r - l) - (t - b) * aspect, 0., 0., 1.);
    }`,
  vorticity: `uniform sampler2D tVel, tCurl; uniform float dt, strength, aspect;
    void main(){
      float l = texture2D(tCurl, vUv - vec2(texel.x, 0.)).x, r = texture2D(tCurl, vUv + vec2(texel.x, 0.)).x;
      float b = texture2D(tCurl, vUv - vec2(0., texel.y)).x, t = texture2D(tCurl, vUv + vec2(0., texel.y)).x;
      float c = texture2D(tCurl, vUv).x;
      vec2 f = vec2(abs(t) - abs(b), abs(l) - abs(r));
      f = f / (length(f) + 1e-4) * c * strength;
      vec2 v = texture2D(tVel, vUv).xy + vec2(f.x / aspect, f.y) * dt;
      gl_FragColor = vec4(clamp(v, -6., 6.), 0., 1.);
    }`,
  divergence: `uniform sampler2D tVel; uniform float aspect;
    void main(){
      vec2 c = texture2D(tVel, vUv).xy;
      float l = texture2D(tVel, vUv - vec2(texel.x, 0.)).x, r = texture2D(tVel, vUv + vec2(texel.x, 0.)).x;
      float b = texture2D(tVel, vUv - vec2(0., texel.y)).y, t = texture2D(tVel, vUv + vec2(0., texel.y)).y;
      if (vUv.x < texel.x) l = -c.x; if (vUv.x > 1. - texel.x) r = -c.x;
      if (vUv.y < texel.y) b = -c.y; if (vUv.y > 1. - texel.y) t = -c.y;
      gl_FragColor = vec4(.5 * ((r - l) * aspect + t - b), 0., 0., 1.);
    }`,
  pressure: `uniform sampler2D tP, tDiv;
    void main(){
      float l = texture2D(tP, vUv - vec2(texel.x, 0.)).x, r = texture2D(tP, vUv + vec2(texel.x, 0.)).x;
      float b = texture2D(tP, vUv - vec2(0., texel.y)).x, t = texture2D(tP, vUv + vec2(0., texel.y)).x;
      gl_FragColor = vec4((l + r + b + t - texture2D(tDiv, vUv).x) * .25, 0., 0., 1.);
    }`,
  project: `uniform sampler2D tP, tVel; uniform float aspect;
    void main(){
      float l = texture2D(tP, vUv - vec2(texel.x, 0.)).x, r = texture2D(tP, vUv + vec2(texel.x, 0.)).x;
      float b = texture2D(tP, vUv - vec2(0., texel.y)).x, t = texture2D(tP, vUv + vec2(0., texel.y)).x;
      gl_FragColor = vec4(texture2D(tVel, vUv).xy - .5 * vec2((r - l) / aspect, t - b), 0., 1.);
    }`,
}

export class Fluid {
  constructor(renderer) {
    this.r = renderer
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
    this.quad.frustumCulled = false
    this.scene = new THREE.Scene().add(this.quad)
    this.cam = new THREE.Camera()
    this.m = Object.fromEntries(Object.entries(frag).map(([k, f]) => {
      const uniforms = { texel: { value: new THREE.Vector2() } }
      for (const [, type, names] of f.matchAll(/uniform (\w+) ([^;]+);/g))
        for (const n of names.split(',')) uniforms[n.trim()] = { value: type === 'vec2' ? new THREE.Vector2() : type === 'vec3' ? new THREE.Vector3() : type === 'float' ? 0 : null }
      return [k, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: head + f, uniforms, depthTest: false, depthWrite: false })]
    }))
    this.resize(1, 1)
  }

  target(w, h) {
    return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  }

  resize(w, h) {
    this.aspect = w / h
    this.dispose()
    const size = (n) => (w > h ? [Math.round(n * this.aspect), n] : [n, Math.round(n / this.aspect)])
    const v = size(144), i = size(480)
    this.vel = [this.target(...v), this.target(...v)]
    this.p = [this.target(...v), this.target(...v)]
    this.ink = [this.target(...i), this.target(...i)]
    this.curl = this.target(...v)
    this.div = this.target(...v)
    this.all = [...this.vel, ...this.p, ...this.ink, this.curl, this.div]
    for (const t of this.all) { this.r.setRenderTarget(t); this.r.clear() }
    this.r.setRenderTarget(null)
  }
  dispose() { this.all?.forEach((t) => t.dispose()) }

  run(name, out, values) {
    const u = this.m[name].uniforms
    for (const k in values) u[k].value?.set && values[k].isVector2 ? u[k].value.copy(values[k]) : (u[k].value = values[k])
    u.texel.value.set(1 / out.width, 1 / out.height)
    if (u.aspect) u.aspect.value = this.aspect
    this.quad.material = this.m[name]
    this.r.setRenderTarget(out)
    this.r.render(this.scene, this.cam)
  }

  // a, b: uv positions. force: screen-heights per second. ink: how much liquid to add.
  splat(a, b, force, ink, radius) {
    if (force) {
      this.run('splat', this.vel[1], { tTarget: this.vel[0].texture, a, b, radius: radius * 1.3, cap: 6, value: new THREE.Vector3(force.x / this.aspect, force.y, 0) })
      this.vel.reverse()
    }
    if (ink) {
      this.run('splat', this.ink[1], { tTarget: this.ink[0].texture, a, b, radius, cap: 1.25, value: new THREE.Vector3(ink, 0, 0) })
      this.ink.reverse()
    }
  }

  step(dt) {
    const vel = () => this.vel[0].texture
    this.run('curl', this.curl, { tVel: vel() })
    this.run('vorticity', this.vel[1], { tVel: vel(), tCurl: this.curl.texture, dt, strength: 4 }); this.vel.reverse()
    this.run('divergence', this.div, { tVel: vel() })
    for (let i = 0; i < 14; i++) { this.run('pressure', this.p[1], { tP: this.p[0].texture, tDiv: this.div.texture }); this.p.reverse() }
    this.run('project', this.vel[1], { tP: this.p[0].texture, tVel: vel() }); this.vel.reverse()
    this.run('advect', this.vel[1], { tVel: vel(), tSrc: vel(), dt, decay: 2.1 }); this.vel.reverse()
    this.run('advect', this.ink[1], { tVel: vel(), tSrc: this.ink[0].texture, dt, decay: 0.85 }); this.ink.reverse()
    this.r.setRenderTarget(null)
  }
}
