// What the thrust throws out of the grips: glowing blocks that tumble, and sparks that
// streak. One instanced box does both; a spark is a very thin one along its path.
import * as THREE from 'three'

export function debris(n = 460) {
  const g = new THREE.BoxGeometry(1, 1, 1), heat = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('aHeat', heat)
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    vertexShader: `attribute vec2 aHeat; varying vec2 vUv, vH; varying vec3 vN;
      void main(){ vUv = uv; vH = aHeat; vN = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)) + 1e-9)); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 vUv, vH; varying vec3 vN;
      void main(){ vec2 e = abs(vUv - .5) * 2.; float rim = smoothstep(.72, .96, max(e.x, e.y)), side = .55 + .45 * dot(vN, normalize(vec3(-.35, .75, .6)));
        vec3 c = mix(vec3(.01, .06, .85), vec3(.03, .5, 1.5), smoothstep(.0, .45, vH.x)); c = mix(c, vec3(.5, 1.5, 2.), smoothstep(.45, .8, vH.x)); c = mix(c, vec3(1.6, 2.3, 2.6), smoothstep(.8, 1., vH.x));
        gl_FragColor = vec4(mix(c * side + rim * vec3(.06, .5, 1.) * (.35 + vH.x), c * 1.3, vH.y), 1.); }`,
  }), n)
  mesh.frustumCulled = false; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const list = Array.from({ length: n }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0, hot: 1, size: new THREE.Vector3(), rate: 1, spark: false }))
  const m = new THREE.Matrix4(), s = new THREE.Vector3(), turn = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), o = new THREE.Vector3(), r = (a, b) => a + Math.random() * (b - a)
  let next = 0; const owed = [0, 0]
  const add = (side, spark, root, scale, power) => {
    const d = list[next = (next + 1) % n], x = r(-1, 1), out = x * x * Math.sign(x)
    root.localToWorld(o.set((side ? 1 : -1) * 4.5 + x * 1.05, -3.35 + Math.abs(x) * .75 + r(-.2, .2), r(-1, .7)))
    d.p.copy(o); d.spark = spark; d.hot = spark ? 1.15 : r(.5, .92); d.life = 1
    d.v.set((out * (spark ? 7.5 : 4.2) + r(-.8, .8)), -r(3.5, spark ? 13 : 9), r(-1, 2.4)).multiplyScalar(scale * (.55 + power * .6))
    if (spark) { d.size.set(r(.03, .055), r(.35, .95), r(.03, .055)).multiplyScalar(scale); d.rate = 1 / r(.3, .6) }
    else { const w = (.1 + Math.random() ** 2.4 * .34) * scale; d.size.set(w, w * r(.75, 1.25), w * r(.75, 1.25)); d.rate = 1 / r(.55, 1.05); d.axis.randomDirection(); d.q.random(); d.spin = r(3, 11) }
  }
  // pull: 0 to 1 for each side
  mesh.run = (dt, pull, root, scale, calm) => {
    pull.forEach((p, i) => {
      if (p < .08) { owed[i] = 0; mesh['on' + i] = false; return }
      if (!mesh['on' + i]) { mesh['on' + i] = true; owed[i] = calm ? 0 : 26 } // it bursts open
      owed[i] = Math.min(60, owed[i] + dt * p * (calm ? 40 : 215))
      while (owed[i] >= 1) { owed[i]--; add(i, Math.random() < .6, root, scale, p) }
    })
    let any = false
    list.forEach((d, i) => {
      if (d.life > 0) {
        any = true; d.life -= dt * d.rate; d.v.y -= (d.spark ? 9 : 6) * scale * dt; d.p.addScaledVector(d.v, dt)
        if (d.spark) d.q.setFromUnitVectors(Y, dir.copy(d.v).normalize()); else d.q.premultiply(turn.setFromAxisAngle(d.axis, d.spin * dt))
      }
      const k = d.life <= 0 ? 0 : Math.min(1, (1 - d.life) * 12) * (d.spark ? Math.min(1, d.life * 2.2) : Math.min(1, d.life * 1.7))
      mesh.setMatrixAt(i, m.compose(d.p, d.q, s.copy(d.size).multiplyScalar(k))); heat.setXY(i, Math.max(0, d.life * d.hot), d.spark ? 1 : 0)
    })
    mesh.visible = any; mesh.instanceMatrix.needsUpdate = heat.needsUpdate = true
  }
  return mesh
}
