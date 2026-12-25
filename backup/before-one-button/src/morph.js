// The controller becomes the PS5 in three steps: it comes apart into floating
// pieces, a scan line rewrites each piece into a console part while six new parts
// are printed in, and then everything closes up from the inside out.
import * as THREE from 'three'
import { buildInternals } from './internals.js'

// from: controller pieces, to: console part, lift: where the piece floats once it is
// off the controller, spread: where the part waits before the console closes.
const ROWS = [
  { from: ['cross', 'options'], to: 'usbA', lift: [.5, -.5, 3], spread: [4.6, 0, 2.4] },
  { from: ['circle', 'create'], to: 'usbC', lift: [.9, 0, 3], spread: [4.6, -.2, 2.4] },
  { from: ['square'], to: 'power', lift: [-.1, 0, 3], spread: [4.6, 0, 2.4] },
  { from: ['triangle'], to: 'eject', lift: [.5, .5, 3], spread: [4.6, .1, 2.4] },
  { from: ['up', 'down', 'left', 'right'], to: 'slot', lift: [-.6, .2, 3], spread: [7.4, 0, .6] },
  { from: ['home', 'mute'], to: 'logo', lift: [0, 0, 2.2], spread: [-7.1, 0, 0] },
  { from: ['stick0'], to: 'fins-1', lift: [-.2, -.3, 2.2], spread: [-5, 0, 0] },
  { from: ['stick1'], to: 'fins1', lift: [.2, -.3, 2.2], spread: [5.2, 0, 0] },
  { from: ['light'], to: 'light-1', lift: [0, .5, 1.5], spread: [-5.5, 0, 0] },
  { from: ['light'], to: 'light1', lift: [0, .5, 1.5], spread: [5.8, 0, 0] },
  { from: ['touchpad'], to: 'board', lift: [0, 1.5, 1.1], spread: [1.6, 0, .4] },
  { from: ['panelL'], to: 'plate-1', lift: [-1.9, 0, .5], spread: [-6.2, 0, 0] },
  { from: ['panelR'], to: 'plate1', lift: [1.9, 0, .5], spread: [6.5, 0, 0] },
  { from: ['triggers'], to: 'stand', lift: [0, 1.4, -1.2], spread: [0, -1.5, 0] },
  { from: ['core', 'lining'], to: 'half-1', lift: [0, 0, -.2], spread: [-4.1, 0, 0] },
  { from: ['back'], to: 'half1', lift: [0, 0, -2.6], spread: [4.4, 0, 0] },
  // new parts, printed out of nothing
  { to: 'heatsink', spread: [-1.5, 0, 2.7] }, { to: 'fan', spread: [-1.5, .9, 2.7] }, { to: 'psu', spread: [-1.5, -.7, 2.7] },
  { to: 'apu', spread: [.5, .1, 1.5] }, { to: 'ssd', spread: [1.0, -.4, 2.6] }, { to: 'drive', spread: [3.2, -.3, 1.4] },
]
// the order in which the console closes
const CLOSE = ['drive', 'board', 'apu', 'ssd', 'psu', 'heatsink', 'fan', 'half-1', 'half1', 'fins-1', 'fins1', 'light-1', 'light1', 'stand', 'usbA', 'usbC', 'power', 'eject', 'plate-1', 'plate1', 'slot', 'logo']
// when each step starts, how far apart the first and last piece are, how long one takes
const APART = [0, .15, .13], CHANGE = [.2, .24, .16], PRINT = [.45, .1, .14], BUILD = [.69, .19, .12], FUSE = [.885, 0, .03]

const smooth = THREE.MathUtils.smoothstep
const at01 = ([start, gap, long], u, p) => smooth(p, start + gap * u, start + gap * u + long)

const COMMON = /* glsl */ `
  uniform float uTick, uShow, uHide, uHalf, uSeed; uniform vec3 uAt; varying vec3 vP;
  float mh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  // the two fronts climb from the bottom of the piece (0) to its top (1)
  float showAt(){ return mix(-.12, 1.5, uShow); }
  float hideAt(){ return mix(-.3, 1.12, uHide); }`

