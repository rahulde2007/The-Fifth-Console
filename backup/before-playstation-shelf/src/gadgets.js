// The five products that join the PS5 at the end. The models are from Poly Haven
// (CC0, see public/gadgets/LICENSE.txt); their screens are drawn and glitched here.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const FONT = '"Host Grotesk", "Helvetica Neue", Arial, sans-serif'

// turn: how it stands. size: share of its box. screens: which material lights up,
// where (x0, y0, x1, y1 in the model's own units) and what is on it.
export const GADGETS = [
  { file: 'boombox', turn: [.14, -.38, .03], size: 1.18, screens: [{ material: 'boombox', rect: [-.146, .054, -.036, .139], art: 'wave', front: true }] },
  { file: 'portable_cassette_player', turn: [.05, .42, -.05], size: .98, screens: [{ material: 'portable_cassette_player_glass', rect: [-.0576, -.0411, -.0083, .0396], art: 'wave' }] },
  { file: 'television_02', turn: [.1, .45, 0], size: .98, screens: [{ material: 'television_02', rect: [-.15, .135, .15, .365], art: 'shapes', front: true }] },
  { file: 'classic_laptop', turn: [.2, -.42, .02], size: .96, screens: [{ material: 'classic_laptop_screen', rect: [-.2238, .0583, .2246, .4249], art: 'code' }] },
  { file: 'portable_searchlight', turn: [.1, .62, .04], size: .96, lamp: 'portable_searchlight_glass' },
]

const ART = {
  shapes(g, w, h) {
    const b = g.createLinearGradient(0, 0, w, h); b.addColorStop(0, '#0657da'); b.addColorStop(.5, '#7a2bff'); b.addColorStop(1, '#ff3d7f')
    g.fillStyle = b; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#fff'; g.lineWidth = h * .05; g.lineJoin = 'round'
    const r = h * .15, at = (i) => w * (.17 + i * .22), y = h * .42
    g.beginPath(); g.moveTo(at(0), y - r); g.lineTo(at(0) + r, y + r * .8); g.lineTo(at(0) - r, y + r * .8); g.closePath(); g.stroke()
    g.beginPath(); g.arc(at(1), y, r, 0, 7); g.stroke()
    g.beginPath(); g.moveTo(at(2) - r * .8, y - r * .8); g.lineTo(at(2) + r * .8, y + r * .8); g.moveTo(at(2) + r * .8, y - r * .8); g.lineTo(at(2) - r * .8, y + r * .8); g.stroke()
    g.strokeRect(at(3) - r * .85, y - r * .85, r * 1.7, r * 1.7)
    g.fillStyle = '#fff'; g.font = `800 ${h * .25}px ${FONT}`; g.textAlign = 'center'; g.fillText('K3VIN TV', w / 2, h * .86, w * .88)
  },
  code(g, w, h) {
    const b = g.createLinearGradient(0, 0, w, h); b.addColorStop(0, '#0a3cff'); b.addColorStop(1, '#19b6ff'); g.fillStyle = b; g.fillRect(0, 0, w, h)
    g.fillStyle = '#fff'; g.font = `800 ${h * .17}px ${FONT}`; g.fillText('Hello, I am', w * .07, h * .27); g.fillText('Kevin.', w * .07, h * .45)
    g.font = `600 ${h * .062}px ${FONT}`
    ;['> npm run showoff', '> three.js  ready', '> liquid  ready', '> controller  connected'].forEach((t, i) => g.fillText(t, w * .07, h * (.6 + i * .095)))
  },
  wave(g, w, h) {
    const b = g.createLinearGradient(0, 0, 0, h); b.addColorStop(0, '#5b1fd0'); b.addColorStop(1, '#b32be0'); g.fillStyle = b; g.fillRect(0, 0, w, h)
    const c = g.createLinearGradient(0, h * .2, 0, h * .8); c.addColorStop(0, '#36ffb0'); c.addColorStop(1, '#9dff5a'); g.fillStyle = c
    for (let i = 0; i < 17; i++) { const k = (.12 + .5 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * .6))) * h; g.fillRect(w * (.08 + i * .05), h * .45 - k / 2, w * .032, k) }
    g.fillStyle = '#fff'; g.font = `800 ${w * .13}px ${FONT}`; g.fillText('SIDE K3', w * .08, h * .92)
  },
}
function art(name, ratio) {
  const c = document.createElement('canvas'); c.height = 512; c.width = Math.round(512 * ratio); ART[name](c.getContext('2d'), c.width, c.height)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4
  return t
}

