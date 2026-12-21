import { swapProgress } from './feed'
import { observable } from './field'
import * as THREE from 'three'
import { SoftwareRenderer } from './software'
import { pose, limb, mix, offset, type Vec } from './body'
import type { Unit, Battle } from './sim'
import type { Camera } from './view'
import { elevation } from './arena'
import { clamp, weapons } from './model'
import { fabric, panel } from './tailoring'

export const figureScale = (zoom: number) => clamp(2.1 - zoom * 0.075, 1.35, 1.98)
const up = new THREE.Vector3(0, 1, 0)
const color = new THREE.Color()
const olive = 0x54573e,
  webbing = 0x413e2c,
  black = 0x191c19,
  leather = 0x3b3026
const dim = 0x272a24,
  steel = 0x484b46
const flesh = [
  0xb47e5c, 0xc99b79, 0x714733, 0xc68d6c, 0xc6a180, 0xc6a389, 0xb78a61, 0xcc9567, 0x91603f, 0x71462e,
  0xd2a778, 0xaa7951, 0xc99674, 0x75442b, 0xc98a64, 0xc5967b,
]

const faceIndex = (id: number) =>
  [0, 4, 5, 10, 12].includes(id) ? 0 : [3, 14].includes(id) ? 1 : id === 9 ? 3 : 2
