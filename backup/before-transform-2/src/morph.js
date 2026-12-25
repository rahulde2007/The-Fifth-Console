// The controller turning into the PS5, piece by piece. Every piece flies the same
// path at the same speed, one after another, while its box stretches into the box
// of the part it becomes. Halfway it breaks into glitching blocks and swaps.
import * as THREE from 'three'

// [controller pieces, console part], in the order they leave
const PAIRS = [
  [['cross', 'options'], 'usbA'], [['circle', 'create'], 'usbC'], [['square', 'mute'], 'power'], [['triangle'], 'eject'],
  [['home'], 'logo'], [['light'], 'light-1'], [['light'], 'light1'],
  [['stick0', 'up', 'left', 'down', 'right'], 'fins-1'], [['stick1'], 'fins1'],
  [['touchpad'], 'slot'], [['core', 'lining'], 'core'], [['back', 'triggers'], 'stand'],
  [['panelL'], 'plate-1'], [['panelR'], 'plate1'],
]
const SPAN = .46 // share of the whole scroll that one piece takes
const APART = 2.6 // how far pieces swing out on the way

const HASH = 'float mh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }'
const smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp

export function buildMorph(controller, consoleGroup) {
  const root = new THREE.Group(), shared = { uTick: { value: 0 }, uCell: { value: new THREE.Vector2(24, 10) } }
  root.visible = false

  const glitchy = (src, u, arrives) => {
    const m = src.clone(), base = src.onBeforeCompile
    m.onBeforeCompile = (s, r) => {
      base.call(m, s, r)
      Object.assign(s.uniforms, shared, u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTick, uSwap, uSeed; ${HASH}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          float shake = 4. * uSwap * (1. - uSwap);
          if (shake > 0.) {
            vec2 band = vec2(floor(mvPosition.y * 4.), uTick + uSeed);
            mvPosition.x += (mh(band) - .5) * step(.5, mh(band + 7.)) * shake * 1.3;
            gl_Position = projectionMatrix * mvPosition;
          }`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uTick, uSwap, uSeed; uniform vec2 uCell; ${HASH}`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          vec2 cell = floor(gl_FragCoord.xy / uCell);
          float h = mh(cell + uSeed * 17.);
          if (${arrives ? 'h >= uSwap' : 'h < uSwap'}) discard;
          if (uSwap > 0. && uSwap < 1.) {
            float hot = smoothstep(.16, .02, abs(h - uSwap)), pick = mh(cell + uTick);
            vec3 tint = pick < .55 ? vec3(0., .75, 1.4) : pick < .8 ? vec3(1.5) : vec3(1.3, .08, .6);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, tint * gl_FragColor.a, hot);
          }`)
    }
    m.customProgramCacheKey = () => `morph${+arrives}${base}`
    return m
  }

  // everything under the top-level children with this name, placed relative to the model
  const inverse = new THREE.Matrix4(), part = new THREE.Box3()
  const collect = (model, names) => {
    const list = [], box = new THREE.Box3()
    model.updateWorldMatrix(true, true); inverse.copy(model.matrixWorld).invert()
    for (const top of model.children) if (names.includes(top.name)) top.traverse((o) => {
      if (!o.isMesh) return
      const rel = inverse.clone().multiply(o.matrixWorld), holder = o.isInstancedMesh ? o : o.geometry
      holder.computeBoundingBox(); box.union(part.copy(holder.boundingBox).applyMatrix4(rel))
      list.push({ src: o, rel })
    })
    if (!list.length) throw new Error(`No parts called ${names}`)
    return { list, mid: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()).max(new THREE.Vector3(.06, .06, .06)) }
  }
  const copy = ({ src, rel }, u, arrives) => {
    const m = src.isInstancedMesh ? new THREE.InstancedMesh(src.geometry, glitchy(src.material, u, arrives), src.count) : new THREE.Mesh(src.geometry, glitchy(src.material, u, arrives))
    if (src.isInstancedMesh) m.instanceMatrix = src.instanceMatrix
    m.matrixAutoUpdate = false; m.frustumCulled = false
    m.userData = { rel, live: arrives ? null : src.material }
    root.add(m)
    return m
  }

  const rows = PAIRS.map(([from, to], i) => {
    const uniforms = { uSwap: { value: 0 }, uSeed: { value: i + 1 } }, a = collect(controller.root, from), b = collect(consoleGroup, [to])
    const out = a.mid.clone().add(b.mid).multiplyScalar(.5); out.z += .4; if (out.length() > 1) out.normalize()
    return { a, b, out, uniforms, start: i / (PAIRS.length - 1) * (1 - SPAN), before: a.list.map((p) => copy(p, uniforms, false)), after: b.list.map((p) => copy(p, uniforms, true)) }
  })

  const at = new THREE.Vector3(), size = new THREE.Vector3(), scale = new THREE.Vector3(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
  const move = new THREE.Matrix4(), back = new THREE.Matrix4()
  const put = (meshes, from) => {
    scale.copy(size).divide(from.size); move.compose(at, turn, scale).multiply(back.makeTranslation(-from.mid.x, -from.mid.y, -from.mid.z))
    for (const m of meshes) { m.matrix.multiplyMatrices(move, m.userData.rel); m.matrixWorldNeedsUpdate = true }
  }
  return {
    root,
    // p: 0 is the controller, 1 is the console
    update(p, time, height, calm) {
      shared.uTick.value = calm ? 0 : Math.floor(time * 14) % 97
      shared.uCell.value.set(height / 42, height / 95)
      for (const r of rows) {
        const t = Math.min(1, Math.max(0, (p - r.start) / SPAN)), e = smooth(t, 0, 1), swap = smooth(t, .36, .64), arc = Math.sin(e * Math.PI)
        r.uniforms.uSwap.value = swap
        at.lerpVectors(r.a.mid, r.b.mid, e).addScaledVector(r.out, arc * APART)
        size.lerpVectors(r.a.size, r.b.size, e)
        turn.setFromAxisAngle(UP, calm ? 0 : e * Math.PI * 2)
        put(r.before, r.a); put(r.after, r.b)
        for (const m of r.before) { m.visible = swap < 1; if (m.userData.live.emissive) m.material.emissive.copy(m.userData.live.emissive) }
        for (const m of r.after) m.visible = swap > 0
      }
    },
  }
}
