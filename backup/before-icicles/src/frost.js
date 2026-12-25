// Ice that creeps over the controller from the two grips, where the blue thrust comes
// out: a frosted skin inside the controller's own materials, and shards that grow on it.
import * as THREE from 'three'

export const SOURCE = new THREE.Vector3(4.3, -3.3, 0) // the right grip; the left one mirrors it
const REACH = 6 // how far a full frost gets

export const frostUniforms = () => ({ uIce: { value: new THREE.Vector2() }, uIceInv: { value: new THREE.Matrix4() } })

const NOISE = `
  float ih(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float in3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(ih(i), ih(i + vec3(1, 0, 0)), f.x), mix(ih(i + vec3(0, 1, 0)), ih(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ih(i + vec3(0, 0, 1)), ih(i + vec3(1, 0, 1)), f.x), mix(ih(i + vec3(0, 1, 1)), ih(i + 1.), f.x), f.y), f.z); }
  float needle(vec3 p){ return 1. - abs(in3(p) * 2. - 1.); }`

export function frosted(m, u) {
  if (m.userData.frosted || !m.isMeshStandardMaterial) return m
  const base = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.userData.frosted = true
  m.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uIceInv; varying vec3 vIce;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvIce = (uIceInv * modelMatrix * vec4(transformed, 1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec2 uIce; varying vec3 vIce; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ice = 0., iceEdge = 0., iceTop = 0.;
        { float grown = max(uIce.x, uIce.y);
          if (grown > .002) {
            vec3 src = vec3(${SOURCE.x}, ${SOURCE.y}, ${SOURCE.z.toFixed(1)}); // each grip freezes on its own; they meet in the middle
            float far = max((uIce.x > .002 ? uIce.x * ${REACH.toFixed(1)} : -9.) - distance(vIce, src * vec3(-1., 1., 1.)), (uIce.y > .002 ? uIce.y * ${REACH.toFixed(1)} : -9.) - distance(vIce, src));
            if (far > -1.) { // the frost can reach this far at most
            float feather = needle(vIce * 2.3) * .6 + needle(vIce * 5.7 + 4.) * .4, front = far + (feather - .55) * 2.2;
            ice = smoothstep(0., .8, front) * smoothstep(0., .06, grown); iceEdge = smoothstep(-.1, .18, front) * smoothstep(.75, .2, front) * smoothstep(0., .1, grown);
            float veins = pow(needle(vIce * 7.), 5.), grain = in3(vIce * 34.);
            iceTop = (feather * .5 + veins * .35 + grain * .15) * ice;
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.30, .60, .88), vec3(.90, .97, 1.), clamp(feather * .55 + veins * .6 + grain * .25, 0., 1.)), ice * (.42 + .5 * feather));
          } } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(.55, .16, iceTop), ice);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (ice > .01) { // the crust is not smooth
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), rx = cross(sy, normal), ry = cross(normal, sx); float det = dot(sx, rx);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(iceTop) * rx + dFdy(iceTop) * ry) * .085);
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.05, .42, 1.1) * iceEdge * .55 + vec3(.02, .10, .22) * ice;')
  }
  m.customProgramCacheKey = () => `frost${key}`
  return m
}

// shards standing on the shell, each one breaking through once the frost reaches it
export function shards(root, perSide = 150) {
  const tip = new THREE.ConeGeometry(.5, .42, 6, 1, true).translate(0, .79, 0), body = new THREE.CylinderGeometry(.5, .36, .58, 6, 1, true).translate(0, .29, 0)
  const pos = [tip, body].flatMap((g) => [...g.toNonIndexed().attributes.position.array]), g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals()
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshPhysicalMaterial({ color: '#c4e8ff', roughness: .1, clearcoat: 1, clearcoatRoughness: .05, flatShading: true, emissive: '#1c78e0', emissiveIntensity: .3, transparent: true, opacity: .88 }), perSide * 2)
  let seed = 7; const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647)
  // spots on the shell, picked more often close to the source
  const spots = [[], []], Y = new THREE.Vector3(0, 1, 0)
  for (const name of ['panelL', 'panelR', 'back', 'core']) {
    const a = root.getObjectByName(name)?.geometry.attributes; if (!a) continue
    for (let i = 0; i < a.position.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(a.position, i), n = new THREE.Vector3().fromBufferAttribute(a.normal, i).normalize()
      if (n.z < -.35 || a.ao && a.ao.getX(i) < .55) continue
      const d = Math.hypot(Math.abs(p.x) - SOURCE.x, p.y - SOURCE.y, p.z - SOURCE.z); if (d < 4.2) spots[p.x < 0 ? 0 : 1].push({ p, n, d })
    }
  }
  const list = []
  spots.forEach((s, side) => {
    for (let k = 0, tries = 0; s.length && k < perSide && tries < 9000; tries++) {
      const o = s[Math.floor(rnd() * s.length)]; if (rnd() > Math.exp(-o.d * .75)) continue
      const down = Math.max(0, -o.n.y), dir = o.n.clone().add(new THREE.Vector3((rnd() - .5) * .9, (rnd() - .5) * .9 - down * .8, (rnd() - .5) * .9)).normalize()
      const near = 1 - o.d / 4.4, long = (.1 + rnd() ** 2.2 * .5) * (.45 + near) * (1 + down * .7), wide = long * (.2 + rnd() * .16)
      list.push({ side, at: o.d / REACH, q: new THREE.Quaternion().setFromUnitVectors(Y, dir), p: o.p.clone().addScaledVector(o.n, -.02), long, wide }); k++
    }
  })
  mesh.count = list.length; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false
  const m = new THREE.Matrix4(), v = new THREE.Vector3(); let was = ''
  mesh.grow = (ice) => {
    mesh.visible = ice[0] > .01 || ice[1] > .01
    const now = ice.map((x) => Math.round(x * 400)).join(); if (now === was) return; was = now
    list.forEach((o, i) => { const k = Math.min(1, Math.max(0, (ice[o.side] - o.at - .03) / .22)), e = k * k * (3 - 2 * k); mesh.setMatrixAt(i, m.compose(o.p, o.q, v.set(o.wide * Math.sqrt(e), o.long * e, o.wide * Math.sqrt(e)))) })
    mesh.instanceMatrix.needsUpdate = true
  }
  mesh.grow([0, 0]); return mesh
}