const time = { value: 0 }
// A bad signal behind ribbed glass: split colours, slipping rows, bursts of noise.
function light(m, { rect, art: name, front }) {
  const [x0, y0, x1, y1] = rect
  Object.assign(m, { transparent: false, depthWrite: true, opacity: 1 })
  const u = { tArt: { value: art(name, (x1 - x0) / (y1 - y0)) }, uRect: { value: new THREE.Vector4(...rect) }, uNow: time }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying float vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vFace = normal.z;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAt; varying float vFace; uniform sampler2D tArt; uniform vec4 uRect; uniform float uNow;
      float gh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 signal(vec2 p){
        float tick = floor(uNow * 9.), burst = step(.6, gh(vec2(floor(uNow * 1.3), 4.)));
        float row = floor(p.y * 26.), slip = (gh(vec2(row, tick)) - .5) * step(.86 - burst * .3, gh(vec2(row, tick + 5.)));
        float rib = fract(p.x * 34.) - .5;
        p.x += rib * .02 * (1. + sin(p.y * 5. + uNow * 1.4)) + slip * .16 + sin(p.y * 9. + uNow * 2.) * .008;
        float s = .005 + .018 * burst + abs(slip) * .05;
        vec3 c = vec3(texture2D(tArt, p + vec2(s, 0.)).r, texture2D(tArt, p).g, texture2D(tArt, p - vec2(s, 0.)).b);
        c += clamp(abs(fract(p.x * 2. + uNow * .1 + vec3(0., .67, .33)) * 6. - 3.) - 1., 0., 1.) * smoothstep(.36, .5, abs(rib)) * (.12 + .3 * burst);
        return c * (.82 + .18 * sin(p.y * 420.));
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec2 sp = (vAt.xy - uRect.xy) / (uRect.zw - uRect.xy), ed = abs(sp - .5) * 2.;
        float on = ${front ? 'step(.35, vFace) * smoothstep(1., .985, pow(pow(ed.x, 9.) + pow(ed.y, 9.), 1. / 9.))' : '1.'};
        diffuseColor.rgb *= 1. - on * .94; totalEmissiveRadiance += signal(sp) * on * 1.25;`)
  }
  m.customProgramCacheKey = () => `signal${!!front}`
}

export async function loadGadgets(renderer) {
  const loader = new GLTFLoader()
  return Promise.all(GADGETS.map(async (spec) => {
    const { scene } = await loader.loadAsync(`${import.meta.env.BASE_URL}gadgets/${spec.file}/model.gltf`)
    const lit = new Set()
    scene.traverse((o) => {
      if (!o.isMesh) return
      const m = o.material; if (lit.has(m)) return; lit.add(m)
      const screen = spec.screens?.find((s) => s.material === m.name)
      if (screen) light(m, screen)
      if (m.name === spec.lamp) { m.emissive = new THREE.Color('#dff1ff'); m.emissiveIntensity = .9; m.opacity = .3 }
      m.envMapIntensity = 1.25
      for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) { m[k].anisotropy = 8; renderer.initTexture(m[k]) }
    })
    const box = new THREE.Box3().setFromObject(scene), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3())
    scene.position.sub(mid)
    const group = new THREE.Group().add(scene); group.visible = false
    // room it needs once it is turned
    const c = Math.abs(Math.cos(spec.turn[1])), s = Math.abs(Math.sin(spec.turn[1]))
    return { spec, group, w: size.x * c + size.z * s, h: size.y + size.z * Math.sin(spec.turn[0]) + size.x * Math.abs(Math.sin(spec.turn[2])), near: 0 }
  }))
}
export const tickGadgets = (t) => { time.value = t }
