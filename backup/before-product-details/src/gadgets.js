// The five PlayStation products that join the PS5 at the end. The models are from
// Sketchfab (CC BY, see public/shelf/CREDITS.txt); the PSP's screen is drawn here.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const FONT = '"Host Grotesk", "Helvetica Neue", Arial, sans-serif'

// fix: turns the file so it faces you. turn: how it stands in its box. size: share of
// the box. hide: meshes to leave out. screen: the mesh that shows a live picture.
export const GADGETS = [
  { file: 'ps1', fix: [0, 0, 0], turn: [.55, -.4, 0], size: 1.12 },
  { file: 'ps2', fix: [0, 0, 0], turn: [.45, .5, 0], size: 1.05 },
  { file: 'psp', fix: [0, 0, 0], turn: [.1, -.3, .05], size: 1.2, hide: /ground/, screen: /screen/ },
  { file: 'ds4', fix: [0, 0, 0], turn: [.6, .35, 0], size: 1.12 },
  { file: 'psvr', fix: [0, 0, 0], turn: [.12, -.4, 0], size: 1.12 },
]

function picture(g, w, h) {
  const b = g.createLinearGradient(0, 0, w, h); b.addColorStop(0, '#0657da'); b.addColorStop(.5, '#7a2bff'); b.addColorStop(1, '#ff3d7f')
  g.fillStyle = b; g.fillRect(0, 0, w, h)
  g.strokeStyle = '#fff'; g.lineWidth = h * .055; g.lineJoin = 'round'
  const r = h * .15, at = (i) => w * (.2 + i * .2), y = h * .38
  g.beginPath(); g.moveTo(at(0), y - r); g.lineTo(at(0) + r, y + r * .8); g.lineTo(at(0) - r, y + r * .8); g.closePath(); g.stroke()
  g.beginPath(); g.arc(at(1), y, r, 0, 7); g.stroke()
  g.beginPath(); g.moveTo(at(2) - r * .8, y - r * .8); g.lineTo(at(2) + r * .8, y + r * .8); g.moveTo(at(2) + r * .8, y - r * .8); g.lineTo(at(2) - r * .8, y + r * .8); g.stroke()
  g.strokeRect(at(3) - r * .85, y - r * .85, r * 1.7, r * 1.7)
  g.fillStyle = '#fff'; g.font = `800 ${h * .25}px ${FONT}`; g.textAlign = 'center'; g.fillText('PRESS START', w / 2, h * .84, w * .84)
}
function art(ratio) {
  const c = document.createElement('canvas'); c.height = 512; c.width = Math.round(512 * ratio); picture(c.getContext('2d'), c.width, c.height)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4
  return t
}

const time = { value: 0 }
// A bad signal behind ribbed glass: split colours, slipping rows, bursts of noise.
function light(mesh, model) {
  // where each point of the screen is, seen from the front
  model.updateMatrixWorld(true)
  const g = mesh.geometry, p = g.attributes.position, v = new THREE.Vector3(), box = new THREE.Box3(), at = []
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); box.expandByPoint(v); at.push(v.clone()) }
  const size = box.getSize(new THREE.Vector3()), uv = new Float32Array(p.count * 2)
  at.forEach((q, i) => { uv[i * 2] = (q.x - box.min.x) / size.x; uv[i * 2 + 1] = (q.y - box.min.y) / size.y })
  g.setAttribute('aScreen', new THREE.BufferAttribute(uv, 2))
  const m = mesh.material = mesh.material.clone(), u = { tArt: { value: art(size.x / size.y) }, uNow: time }
  m.emissive.set('#000')
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aScreen; varying vec2 vScreen;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvScreen = aScreen;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vScreen; uniform sampler2D tArt; uniform float uNow;
      float gh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 signal(vec2 p){
        float tick = floor(uNow * 9.), burst = step(.6, gh(vec2(floor(uNow * 1.3), 4.)));
        float row = floor(p.y * 26.), slip = (gh(vec2(row, tick)) - .5) * step(.86 - burst * .3, gh(vec2(row, tick + 5.)));
        float rib = fract(p.x * 34.) - .5;
        p.x += rib * .012 * (1. + sin(p.y * 5. + uNow * 1.4)) + slip * .1 + sin(p.y * 9. + uNow * 2.) * .008;
        float s = .005 + .018 * burst + abs(slip) * .05;
        vec3 c = vec3(texture2D(tArt, p + vec2(s, 0.)).r, texture2D(tArt, p).g, texture2D(tArt, p - vec2(s, 0.)).b);
        c += clamp(abs(fract(p.x * 2. + uNow * .1 + vec3(0., .67, .33)) * 6. - 3.) - 1., 0., 1.) * smoothstep(.36, .5, abs(rib)) * (.12 + .3 * burst);
        return c * (.82 + .18 * sin(p.y * 420.));
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        diffuseColor.rgb *= .06; totalEmissiveRadiance += signal(vScreen) * 1.25;`)
  }
  m.customProgramCacheKey = () => 'signal'
}

export async function loadGadgets(renderer) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  return Promise.all(GADGETS.map(async (spec) => {
    const file = (await loader.loadAsync(`${import.meta.env.BASE_URL}shelf/${spec.file}.glb`)).scene, scene = new THREE.Group().add(file), out = []
    file.rotation.set(...spec.fix)
    file.traverse((o) => {
      if (!o.isMesh) return
      const name = `${o.name} ${o.parent.name}`
      if (spec.hide?.test(name)) return void out.push(o)
      if (spec.screen?.test(name)) light(o, scene)
      o.material.envMapIntensity = 1.25
      for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (o.material[k]) { o.material[k].anisotropy = 8; renderer.initTexture(o.material[k]) }
    })
    out.forEach((o) => o.removeFromParent())
    const box = new THREE.Box3().setFromObject(scene, true), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3())
    scene.position.sub(mid)
    const group = new THREE.Group().add(scene); group.visible = false
    // room it needs once it is turned
    const c = Math.abs(Math.cos(spec.turn[1])), s = Math.abs(Math.sin(spec.turn[1]))
    return { spec, group, w: size.x * c + size.z * s, h: size.y + size.z * Math.sin(spec.turn[0]) + size.x * Math.abs(Math.sin(spec.turn[2])), near: 0 }
  }))
}
export const tickGadgets = (t) => { time.value = t }