export function buildMorph(controller, consoleGroup, camera) {
  const root = new THREE.Group(), shared = { uTick: { value: 0 }, uToRoot: { value: new THREE.Matrix4() } }
  root.visible = false
  const inner = buildInternals(consoleGroup.children.find((m) => m.name === 'core'))

  const scanned = (src, u) => {
    const m = src.clone(), base = src.onBeforeCompile, key = src.customProgramCacheKey()
    m.onBeforeCompile = (s, r) => {
      base.call(m, s, r)
      Object.assign(s.uniforms, shared, u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform mat4 uToRoot; ${COMMON}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vP = (uToRoot * mvPosition).xyz;
          float y = (vP.y - uAt.y) / uHalf * .5 + .5, near = 0.;
          if (uShow > 0. && uShow < 1.) near = smoothstep(.22, 0., abs(y - showAt() + .15));
          if (uHide > 0. && uHide < 1.) near = max(near, smoothstep(.22, 0., abs(y - hideAt() - .1)));
          // rows close to the scan line slip sideways
          vec2 row = vec2(floor(vP.y * 5.), uTick + uSeed);
          mvPosition.x += (mh(row) - .5) * step(.45, mh(row + 9.)) * near * .55;
          gl_Position = projectionMatrix * mvPosition;`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}
          float wire(vec3 p){ vec3 w = max(fwidth(p), 1e-4), g = abs(fract(p - .5) - .5) / w + step(w, vec3(2e-3)) * 9.; return 1. - smoothstep(.6, 1.5, min(g.x, min(g.y, g.z))); }`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          float y = (vP.y - uAt.y) / uHalf * .5 + .5, jag = (mh(vec2(floor((vP.x + vP.z * 1.7) * 3.5), uTick + uSeed)) - .5) * .09;
          vec3 beam = vec3(.25, .85, 1.6);
          if (uShow < 1.) { // first a drawing of the part, then the part
            float d = showAt() - y + jag, line = wire(vP * 3.2);
            if (d < 0. || d < .26 && line < .35 && d > .02) discard;
            float ink = d < .26 ? 1. : exp(-(d - .26) * 16.);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(beam, vec3(1.7), step(d, .02)), max(ink, line * smoothstep(.62, .26, d)));
          }
          if (uHide > 0.) { // the old piece breaks into scan lines and is gone
            float e = y + jag - hideAt();
            if (e < 0. || e < .2 && fract(vP.y * 7. + uTick * .37) < .55) discard;
            gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(beam, vec3(1.5, .1, .7), step(.8, mh(vec2(floor(vP.y * 7.), uTick)))), smoothstep(.24, .02, e));
          }`)
    }
    m.customProgramCacheKey = () => `scan${key}`
    return m
  }

  // everything under the top-level children with this name, placed relative to the model
  const inverse = new THREE.Matrix4(), piece = new THREE.Box3()
  const collect = (model, names) => {
    const list = [], box = new THREE.Box3()
    model.updateWorldMatrix(true, true); inverse.copy(model.matrixWorld).invert()
    for (const top of model.children) if (names.includes(top.name)) top.traverse((o) => {
      if (!o.isMesh) return
      const rel = inverse.clone().multiply(o.matrixWorld), holder = o.isInstancedMesh ? o : o.geometry
      holder.computeBoundingBox(); box.union(piece.copy(holder.boundingBox).applyMatrix4(rel))
      list.push({ src: o, rel })
    })
    return list.length && { list, mid: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()) }
  }
  const side = (set, place) => {
    if (!set) return null
    const u = { ...place, uShow: { value: 1 }, uHide: { value: 0 } }, skins = new Map()
    const meshes = set.list.map(({ src, rel }) => {
      if (!skins.has(src.material)) skins.set(src.material, scanned(src.material, u))
      const m = src.isInstancedMesh ? new THREE.InstancedMesh(src.geometry, skins.get(src.material), src.count) : new THREE.Mesh(src.geometry, skins.get(src.material))
      if (src.isInstancedMesh) m.instanceMatrix = src.instanceMatrix
      m.matrixAutoUpdate = false; m.frustumCulled = false; m.userData.rel = rel
      root.add(m)
      return m
    })
    return { ...set, u, meshes, skins }
  }
  const newPlace = (i) => ({ uAt: { value: new THREE.Vector3() }, uHalf: { value: 1 }, uSeed: { value: i * 3 } })

  const olds = ROWS.filter((r) => r.from).length
  const rows = ROWS.map((r, i) => {
    const place = newPlace(i), a = side(r.from && collect(controller.root, r.from), place), b = side(collect(consoleGroup, [r.to]) || collect(inner, [r.to]), place)
    if (!b || r.from && !a) throw new Error(`No parts for ${r.to}`)
    return {
      a, b, place, u: a ? i / (olds - 1) : (i - olds) / (ROWS.length - olds - 1), close: CLOSE.indexOf(r.to) / (CLOSE.length - 1),
      grow: a ? THREE.MathUtils.clamp(b.size.length() / a.size.length(), .35, 2.6) : 1,
      lift: a && new THREE.Vector3(...r.lift).add(a.mid), spread: new THREE.Vector3(...r.spread), inside: !!collect(inner, [r.to]), half: r.to.startsWith('half'),
    }
  })
  const body = side(collect(consoleGroup, ['core']), newPlace(40))
  body.u.uAt.value.copy(body.mid); body.u.uHalf.value = body.size.y / 2

  const pos = new THREE.Vector3(), away = new THREE.Vector3(), move = new THREE.Matrix4(), back = new THREE.Matrix4()
  const put = (s, k) => {
    move.makeScale(k, k, k).setPosition(pos).multiply(back.makeTranslation(-s.mid.x, -s.mid.y, -s.mid.z))
    for (const m of s.meshes) { m.matrix.multiplyMatrices(move, m.userData.rel); m.matrixWorldNeedsUpdate = true }
  }
  const show = (s, on) => { for (const m of s.meshes) m.visible = on }
  pos.copy(body.mid); put(body, 1)

  return {
    root,
    // p: 0 is the controller, 1 is the console
    update(p, time, calm) {
      root.updateMatrixWorld()
      shared.uToRoot.value.multiplyMatrices(camera.matrixWorldInverse, root.matrixWorld).invert()
      shared.uTick.value = calm ? 0 : Math.floor(time * 12) % 97
      const fuse = at01(FUSE, 0, p)
      body.u.uShow.value = fuse; show(body, fuse > 0)
      rows.forEach((r, i) => {
        const { a, b } = r, swap = a ? at01(CHANGE, r.u, p) : 1, made = a ? smooth(swap, .2, .85) : at01(PRINT, r.u, p), shut = at01(BUILD, r.close, p)
        away.copy(b.mid).addScaledVector(r.spread, 1 - shut)
        if (a) {
          const off = at01(APART, r.u, p)
          pos.lerpVectors(a.mid, r.lift, off).lerp(away, swap)
          pos.z += Math.sin(swap * Math.PI) * 1.6 // round the front, not through the others
          pos.y += calm ? 0 : Math.sin(time * 1.3 + i * 1.9) * .07 * off * (1 - shut)
          put(a, r.grow ** swap); a.u.uHide.value = made; show(a, made < 1)
          for (const [live, copy] of a.skins) if (live.emissive) copy.emissive.copy(live.emissive)
        } else { pos.copy(away); pos.y += calm ? 0 : Math.sin(time * 1.3 + i * 1.9) * .07 * (1 - shut) }
        const kb = r.grow ** (swap - 1)
        put(b, kb); b.u.uShow.value = made; show(b, made > 0 && !(r.inside && fuse >= 1))
        if (r.half) b.u.uHide.value = fuse
        r.place.uAt.value.copy(pos); r.place.uHalf.value = Math.max(b.size.y * kb, a && made < 1 ? a.size.y * r.grow ** swap : 0, .1) / 2
      })
    },
  }
}