const complexion = (id: number) => (id === 2 || id === 13 ? 0x805846 : 0xfff7e9)
// Geometry and materials are instanced across every visible character.
export class Figures {
  private renderer: THREE.WebGLRenderer | SoftwareRenderer
  private camera = new THREE.OrthographicCamera(-50, 50, 25, -25, 0.1, 500)
  private scene = new THREE.Scene()
  private material = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.05 })
  private ball = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), this.material, 4200)
  private box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.material, 4200)
  private tube = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.91, 1, 1, 10), this.material, 4200)
  private batches: THREE.InstancedMesh[] = [this.box, this.ball, this.tube]
  private uniform = new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true })
  private skinMaterial = new THREE.MeshStandardMaterial({ roughness: 0.82, vertexColors: true })
  private textiles = new THREE.TextureLoader().load('/art/fabric.webp', (texture) => {
    this.uniform.map = texture
    this.uniform.needsUpdate = true
  })
  private portraits = new THREE.TextureLoader().load('/art/faces.webp', (texture) => {
    this.skinMaterial.map = texture
    this.skinMaterial.needsUpdate = true
  })
  private shape(name: Parameters<typeof fabric>[0], tile: number) {
    const batch = new THREE.InstancedMesh(
      panel(fabric(name), tile),
      name === 'face' ? this.skinMaterial : this.uniform,
      // The pack mesh is shared by up to 17 separate pouches per soldier.
      name === 'pack' ? 26 * 20 : 256,
    )
    this.batches.push(batch)
    return batch
  }
  private arms = [this.shape('sleeve', 0), this.shape('sleeve', 1)]
  private legs = [this.shape('trousers', 0), this.shape('trousers', 1)]
  private helmets = [this.shape('shell', 0), this.shape('shell', 1)]
  private carriers = this.shape('vest', 2)
  private bags = this.shape('pack', 3)
  private boots = this.shape('boot', 3)
  private faces = [0, 1, 2, 3].map((i) => this.shape('face', i))
  private sun = new THREE.DirectionalLight(0xffecd0, 2.85)
  private distant = false
  private detail = false
  private headPivot = new THREE.Vector3()
  private neck = new THREE.Quaternion()
  private headActive = false
  private object = new THREE.Object3D()
  private base = new THREE.Vector3()
  private turn = new THREE.Quaternion()
  private spin = new THREE.Quaternion()
  private delta = new THREE.Vector3()
  private size = 1
  private brightness = 1
  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext | null) {
    this.renderer = context
      ? new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
      : new SoftwareRenderer(canvas)
    if (this.renderer instanceof THREE.WebGLRenderer) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
      this.renderer.setClearColor(0, 0)
    }
    this.camera.position.set(0, 140, 140)
    this.camera.lookAt(0, 0, 0)
    for (const texture of [this.textiles, this.portraits]) {
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 4
    }
    const sun = this.sun
    sun.shadow.mapSize.set(1024, 1024)
    Object.assign(sun.shadow.camera, { left: -5, right: 5, bottom: -5, top: 5, near: 1, far: 42 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias = 0.012
    sun.shadow.bias = -0.00013
    this.scene.add(sun.target)
    sun.position.set(8, 10, 3)
    const rim = new THREE.DirectionalLight(0xffe2ad, 1.13)
    rim.position.set(-4, 3, -8)
    this.scene.add(new THREE.HemisphereLight(0xeaeffa, 0x785f42, 1.85), sun, rim)
    for (const m of this.batches) {
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = false
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      this.scene.add(m)
    }
  }
  private light(x: number, y: number, z: number, radius: number) {
    if (this.renderer instanceof SoftwareRenderer) return
    this.renderer.shadowMap.enabled = this.detail
    this.sun.castShadow = this.detail
    if (!this.detail) return
    this.sun.position.set(x + 8, y + 12, z + 6)
    this.sun.target.position.set(x, y, z)
    const c = this.sun.shadow.camera
    c.left = c.bottom = -radius
    c.top = c.right = radius
    c.updateProjectionMatrix()
  }
  dispose() {
    for (const m of this.batches) {
      m.geometry.dispose()
      m.dispose()
    }
    this.material.dispose()
    this.sun.shadow.dispose()
    this.textiles.dispose()
    this.portraits.dispose()
    this.uniform.dispose()
    this.skinMaterial.dispose()
    this.renderer.dispose()
  }
  private part(
    m: THREE.InstancedMesh,
    p: Vec,
    x: number,
    y: number,
    z: number,
    c: number,
    rotation?: THREE.Quaternion,
  ) {
    if (m.count >= m.instanceMatrix.count) throw new Error('Character instance capacity exceeded')
    const o = this.object
    o.position.set(p[0], p[2], p[1])
    if (this.headActive) o.position.sub(this.headPivot).applyQuaternion(this.neck).add(this.headPivot)
    o.position.multiplyScalar(this.size).applyQuaternion(this.turn).add(this.base)
    o.scale.set(x * this.size, z * this.size, y * this.size)
    o.quaternion.copy(this.turn)
    if (this.headActive) o.quaternion.multiply(this.neck)
    if (rotation) o.quaternion.multiply(rotation)
    o.updateMatrix()
    m.setMatrixAt(m.count, o.matrix)
    m.setColorAt(m.count++, color.setHex(c).multiplyScalar(this.brightness))
  }
  private oval(p: Vec, x: number, y: number, z: number, c: number) {
    this.part(this.ball, p, x, y, z, c)
  }
  private strap(a: Vec, b: Vec, r: number, c: number, round = false, depth = r) {
    const d = this.delta.set(b[0] - a[0], b[2] - a[2], b[1] - a[1])
    const length = d.length()
    this.spin.setFromUnitVectors(up, d.normalize())
    this.part(
      round ? this.ball : this.tube,
      mix(a, b, 0.5),
      r,
      depth,
      round ? length * 0.64 : length,
      c,
      this.spin,
    )
  }
  private kit(p: Vec, x: number, y: number, z: number, c: number) {
    this.part(this.box, p, x, y, z, c)
  }
  private fitted(mesh: THREE.InstancedMesh, a: Vec, b: Vec, r: number, w: number, tint = 0xffffff) {
    const d = this.delta.set(a[0] - b[0], a[2] - b[2], a[1] - b[1])
    const len = d.length()
    this.spin.setFromUnitVectors(up, d.normalize())
    this.part(mesh, mix(a, b, 0.5), r, w, len, tint, this.spin)
  }
  private unit(u: Unit, b: Pick<Battle, 'map' | 'commander'>, gore: boolean, time: number) {
    const { hip, head, shoulders, limbs, barrel, angle, fall } = pose(u, time)
    this.turn.setFromAxisAngle(up, -angle)
    this.base.set(u.x, (elevation(b.map, u.x, u.y) * Math.SQRT2 * 5) / 7, (u.y * Math.SQRT2 * 5) / 7)
    const skin = flesh[u.s.face],
      id = u.s.face
    const cloth = u.side ? 0x7d6048 : olive
    const tape = u.side ? 0xb44029 : 0xc99d3c
    const vest = u.s.plates ? 0x838783 : u.side ? 0xd1b59a : 0xc4c695
    const trim = u.side ? 0x89684b : 0x686744
    const gear = u.side ? 0x513f34 : 0x444532
    const jacket = this.arms[u.side],
      pants = this.legs[u.side]
    const camo = [0xffffff, 0xe5e0dc, 0xc5c6be, 0xf9f2e0][id % 4]
    if (this.distant) {
      // A miniature at overview scale occupies about 25 pixels. Preserve its pose and
      // silhouette without sending individual webbing loops and fingers to the GPU.
      this.fitted(this.carriers, shoulders, hip, 0.164, 0.202, vest)
      this.oval(hip, 0.146, 0.183, 0.117, cloth)
      this.strap(shoulders, head, 0.086, gear)
      this.part(this.faces[faceIndex(id)], head, 0.11, 0.091, 0.256, complexion(id))
      this.part(this.helmets[u.side], offset(head, 0, 0, 0.095), 0.162, 0.151, 0.159, camo)
      this.strap(offset(head, 0.112, -0.081, 0.011), offset(head, 0.112, 0.081, 0.011), 0.029, black)
      const back = offset(
        mix(hip, shoulders, 0.54),
        u.stance === 'Prone' || fall > 0.48 ? 0 : -0.198,
        0,
        u.stance === 'Prone' || fall > 0.48 ? 0.169 : 0,
      )
      this.part(this.bags, back, 0.113, 0.161, 0.328, vest)
      for (const l of limbs) {
        this.fitted(pants, l.thigh, l.knee, 0.105, 0.099, camo)
        this.fitted(jacket, l.shoulder, l.elbow, 0.091, 0.087, camo)
        this.strap(mix(l.shoulder, l.elbow, 0.23), mix(l.shoulder, l.elbow, 0.46), 0.107, tape)
        if (!gore || u.lost !== limb(l.j, 'leg')) {
          this.fitted(pants, l.knee, l.boot, 0.082, 0.082, camo)
          this.oval(offset(l.boot, 0.05, 0, -0.016), 0.142, 0.082, 0.081, leather)
        }
        if (!gore || u.lost !== limb(l.j, 'arm')) this.strap(l.elbow, l.hand, 0.068, gear)
      }
      this.strap(barrel(0), barrel(0.67), 0.06, black)
      this.strap(barrel(0.63), barrel(weapons[u.s.gun].length), 0.027, black)
      return
    }
    const mid = mix(hip, shoulders, 0.51)
    // Rotate the equipment with the spine, including when prone and falling.
    const spine = this.delta
      .set(shoulders[0] - hip[0], shoulders[2] - hip[2], shoulders[1] - hip[1])
      .normalize()
    const pitch = Math.atan2(spine.x, spine.y)
    const normal = [Math.cos(pitch), 0, -Math.sin(pitch)]
    const body = (along: number, fwd: number, side = 0) =>
      offset(mix(hip, shoulders, along), normal[0] * fwd, side, normal[2] * fwd)
    const pouch = (
      along: number,
      fwd: number,
      j: number,
      depth: number,
      width: number,
      length: number,
      tint: number,
    ) => {
      this.fitted(
        this.bags,
        body(along + length, fwd, j),
        body(along - length, fwd, j),
        depth,
        width,
        tint,
      )
    }
    this.fitted(pants, mid, offset(hip, 0, 0, -0.071), 0.139, 0.187, camo)
    this.oval(hip, 0.132, 0.168, 0.114, cloth)
    this.fitted(jacket, shoulders, body(0.08, 0), 0.141, 0.195, camo)
    this.fitted(this.carriers, body(0.973, 0), body(0.18, 0), u.s.plates ? 0.171 : 0.156, 0.204, vest)
    this.strap(body(0.025, 0), body(0.135, 0), 0.153, leather, false, 0.196)
    this.strap(body(0.13, 0), body(0.166, 0), 0.158, webbing, false, 0.198)
    pouch(0.578, -0.192, 0, 0.082, 0.146, 0.365, vest)
    pouch(0.53, -0.277, 0, 0.042, 0.13, 0.205, 0xbaaf8a)
    pouch(0.827, -0.25, 0, 0.043, 0.138, 0.084, vest)
    this.strap(body(0.944, -0.236, -0.047), body(0.944, -0.236, 0.047), 0.011, webbing)
    if (this.detail) {
      for (const n of [0.42, 0.49, 0.56, 0.63]) {
        this.strap(body(n, -0.319, -0.109), body(n, -0.319, 0.109), 0.008, gear)
      }
      for (const j of [-1, 1]) {
        this.strap(body(0.27, -0.294, j * 0.094), body(0.85, -0.301, j * 0.094), 0.012, webbing)
        this.kit(body(0.731, -0.297, j * 0.096), 0.024, 0.037, 0.035, black)
        this.strap(body(0.535, -0.186, j * 0.152), body(0.224, -0.19, j * 0.15), 0.041, trim)
      }
    }
    for (const j of [-1, 1]) {
      const top = body(1.046, -0.03, j * 0.127)
      this.strap(top, body(0.728, 0.144, j * 0.128), 0.029, gear)
      this.strap(top, body(0.841, -0.171, j * 0.143), 0.031, gear)
      this.strap(top, body(0.74, 0.149, j * 0.131), 0.017, trim)
      pouch(0.105, 0.005, j * 0.204, 0.065, 0.044, 0.115, vest)
      pouch(0.155, 0.006, j * 0.21, 0.071, 0.047, 0.046, 0xa6a386)
    }
    const front = u.s.plates ? 0.186 : 0.17
    for (let i = -1; i <= 1; i++) {
      pouch(0.422, front, i * 0.097, 0.046, 0.045, 0.186, vest)
      pouch(0.532, front + 0.016, i * 0.097, 0.045, 0.047, 0.064, 0xcecaaf)
      if (this.detail) {
        this.strap(
          body(0.453, front + 0.048, i * 0.097),
          body(0.316, front + 0.048, i * 0.097),
          0.009,
          gear,
        )
        this.kit(body(0.46, front + 0.06, i * 0.097), 0.014, 0.027, 0.024, black)
      }
    }
    if (u.s.plates) pouch(0.764, 0.168, 0, 0.011, 0.105, 0.097, 0x655c56)
    this.strap(body(0.93, 0), head, 0.08, skin)
    this.fitted(this.carriers, body(1.197, 0.021), body(0.993, 0), 0.11, 0.128, 0x8e8862)
    for (let i = 0; i < 3; i++)
      this.strap(
        body(1.043 + i * 0.049, -0.012),
        body(1.071 + i * 0.049, -0.015),
        0.111,
        gear,
        false,
        0.13,
      )
    this.strap(body(0.975, 0), body(1.127, 0), 0.112, gear, false, 0.124)
    if (b.commander(u.side) === u) {
      this.strap(body(0.83, -0.204, 0.161), body(1.72, -0.272, 0.173), 0.006, black)
      this.strap(body(0.83, -0.204, 0.161), body(1.02, -0.218, 0.161), 0.012, dim)
      pouch(0.698, -0.204, 0.156, 0.047, 0.039, 0.193, 0x5e5e53)
      this.strap(body(0.846, 0.164, 0.113), body(0.953, 0.113, 0.153), 0.024, dim)
    }
    this.headActive = true
    this.headPivot.set(head[0], head[2], head[1])
    const treating = u.aid?.started
    const alert = !u.target && !u.down && !treating && u.travel > 0
    const scan = alert ? Math.sin(time * 1.9 + u.s.id) * 0.26 + Math.sin(time * 3) * 0.065 : 0
    const recoil = clamp(1 - (time - u.lastShot) * 5, 0, 1)
    const tilt = treating
      ? -0.48 + Math.sin(time * 5) * 0.055
      : u.stunnedUntil > time
        ? -0.2
        : recoil * 0.071
    this.neck.setFromEuler(
      new THREE.Euler(fall * 0.46, -scan, tilt + fall * (u.stance === 'Prone' ? -0.59 : 0.86), 'YXZ'),
    )
    const face = faceIndex(id)
    const headSize = face === 1 || face === 3 ? 0.955 : 1
    const crown = (x: number, y: number, z: number) =>
      offset(head, x * headSize, y * headSize, z * headSize)
    this.part(
      this.faces[face],
      head,
      0.11 * headSize,
      0.091 * headSize,
      0.256 * headSize,
      complexion(id),
    )
    this.oval(crown(-0.042, 0, 0.004), 0.096, 0.094, 0.119, 0x302820)
    this.oval(crown(-0.034, 0, -0.04), 0.078, 0.085, 0.073, skin)
    const hat = crown(-0.012, 0, 0.136)
    this.oval(crown(-0.014, 0, 0.082), 0.151 * headSize, 0.136 * headSize, 0.03, dim)
    this.part(this.helmets[u.side], hat, 0.153 * headSize, 0.136 * headSize, 0.137 * headSize, camo)
    const band = crown(-0.012, 0, 0.104)
    this.strap(
      offset(band, 0, 0, -0.012),
      offset(band, 0, 0, 0.012),
      0.148 * headSize,
      gear,
      false,
      0.139 * headSize,
    )
    this.kit(crown(0.132, 0, 0.119), 0.025, 0.059, 0.053, dim)
    this.kit(crown(0.143, 0, 0.121), 0.011, 0.039, 0.034, black)
    for (const j of [-1, 1]) {
      this.oval(crown(-0.024, j * 0.094, -0.011), 0.036, 0.019, 0.048, skin)
      this.strap(crown(0.063, j * 0.11, 0.079), crown(0.013, j * 0.098, -0.055), 0.008, gear)
      this.strap(crown(0.013, j * 0.098, -0.055), crown(0.075, j * 0.048, -0.116), 0.01, gear)
      this.oval(crown(-0.038, j * 0.115, -0.006), 0.049, 0.027, 0.063, webbing)
      this.oval(crown(-0.04, j * 0.137, -0.003), 0.04, 0.013, 0.052, dim)
      if (this.detail) {
        this.strap(crown(-0.09, j * 0.117, 0.089), crown(-0.04, j * 0.145, 0.014), 0.009, black)
        this.strap(crown(-0.04, j * 0.145, 0.01), crown(0.012, j * 0.133, 0.09), 0.008, black)
        this.strap(crown(-0.084, j * 0.1, 0.129), crown(0.048, j * 0.116, 0.13), 0.01, trim)
        this.strap(crown(-0.117, j * 0.088, 0.083), crown(-0.031, j * 0.069, 0.2), 0.008, webbing)
        this.strap(crown(-0.03, j * 0.067, 0.2), crown(0.095, j * 0.062, 0.154), 0.008, webbing)
        this.strap(crown(-0.09, j * 0.125, 0.089), crown(0.036, j * 0.134, 0.085), 0.011, dim)
        this.strap(crown(0.015, j * 0.14, 0.084), crown(0.033, j * 0.14, 0.084), 0.006, trim)
        if (j > 0)
          this.strap(crown(-0.006, j * 0.145, -0.028), crown(0.113, j * 0.074, -0.079), 0.004, black)
      }
      if (id % 3 === 1 || (u.side && id % 2 === 0)) {
        this.oval(crown(0.101, j * 0.044, 0.032), 0.022, 0.05, 0.026, black)
        this.oval(crown(0.115, j * 0.045, 0.034), 0.013, 0.043, 0.02, 0x1b2122)
        this.strap(crown(0.127, j * 0.016, 0.038), crown(0.123, j * 0.069, 0.045), 0.003, 0x667879)
      }
    }
    this.oval(crown(0.108, 0.072, -0.079), 0.018, 0.012, 0.011, dim)
    this.headActive = false
    if (gore) {
      for (const w of u.wounds) {
        if (w.blunt || w.limb) continue
        const h = w.part === 'abdomen' ? 0.22 : 0.704
        const c = w.dressed ? 0xbca591 : 0x65150c
        if (w.part === 'head') this.oval(crown(0.069, 0.052, 0.037), 0.067, 0.071, 0.065, c)
        else {
          const side = Math.cos(w.angle - angle) > 0 ? -1 : 1
          this.oval(body(h, side * (side > 0 ? 0.177 : 0.236)), 0.067, 0.086, 0.084, c)
          for (let n = 1; n < 9; n++) {
            const p = body(h - 0.025 * n, side * (side > 0 ? 0.189 : 0.239), Math.sin(n * 19) * 0.074)
            this.oval(p, 0.04, 0.026, 0.056, c)
          }
        }
      }
    }
    for (const { j, thigh, knee, boot, shoulder, elbow, hand } of limbs) {
      this.fitted(pants, thigh, knee, 0.105, 0.099, camo)
      const cargo = offset(mix(thigh, knee, 0.518), 0, j * 0.096, 0)
      this.fitted(
        this.bags,
        offset(cargo, 0, 0, 0.078),
        offset(cargo, 0, 0, -0.078),
        0.073,
        0.036,
        0xd3d0ae,
      )
      this.kit(offset(cargo, 0, j * 0.024, 0.047), 0.149, 0.034, 0.049, gear)
      this.oval(knee, 0.098, 0.088, 0.103, gear)
      this.oval(offset(knee, 0.071, 0, 0), 0.044, 0.076, 0.098, dim)
      this.oval(offset(knee, 0.098, 0, 0), 0.02, 0.061, 0.077, webbing)
      if (this.detail)
        for (let i = -1; i <= 1; i++)
          this.strap(
            offset(knee, 0.117, -0.036, i * 0.028),
            offset(knee, 0.117, 0.036, i * 0.028),
            0.005,
            dim,
          )
      const lower = (kind: 'arm' | 'leg', start: Vec, end: Vec) => {
        const name = limb(j, kind)
        const lost = u.lost === name && gore
        if (lost) {
          this.oval(start, 0.088, 0.084, 0.075, 0x771e16)
          const t = clamp((time - u.woundTime) / 0.62, 0, 1)
          start = mix(start, [-0.67, j * 1.13, 0.085], t)
          start[2] += 1.54 * t * (1 - t)
          end = offset(start, Math.cos(t * 7) * 0.39, Math.sin(t * 7) * 0.33, 0)
          this.oval(start, 0.091, 0.092, 0.078, 0x65140f)
        }
        if (kind === 'leg') {
          this.fitted(pants, start, mix(start, end, 0.765), 0.086, 0.081, camo)
          this.strap(mix(start, end, 0.64), end, 0.074, leather)
          this.strap(mix(start, end, 0.61), mix(start, end, 0.66), 0.079, dim)
          this.part(this.boots, offset(end, 0.049, 0, 0.003), 0.153, 0.065, 0.163, 0x867262)
          this.oval(offset(end, 0.05, 0, -0.067), 0.152, 0.071, 0.021, black)
          if (this.detail)
            for (let n = 1; n <= 5; n++) {
              this.strap(
                offset(end, n * 0.018, -0.039, 0.083 - n * 0.01),
                offset(end, n * 0.018 + 0.009, 0.039, 0.083 - n * 0.01),
                0.005,
                0x726659,
              )
              this.strap(
                offset(end, n * 0.018 + 0.009, -0.039, 0.083 - n * 0.01),
                offset(end, n * 0.018, 0.039, 0.083 - n * 0.01),
                0.005,
                0x726659,
              )
            }
        } else {
          this.fitted(jacket, start, mix(start, end, 0.815), 0.068, 0.065, camo)
          this.strap(mix(start, end, 0.77), end, 0.047, gear)
          this.strap(mix(start, end, 0.775), mix(start, end, 0.855), 0.058, black)
          this.oval(end, 0.065, 0.05, 0.055, dim)
          this.oval(offset(end, -0.013, j * 0.012, 0.033), 0.052, 0.044, 0.034, gear)
          if (this.detail)
            for (let k = -1; k <= 2; k++)
              this.oval(offset(end, k * 0.019, -j * 0.026, -0.011), 0.012, 0.037, 0.04, leather)
        }
        const w = u.wounds.find((w) => w.limb === name)
        if (w && (gore || w.dressed)) {
          const leg = kind === 'leg'
          const a = mix(start, end, 0.16),
            z = mix(start, end, 0.45)
          this.strap(a, z, leg ? 0.097 : 0.076, w.dressed ? 0xc4ae87 : 0x5e1912)
          if (w.dressed)
            for (let n = 1; n < 5; n++)
              this.strap(mix(a, z, n / 5), mix(a, z, n / 5 + 0.038), leg ? 0.098 : 0.078, 0x87765d)
        }
      }
      lower('leg', knee, boot)
      this.oval(shoulder, 0.082, 0.081, 0.073, cloth)
      this.fitted(
        this.helmets[u.side],
        offset(shoulder, 0, 0, 0.083),
        mix(shoulder, elbow, 0.153),
        0.096,
        0.091,
        camo,
      )
      this.fitted(jacket, shoulder, elbow, 0.091, 0.087, camo)
      this.strap(mix(shoulder, elbow, 0.428), mix(shoulder, elbow, 0.261), 0.108, tape)
      if (this.detail) {
        const patch = offset(mix(shoulder, elbow, 0.548), 0, j * 0.082, 0)
        this.kit(patch, 0.095, 0.026, 0.068, gear)
        this.kit(offset(patch, 0, j * 0.014, 0.019), 0.083, 0.009, 0.011, trim)
        this.kit(offset(patch, 0, j * 0.014, -0.005), 0.072, 0.009, 0.009, dim)
      }
      this.oval(elbow, 0.078, 0.078, 0.081, webbing)
      this.oval(offset(elbow, -0.014, j * 0.051, 0), 0.066, 0.04, 0.073, dim)
      this.strap(
        offset(elbow, -0.043, j * 0.076, 0.01),
        offset(elbow, 0.028, j * 0.076, 0.012),
        0.01,
        gear,
      )
      lower('arm', elbow, hand)
    }
    const gun = u.s.gun
    const stock = gun === 0 || gun === 3 ? 0x824925 : dim
    const length = weapons[gun].length
    if (treating) this.strap(offset(shoulders, -0.13, 0.102, 0.02), barrel(0.4), 0.016, gear)
    const axis = barrel(0),
      tip = barrel(1)
    const direction = this.delta.set(tip[0] - axis[0], tip[2] - axis[2], tip[1] - axis[1]).normalize()
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), direction)
    const component = (pos: number, h: number, l: number, w: number, d: number, tint: number) => {
      this.part(this.box, barrel(pos, h), l, w, d, tint, rotation)
    }
    component(0.026, -0.024, 0.047, 0.056, 0.112, black)
    component(0.084, -0.022, 0.135, 0.052, 0.086, stock)
    this.strap(barrel(0.077), barrel(0.244), 0.031, stock)
    component(0.35, 0, 0.287, 0.065, 0.102, black)
    component(0.36, 0.052, 0.28, 0.069, 0.018, steel)
    this.strap(barrel(0.27, -0.013), barrel(0.236, -0.151), 0.028, dim)
    component(0.335, -0.069, 0.079, 0.02, 0.011, steel)
    if (u.inserted) {
      component(0.402, -0.08, 0.075, 0.046, 0.13, steel)
      this.strap(barrel(0.403, -0.115), barrel(0.449, gun === 3 ? -0.258 : -0.195), 0.037, dim)
      if (this.detail)
        for (let n = 0; n < 3; n++) component(0.38 + n * 0.02, -0.096, 0.008, 0.049, 0.084, 0x50544b)
    } else if (u.swap && !u.down && !treating && (swapProgress(u) > 0.5 || u.swap.stow)) {
      const hand = limbs[0].hand
      this.strap(
        offset(hand, 0, 0.035, 0.081),
        offset(hand, 0.03, 0.035, gun === 3 ? -0.14 : -0.09),
        0.035,
        steel,
      )
    }
    component(0.585, 0.003, 0.214, 0.066, 0.074, stock)
    this.strap(barrel(0.676), barrel(length), 0.015, black)
    this.strap(barrel(length - 0.055), barrel(length), 0.023, dim)
    component(0.741, 0.028, 0.021, 0.027, 0.072, dim)
    component(0.743, 0.066, 0.037, 0.029, 0.011, black)
    if (this.detail) {
      for (let n = 0; n < 9; n++) {
        component(0.502 + n * 0.021, 0.009, 0.008, 0.069, 0.076, stock === dim ? black : 0x572c19)
        component(0.245 + n * 0.025, 0.064, 0.011, 0.065, 0.009, dim)
      }
      for (const j of [-1, 1]) {
        this.strap(
          offset(barrel(0.241, 0.009), 0, j * 0.034, 0),
          offset(barrel(0.372, 0.009), 0, j * 0.034, 0),
          0.009,
          steel,
        )
        this.oval(offset(barrel(0.409, 0.009), 0, j * 0.034, 0), 0.014, 0.007, 0.014, dim)
      }
    }
    if (gun === 2 || gun === 1) {
      component(0.321, 0.083, 0.093, 0.054, 0.05, black)
      this.strap(barrel(0.227, 0.112), barrel(gun === 2 ? 0.526 : 0.398, 0.112), 0.036, dim)
      this.strap(barrel(0.224, 0.112), barrel(0.261, 0.112), 0.041, black)
      if (gun === 2) this.strap(barrel(0.448, 0.112), barrel(0.53, 0.112), 0.049, black)
    }
    if (gun === 3 && !treating)
      for (const j of [-1, 1])
        this.strap(barrel(0.89), offset(barrel(0.84), 0, j * 0.128, -0.22), 0.011, dim)
  }
  private flush() {
    for (const m of this.batches) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    this.renderer.render(this.scene, this.camera)
  }
  inspect(u: Unit, leader: boolean, w: number, h: number, close: boolean, time: number) {
    if (!w || !h) return
    const el = this.renderer.domElement
    const pixel = Math.min(2, devicePixelRatio)
    if (el.width !== Math.floor(w * pixel) || el.height !== Math.floor(h * pixel))
      this.renderer.setSize(w * pixel, h * pixel, false)
    const c = this.camera,
      cy = close ? 1.36 : 0.91
    c.top = close ? 0.55 : 1.04
    c.bottom = -c.top
    c.right = (c.top * w) / h
    c.left = -c.right
    c.position.set(0.04, cy + 0.65, 6.7)
    c.lookAt(0.04, cy, 0)
    c.updateProjectionMatrix()
    this.size = 1
    this.brightness = 1.15
    this.distant = false
    this.detail = true
    this.light(0, 1, 0, 1.4)
    for (const m of this.batches) m.count = 0
    this.unit(u, { map: 0, commander: () => (leader ? u : undefined) }, false, time)
    this.flush()
  }
  render(
    b: Battle,
    cam: Camera,
    w: number,
    h: number,
    scale: number,
    gore: boolean,
    time: number,
    observer?: Unit,
  ) {
    const pixel = this.renderer instanceof SoftwareRenderer ? 1 : Math.min(devicePixelRatio, 1.65)
    if (
      this.renderer.domElement.width !== Math.floor(w * pixel) ||
      this.renderer.domElement.height !== Math.floor(h * pixel)
    )
      this.renderer.setSize(w * pixel, h * pixel, false)
    const c = this.camera
    c.left = -w / (2 * scale)
    c.right = -c.left
    c.top = h / (2 * scale)
    c.bottom = -c.top
    c.position.set(cam.x, 140, 140 + cam.y * Math.SQRT2)
    c.updateProjectionMatrix()
    this.size = figureScale(cam.zoom)
    // Lift the smallest silhouettes against shaded ground as the camera pulls back.
    this.brightness = 1.15 + 0.55 * clamp((65 - scale * this.size) / 45, 0, 1)
    this.distant = scale * this.size < 30
    this.detail = !this.distant && cam.zoom >= 4
    this.light(cam.x, 1, cam.y * Math.SQRT2, Math.max(4.5, c.top * 0.95))
    for (const m of this.batches) m.count = 0
    for (const u of b.units)
      if (
        observable(u, observer) &&
        Math.abs(u.x - cam.x) < c.right + 4 &&
        Math.abs(u.y * 0.714 - cam.y) < c.top + 7
      )
        this.unit(u, b, gore, time)
    this.flush()
  }
}
