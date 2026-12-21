import * as THREE from 'three'
import { pose, limb, mix, offset, type Vec } from './body'
import type { Unit, Battle } from './sim'
import type { Camera } from './view'
import { elevation } from './arena'
import { clamp } from './model'

export const figureScale = (zoom: number) => clamp(2.1 - zoom * 0.075, 1.35, 1.98)
const up = new THREE.Vector3(0, 1, 0)
const color = new THREE.Color()
const olive = 0x54573e,
  slate = 0x55514a,
  webbing = 0x413e2c,
  black = 0x191c19,
  leather = 0x3b3026
const dim = 0x272a24,
  steel = 0x484b46
const flesh = [
  0xb47e5c, 0xc99b79, 0x714733, 0xc68d6c, 0xc6a180, 0xc6a389, 0xb78a61, 0xcc9567, 0x91603f, 0x71462e,
  0xd2a778, 0xaa7951, 0xc99674, 0x75442b, 0xc98a64, 0xc5967b,
]

// All figures share the same three instance buffers. There is no draw call per joint.
export class Figures {
  private renderer: THREE.WebGLRenderer
  private camera = new THREE.OrthographicCamera(-50, 50, 25, -25, 0.1, 500)
  private scene = new THREE.Scene()
  private material = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.05 })
  private ball = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), this.material, 4200)
  private box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.material, 4200)
  private tube = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.91, 1, 1, 10), this.material, 4200)
  private batches = [this.box, this.ball, this.tube]
  private object = new THREE.Object3D()
  private base = new THREE.Vector3()
  private turn = new THREE.Quaternion()
  private spin = new THREE.Quaternion()
  private delta = new THREE.Vector3()
  private size = 1
  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
    this.renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
    this.renderer.setClearColor(0, 0)
    this.camera.position.set(0, 140, 140)
    this.camera.lookAt(0, 0, 0)
    const sun = new THREE.DirectionalLight(0xffecd0, 3.1)
    sun.position.set(8, 10, 3)
    const rim = new THREE.DirectionalLight(0xffe2ad, 1.35)
    rim.position.set(-4, 3, -8)
    this.scene.add(new THREE.HemisphereLight(0xeaeffa, 0x785f42, 1.64), sun, rim)
    for (const m of this.batches) {
      m.frustumCulled = false
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      this.scene.add(m)
    }
    // Small variation in cloth and painted surfaces keeps highlights from looking plastic.
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 modelSpace;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n modelSpace=position;',
        )
      shader.fragmentShader =
        'varying vec3 modelSpace;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
 #include <color_fragment>
 float grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);
 float mottling=sin(modelSpace.y*12.+3.*sin(modelSpace.x*7.))+cos(modelSpace.z*13.+modelSpace.x*5.+sin(modelSpace.y*17.)*1.5);
 float cloth=step(.035,diffuseColor.g)*step(.012,diffuseColor.g-diffuseColor.b);
 diffuseColor.rgb*=.85+.28*grain;
 diffuseColor.rgb*=mix(1.,.61+.27*step(-.5,mottling)+.47*step(.74,mottling),cloth);
 `,
        )
    }
  }
  dispose() {
    for (const m of this.batches) {
      m.geometry.dispose()
      m.dispose()
    }
    this.material.dispose()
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
    const o = this.object
    o.position.set(p[0], p[2], p[1]).multiplyScalar(this.size).applyQuaternion(this.turn).add(this.base)
    o.scale.set(x * this.size, z * this.size, y * this.size)
    o.quaternion.copy(this.turn)
    if (rotation) o.quaternion.multiply(rotation)
    o.updateMatrix()
    m.setMatrixAt(m.count, o.matrix)
    m.setColorAt(m.count++, color.setHex(c))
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
  private unit(u: Unit, b: Battle, gore: boolean, time: number) {
    const { hip, head, shoulders, limbs, barrel, fall, angle } = pose(u, time)
    const prone = u.stance === 'Prone' || fall > 0.6
    this.turn.setFromAxisAngle(up, -angle)
    this.base.set(u.x, (elevation(b.map, u.x, u.y) * Math.SQRT2 * 5) / 7, (u.y * Math.SQRT2 * 5) / 7)
    const skin = flesh[u.s.face]
    const cloth = u.side ? 0x79634b : olive,
      jacket = u.side ? 0x725846 : 0x606745
    const pants = u.side ? slate : 0x55583a
    const vest = u.s.plates ? 0x313531 : u.side ? 0x514034 : 0x48492e
    const trim = u.side ? 0xb78459 : 0x888461
    const tape = u.side ? 0xb83723 : 0xcda039
    const hurt = gore && u.injury
    const middle = mix(hip, shoulders, 0.52)
    this.strap(hip, shoulders, 0.205, jacket, true, 0.254)
    this.strap(mix(hip, shoulders, 0.23), shoulders, 0.211, vest, false, 0.249)
    this.oval(hip, 0.18, 0.232, 0.135, pants)
    this.strap(hip, mix(hip, shoulders, 0.13), 0.197, leather, false, 0.248)
    const back = (pos: Vec, dist: number) => offset(pos, prone ? 0 : -dist, 0, prone ? dist : 0)
    const front = back(middle, -0.194)
    this.oval(back(middle, 0.214), 0.127, 0.192, 0.237, webbing)
    this.oval(back(middle, 0.239), 0.115, 0.181, 0.207, vest)
    this.oval(back(middle, 0.322), 0.069, 0.139, 0.13, cloth)
    for (const dz of [-0.089, -0.039, 0.011, 0.061]) {
      this.strap(
        offset(back(middle, 0.382), 0, -0.105, dz),
        offset(back(middle, 0.382), 0, 0.105, dz),
        0.012,
        webbing,
      )
    }
    for (const j of [-1, 1]) {
      const top = offset(shoulders, 0, j * 0.145, 0.036)
      this.strap(top, offset(front, 0, j * 0.149, -0.021), 0.027, trim)
      this.strap(top, offset(back(middle, 0.255), 0, j * 0.143, 0.08), 0.021, webbing)
      this.kit(offset(hip, 0, j * 0.234, 0.03), 0.14, 0.085, 0.115, vest)
      this.kit(offset(hip, 0, j * 0.242, 0.074), 0.155, 0.091, 0.041, cloth)
    }
    for (let i = -1; i <= 1; i++) {
      const pouch = offset(front, 0.016, i * 0.106, -0.067)
      this.kit(pouch, 0.097, 0.093, 0.164, webbing)
      this.kit(offset(pouch, 0.007, 0, 0.057), 0.108, 0.097, 0.052, trim)
    }
    if (u.s.plates) this.kit(offset(front, 0.029, 0, 0.085), 0.024, 0.238, 0.097, dim)
    if (b.commander(u.side) === u) {
      this.strap(
        offset(shoulders, -0.205, 0.18, -0.135),
        offset(shoulders, -0.24, 0.175, 0.356),
        0.008,
        black,
      )
      this.kit(offset(shoulders, -0.212, 0.16, -0.104), 0.081, 0.087, 0.153, black)
    }
    this.strap(shoulders, head, 0.089, dim)
    this.oval(head, 0.123, 0.113, 0.15, u.side ? dim : skin)
    this.oval(offset(head, 0.062, 0, -0.04), 0.085, 0.095, 0.098, u.side ? dim : skin)
    this.oval(offset(head, 0.13, 0, -0.023), 0.034, 0.027, 0.03, u.side ? cloth : skin)
    this.oval(offset(head, 0.085, 0, -0.092), 0.061, 0.085, 0.055, u.side ? dim : 0x513e2e)
    this.oval(offset(head, -0.018, 0, 0.091), 0.161, 0.155, 0.12, cloth)
    this.oval(offset(head, 0.013, 0, 0.053), 0.179, 0.159, 0.041, dim)
    this.oval(offset(head, 0, 0, 0.067), 0.167, 0.161, 0.04, trim)
    this.oval(offset(head, 0.138, 0, 0.01), 0.027, 0.123, 0.045, 0x131b1c)
    this.oval(offset(head, 0.156, 0, 0.024), 0.009, 0.091, 0.009, 0x7c8782)
    for (const j of [-1, 1]) {
      this.oval(offset(head, 0, j * 0.123, -0.012), 0.066, 0.038, 0.081, webbing)
      this.oval(offset(head, -0.011, j * 0.145, -0.014), 0.046, 0.023, 0.056, black)
      this.strap(
        offset(head, 0.01, j * 0.125, -0.03),
        offset(head, 0.097, j * 0.057, -0.123),
        0.012,
        webbing,
      )
      this.strap(
        offset(head, -0.052, j * 0.15, 0.056),
        offset(head, -0.057, j * 0.044, 0.198),
        0.015,
        webbing,
      )
    }
    this.kit(offset(head, 0.134, 0, 0.106), 0.04, 0.079, 0.066, dim)
    if (hurt) {
      const spot = u.injury === 'head' ? head : u.injury === 'abdomen' ? hip : middle
      if (!['leg', 'arm'].includes(u.injury!))
        this.oval(offset(spot, 0.12, 0, 0.056), 0.115, 0.145, 0.105, 0x6a1711)
    }
    for (const l of limbs) {
      const { j, thigh, knee, boot, shoulder, elbow, hand } = l
      this.strap(thigh, knee, 0.124, pants, true, 0.119)
      this.strap(mix(thigh, knee, 0.5), mix(thigh, knee, 0.58), 0.124, webbing)
      this.oval(offset(mix(thigh, knee, 0.51), 0, j * 0.091, 0), 0.084, 0.045, 0.094, cloth)
      this.oval(knee, 0.109, 0.102, 0.114, pants)
      this.oval(offset(knee, 0.068, 0, 0), 0.075, 0.092, 0.095, dim)
      const lower = (kind: 'arm' | 'leg', start: Vec, end: Vec) => {
        const name = limb(j, kind)
        const lost = u.lost === name && gore
        if (lost) {
          this.oval(start, 0.108, 0.1, 0.084, 0x771e16)
          const age = time - u.woundTime
          const t = clamp(age / 0.62, 0, 1)
          start = offset([0, 0, 0.1], -t * 0.67, j * (0.18 + t * 0.95), 2.15 * t * (1 - t))
          end = offset(start, Math.cos(t * 7) * 0.39, Math.sin(t * 7) * 0.33, 0)
          this.oval(start, 0.091, 0.092, 0.078, 0x65140f)
        }
        if (kind === 'leg') {
          this.strap(start, end, 0.096, pants, true)
          this.strap(mix(start, end, 0.63), end, 0.092, leather)
          this.oval(offset(end, 0.054, 0, -0.019), 0.156, 0.088, 0.083, leather)
          this.oval(offset(end, 0.055, 0, -0.063), 0.16, 0.09, 0.035, dim)
          for (let i = 1; i < 5; i++)
            this.strap(
              offset(end, i * 0.024, -0.048, 0.074),
              offset(end, i * 0.024, 0.048, 0.07),
              0.007,
              webbing,
            )
        } else {
          this.strap(start, end, 0.079, cloth, true)
          this.strap(mix(start, end, 0.63), end, 0.068, skin)
          this.oval(end, 0.082, 0.067, 0.067, dim)
        }
        if (gore && u.injuries.includes(name))
          this.strap(start, mix(start, end, 0.5), kind === 'leg' ? 0.109 : 0.091, 0x741409, true)
      }
      lower('leg', knee, boot)
      this.oval(shoulder, 0.126, 0.109, 0.114, jacket)
      this.strap(shoulder, elbow, 0.1, jacket, true)
      this.strap(mix(shoulder, elbow, 0.23), mix(shoulder, elbow, 0.4), 0.107, tape)
      this.oval(elbow, 0.086, 0.084, 0.086, webbing)
      lower('arm', elbow, hand)
    }
    const gun = u.s.gun
    const stock = gun === 0 || gun === 3 ? 0x754521 : dim
    const length = [0.98, 0.86, 1.15, 1.19][gun]
    this.strap(barrel(0), barrel(0.28), 0.054, stock, false, 0.039)
    this.strap(barrel(0.225), barrel(0.485), 0.056, black, false, 0.042)
    this.strap(barrel(0.23, 0.046), barrel(0.57, 0.046), 0.013, steel)
    this.strap(barrel(0.271), barrel(0.237, -0.154), 0.031, black)
    this.strap(barrel(0.388, 0), barrel(0.407, -0.135), 0.043, steel)
    this.strap(barrel(0.407, -0.135), barrel(0.452, gun === 3 ? -0.266 : -0.206), 0.042, dim)
    this.strap(barrel(0.465), barrel(0.702), 0.043, stock)
    this.strap(barrel(0.69), barrel(length), 0.019, black)
    this.strap(barrel(length - 0.076), barrel(length), 0.029, dim)
    this.strap(barrel(0.74), barrel(0.74, 0.07), 0.012, dim)
    if (gun === 2 || gun === 1) {
      this.strap(barrel(0.34), barrel(0.34, 0.107), 0.025, black)
      this.strap(barrel(0.23, 0.102), barrel(gun === 2 ? 0.512 : 0.395, 0.102), 0.037, dim)
    }
    if (gun === 3)
      for (const j of [-1, 1])
        this.strap(barrel(0.89), offset(barrel(0.84), 0, j * 0.128, -0.22), 0.011, dim)
  }
  render(b: Battle, cam: Camera, w: number, h: number, scale: number, gore: boolean, time: number) {
    const pixel = Math.min(devicePixelRatio, 1.65)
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
    for (const m of this.batches) m.count = 0
    for (const u of b.units)
      if (!u.reserve && Math.abs(u.x - cam.x) < c.right + 4 && Math.abs(u.y * 0.714 - cam.y) < c.top + 7)
        this.unit(u, b, gore, time)
    for (const m of this.batches) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    this.renderer.render(this.scene, c)
  }
}
