// Ice that creeps over the controller from the two grips, where the blue thrust comes
// out: a skin of ice inside the controller's own materials, and icicles hanging from it.
import * as THREE from 'three'

export const SOURCE = new THREE.Vector3(4.3, -3.3, 0) // the right grip; the left one mirrors it
const REACH = 6 // how far a full frost gets

export const frostUniforms = () => ({ uIce: { value: new THREE.Vector2() }, uIceInv: { value: new THREE.Matrix4() } })

const NOISE = `
  float ih(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float in3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(ih(i), ih(i + vec3(1, 0, 0)), f.x), mix(ih(i + vec3(0, 1, 0)), ih(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ih(i + vec3(0, 0, 1)), ih(i + vec3(1, 0, 1)), f.x), mix(ih(i + vec3(0, 1, 1)), ih(i + 1.), f.x), f.y), f.z); }
  // plates of ice: which one this is (a random vector) and how close its border runs
  vec4 plate(vec3 p){ vec3 i = floor(p - .5), id = vec3(0.); float a = 9., b = 9.;
    for (int k = 0; k < 8; k++) { vec3 c = i + vec3(k & 1, (k >> 1) & 1, k >> 2), h = fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
      float d = distance(p, c + .5 + (h - .5) * .8); if (d < a) { b = a; a = d; id = h; } else b = min(b, d); }
    return vec4(id, b - a); }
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
        float ice = 0., iceEdge = 0., iceTop = 0., iceGlint = 0.; vec4 icePlate = vec4(.5);
        { float grown = max(uIce.x, uIce.y);
          if (grown > .002) {
            vec3 src = vec3(${SOURCE.x}, ${SOURCE.y}, ${SOURCE.z.toFixed(1)}); // each grip freezes on its own; they meet in the middle
            float far = max((uIce.x > .002 ? uIce.x * ${REACH.toFixed(1)} : -9.) - distance(vIce, src * vec3(-1., 1., 1.)), (uIce.y > .002 ? uIce.y * ${REACH.toFixed(1)} : -9.) - distance(vIce, src));
            if (far > -1.) { // the frost can reach this far at most
            float feather = needle(vIce * 2.3) * .6 + needle(vIce * 5.7 + 4.) * .4, front = far + (feather - .55) * 2.2;
            ice = smoothstep(0., .8, front) * smoothstep(0., .06, grown); iceEdge = smoothstep(-.1, .18, front) * smoothstep(.75, .2, front) * smoothstep(0., .1, grown);
            if (ice > .004) {
            icePlate = plate(vIce * vec3(2.6, 2.1, 2.6) + (feather - .5) * .5); float grain = in3(vIce * 42.), crack = 1. - smoothstep(.0, .055, icePlate.w);
            // clear blue glaze, with white rime where it is thick, along cracks and at the growing edge
            float rime = smoothstep(.42, .86, in3(vIce * 1.7 + 9.) + (grain - .5) * .55 + iceEdge * .35);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.26, .54, .82), vec3(.40, .69, .92), icePlate.x), ice * .58);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.90, .96, 1.), ice * clamp(rime * .72 + crack * .45, 0., .88));
            iceTop = ice * (rime * (.35 + grain * .65)); iceGlint = ice * smoothstep(.80, .93, grain) * (.3 + rime);
            }           } } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(.07, .6, clamp(iceTop * 1.5, 0., 1.)), ice);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (ice > .01) { // the crust is not smooth
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), rx = cross(sy, normal), ry = cross(normal, sx); float det = dot(sx, rx);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(iceTop) * rx + dFdy(iceTop) * ry) * .035);
          normal = normalize(normal + (icePlate.xyz - .5) * .34 * ice);
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.05, .42, 1.1) * iceEdge * .4 + vec3(.01, .06, .15) * ice + vec3(.5, .75, 1.) * iceGlint * .5;')
  }
  m.customProgramCacheKey = () => `frost${key}`
  return m
}

// icicles along the undersides: a few long ones, each with smaller neighbours, all
// pulled straight down. They lengthen as the frost passes the place they hang from.
const LOOK = `
  float ih1(float n){ return fract(sin(n * 91.345) * 47453.5453); }`
export function icicles(root) {
  const R = 12, H = 18, pos = [], idx = []
  for (let y = 0; y <= H; y++) for (let a = 0; a <= R; a++) {
    const t = y / H, w = (1 - t) ** .82 * .8 + Math.exp(-t * 16) * .75, k = a / R * Math.PI * 2 // flares where it joins the shell
    pos.push(Math.cos(k) * w, -t, Math.sin(k) * w)
    if (y < H && a < R) { const i = y * (R + 1) + a; idx.push(i, i + 1, i + R + 1, i + 1, i + R + 2, i + R + 1) }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
  const mat = new THREE.MeshPhysicalMaterial({ color: '#8cc4ee', roughness: .06, clearcoat: 1, clearcoatRoughness: .03, transparent: true, side: THREE.FrontSide })
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying float vDown, vSeed; ${LOOK}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vDown = -position.y; vSeed = ih1(instanceMatrix[3].x * 3.1 + instanceMatrix[3].y * 7.7);
        // ripples and a slight lean, as dripping water leaves them
        { float ring = sin(vDown * mix(16., 30., vSeed) + vSeed * 40.) * .10 + sin(vDown * 9. + vSeed * 11.) * .10; transformed.xz *= 1. + ring * smoothstep(0., .15, vDown);
          transformed.xz += vec2(ih1(vSeed + 1.) - .5, ih1(vSeed + 2.) - .5) * vDown * vDown * 1.6; }`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDown, vSeed;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float rimmed = pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.7), milk = smoothstep(.34, .0, vDown), thread = smoothstep(.30, .0, abs(normal.x + (vSeed - .5) * .5)) * (1. - vDown);`)
      .replace('#include <opaque_fragment>', `
        // clear in the middle, bright at the rim, milky at the root
        outgoingLight = mix(outgoingLight * .9 + vec3(.03, .16, .34), vec3(.72, .92, 1.) * 1.15, clamp(milk * .55 + rimmed * .55 + thread * .18, 0., .9));
        diffuseColor.a = clamp(.42 + rimmed * .6 + milk * .55 + thread * .15 + dot(reflectedLight.directSpecular, vec3(.5)), 0., 1.);
        #include <opaque_fragment>`)
  }
  let seed = 11; const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647), spots = []
  for (const name of ['panelL', 'panelR', 'back', 'core']) {
    const a = root.getObjectByName(name)?.geometry.attributes; if (!a) continue
    for (let i = 0; i < a.position.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(a.position, i), n = new THREE.Vector3().fromBufferAttribute(a.normal, i).normalize()
      if (n.y > -.3 || Math.abs(n.z) > .42 || p.y > 1.1 || p.z < -1.2 || a.ao && a.ao.getX(i) < .5) continue
      spots.push({ p, d: Math.hypot(Math.abs(p.x) - SOURCE.x, p.y - SOURCE.y, p.z - SOURCE.z) })
    }
  }
  const list = [], mains = [], hang = (o, long, wide) => list.push({ side: o.p.x < 0 ? 0 : 1, at: o.d / REACH, p: o.p.clone().setY(o.p.y + .06), long, wide, turn: rnd() * 6.3 })
  for (let t = 0; t < 6000 && mains.length < 58; t++) {
    const o = spots[Math.floor(rnd() * spots.length)]; if (!o || mains.some((m) => m.p.distanceTo(o.p) < .42)) continue
    mains.push(o); const long = (.42 + rnd() ** 1.7 * 1.15) * (o.d < 3.2 ? 1 : .6); hang(o, long, .07 + long * .075)
    for (let k = 0, tries = 0; k < 2 + rnd() * 3 && tries < 400; tries++) {
      const q = spots[Math.floor(rnd() * spots.length)], far = q.p.distanceTo(o.p); if (far < .09 || far > .36) continue
      const l = long * (.16 + rnd() * .38); hang(q, l, .045 + l * .075); k++
    }
  }
  const mesh = new THREE.InstancedMesh(g, mat, Math.max(1, list.length)); mesh.count = list.length; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); let was = ''
  mesh.grow = (ice) => {
    mesh.visible = ice[0] > .01 || ice[1] > .01
    const now = ice.map((x) => Math.round(x * 400)).join(); if (now === was) return; was = now
    list.forEach((o, i) => { const k = Math.min(1, Math.max(0, (ice[o.side] - o.at * .9 - .04) / .32)), w = Math.min(1, k * 2.2); mesh.setMatrixAt(i, m.compose(o.p, q.setFromAxisAngle(Y, o.turn), v.set(o.wide * w, o.long * k ** 1.3, o.wide * w))) })
    mesh.instanceMatrix.needsUpdate = true
  }
  mesh.grow([0, 0]); return mesh
}
