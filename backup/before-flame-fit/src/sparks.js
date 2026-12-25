// Fine sparks that the thrust throws off the grips: thin boxes, each laid along its path.
import * as THREE from 'three'

export function embers(n = 260) {
  const g = new THREE.BoxGeometry(1, 1, 1), heat = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('aHeat', heat)
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    vertexShader: 'attribute float aHeat; varying float vH; void main(){ vH = aHeat; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `varying float vH; void main(){ vec3 c = mix(vec3(.01, .1, 1.1), vec3(.06, .75, 1.7), smoothstep(0., .5, vH)); gl_FragColor = vec4(mix(c, vec3(1.2, 2.1, 2.5), smoothstep(.5, 1., vH)), 1.); }`,
  }), n)
  mesh.frustumCulled = false; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const list = Array.from({ length: n }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), size: new THREE.Vector3(), rate: 1 }))
  const m = new THREE.Matrix4(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), o = new THREE.Vector3(), r = (a, b) => a + Math.random() * (b - a)
  let next = 0; const owed = [0, 0], on = [false, false]
  const add = (side, root, scale, power) => {
    const d = list[next = (next + 1) % n], x = r(-1, 1)
    d.p.copy(root.localToWorld(o.set((side ? 1 : -1) * 4.5 + x * 1.05, -3.35 + Math.abs(x) * .75 + r(-.2, .2), r(-1, .7)))); d.life = 1; d.rate = 1 / r(.28, .6)
    d.v.set(x * Math.abs(x) * 5.5 + r(-.7, .7), -r(4, 13), r(-1, 2)).multiplyScalar(scale * (.55 + power * .6)); d.size.set(r(.016, .034), r(.2, .7), .02).multiplyScalar(scale)
  }
  // pull: 0 to 1 for each side
  mesh.run = (dt, pull, root, scale, calm) => {
    pull.forEach((p, i) => {
      if (p < .08) { owed[i] = 0; on[i] = false; return }
      if (!on[i]) { on[i] = true; owed[i] = calm ? 0 : 16 }
      owed[i] = Math.min(40, owed[i] + dt * p * (calm ? 25 : 130))
      while (owed[i] >= 1) { owed[i]--; add(i, root, scale, p) }
    })
    let any = false
    list.forEach((d, i) => {
      if (d.life > 0) { any = true; d.life -= dt * d.rate; d.v.y -= 9 * scale * dt; d.p.addScaledVector(d.v, dt); d.q.setFromUnitVectors(Y, dir.copy(d.v).normalize()) }
      const k = d.life <= 0 ? 0 : Math.min(1, (1 - d.life) * 12) * Math.min(1, d.life * 2.2)
      mesh.setMatrixAt(i, m.compose(d.p, d.q, s.copy(d.size).multiplyScalar(k))); heat.setX(i, Math.max(0, d.life * 1.15))
    })
    mesh.visible = any; mesh.instanceMatrix.needsUpdate = heat.needsUpdate = true
  }
  return mesh
}
