import { altitude } from './arena'
import { swapProgress } from './feed'
import * as THREE from 'three'
import { SoftwareRenderer } from './software'
import { pose, limb, mix, offset, headPose, type Vec } from './body'
import type { Unit, Battle } from './sim'
import type { Camera } from './view'
import { clamp, weapons } from './model'
import { fabric, panel, sculptFace } from './tailoring'
import { fieldKit, printed, type Kit } from './wardrobe'

export const cameraScale = (width: number, height: number) => Math.min(0.75, 352 / width, 288 / height)
export const figureScale = (zoom: number) => clamp(2.1 - zoom * 0.075, 1.35, 1.98)
const up = new THREE.Vector3(0, 1, 0)
const color = new THREE.Color()
const fatigueBand = 0x525336,
  black = 0x191c19,
  leather = 0x3b3026
const dim = 0x272a24,
  steel = 0x484b46
// Geometry and materials are instanced across every visible character.
export class Figures {
  private renderer: THREE.WebGLRenderer | SoftwareRenderer
  private camera = new THREE.OrthographicCamera(-50, 50, 25, -25, 0.1, 500)
  private scene = new THREE.Scene()
  private material = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.05 })
  private ball = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), this.material, 4200)
  private box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.material, 4200)
  private tube = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.91, 1, 1, 10),
    this.material,
    26 * 270,
  )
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
  private shape(name: Parameters<typeof fabric>[0] | 'face', tile = 3, pattern = 0) {
    const batch = new THREE.InstancedMesh(
      name === 'face' ? new THREE.BufferGeometry() : panel(fabric(name), tile, pattern),
      name === 'face' ? this.skinMaterial : name === 'forearm' ? this.material : this.uniform,
      name === 'face' ? 1 : name === 'pack' ? 26 * 24 : 256,
    )
    this.batches.push(batch)
    return batch
  }
  private cloth(name: Parameters<typeof fabric>[0]) {
    return [this.shape(name), ...Array.from({ length: 4 }, (_, pattern) => this.shape(name, 0, pattern))]
  }
  private joints = this.cloth('joint')
  private arms = this.cloth('sleeve')
  private legs = this.cloth('trousers')
  private steelHelmet = this.shape('shell')
  private coveredHelmets = Array.from({ length: 4 }, (_, pattern) =>
    this.shape('coveredShell', 0, pattern),
  )
  private band = this.shape('band')
  private goggles = this.shape('goggles')
  private tunics = this.cloth('vest')
  private pattern = 0
  private tint = 0xffffff
  private swatch(cloth: number) {
    return printed(cloth) ? 1 + this.pattern : 0
  }
  private cap = this.shape('cap', 3)
  private peak = this.shape('peak', 3)
  private bush = this.shape('bush', 3)
  private knit = this.shape('knit', 3)
  private forearm = this.shape('forearm', 3)
  private bags = this.shape('pack', 3)
  private boots = this.shape('boot', 3)
  // A bounded set of sculpted meshes for 12 operators, two convoy crew and 14 opponents.
  // Slots are stable even when a man leaves the camera or enters from reserve.
  private faces = Array.from({ length: 28 }, () => this.shape('face'))
  private looks: { s: Unit['s']; kit: Kit }[] = []
  private sun = new THREE.DirectionalLight(0xffecd0, 2.85)
  private distant = false
  private detail = false
  private headPivot = new THREE.Vector3()
  private neck = new THREE.Quaternion()
  private headActive = false
  private headSize = 1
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
    if (this.headActive)
      o.position
        .sub(this.headPivot)
        .multiplyScalar(this.headSize)
        .applyQuaternion(this.neck)
        .add(this.headPivot)
    o.position.multiplyScalar(this.size).applyQuaternion(this.turn).add(this.base)
    o.scale.set(x * this.size, z * this.size, y * this.size)
    o.quaternion.copy(this.turn)
    if (this.headActive) {
      o.quaternion.multiply(this.neck)
      o.scale.multiplyScalar(this.headSize)
    }
    if (rotation) o.quaternion.multiply(rotation)
    o.updateMatrix()
    m.setMatrixAt(m.count, o.matrix)
    if (m.material === this.uniform && printed(c)) c = this.tint
    m.setColorAt(m.count++, color.setHex(c).multiplyScalar(this.brightness))
  }
  private oval(p: Vec, x: number, y: number, z: number, c: number) {
    this.part(this.ball, p, x, y, z, c)
  }
  private joint(p: Vec, x: number, y: number, z: number, cloth: number) {
    this.part(this.joints[this.swatch(cloth)], p, x, y, z * 2, cloth)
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
  private headgear(kit: Kit, head: Vec, face: THREE.InstancedMesh) {
    const crown = (x: number, y: number, z: number) => offset(head, x, y, z)
    const { hat, cover, skin, hair, width, height, helmetTrim } = kit
    this.part(face, head, 0.11, 0.091 * width, 0.256 * height, kit.complexion)
    this.oval(crown(-0.052, 0, 0.025), 0.089, 0.098 * width, 0.11, kit.portrait === 9 ? skin : hair)
    this.oval(crown(-0.047, 0, -0.045), 0.071, 0.082 * width, 0.066, skin)
    if (cover === 'patrol') {
      this.part(this.cap, crown(-0.009, 0, 0.114), 0.131, 0.108, 0.099, hat)
      this.part(this.peak, crown(0.12, 0, 0.085), 0.086 * kit.brim, 0.096, 0.01, hat)
      if (this.detail) {
        this.oval(crown(-0.008, 0, 0.164), 0.012, 0.012, 0.006, kit.harness)
        for (const j of [-1, 1]) {
          this.strap(crown(-0.005, 0, 0.161), crown(0.078, j * 0.063, 0.147), 0.0025, kit.harness)
          this.strap(crown(0.078, j * 0.063, 0.147), crown(0.105, j * 0.072, 0.063), 0.002, kit.harness)
          this.oval(crown(-0.015, j * 0.106, 0.105), 0.006, 0.003, 0.006, dim)
        }
      }
    } else if (cover === 'bush') {
      this.part(this.bush, crown(-0.014, 0, 0.115), 0.21 * kit.brim, 0.185 * kit.brim, 0.114, hat)
      this.strap(crown(-0.014, 0, 0.081), crown(-0.014, 0, 0.111), 0.142, 0x383d27, false, 0.128)
      if (this.detail)
        for (const j of [-1, 1]) {
          for (const x of [-0.086, -0.025, 0.036, 0.091]) {
            this.kit(
              crown(x - 0.014, j * 0.126 * Math.sqrt(1 - (x / 0.14) ** 2), 0.096),
              0.014,
              0.01,
              0.039,
              0x706a42,
            )
          }
          this.strap(crown(-0.049, j * 0.115, 0.05), crown(-0.037, j * 0.121, -0.11), 0.004, leather)
          this.strap(crown(-0.037, j * 0.121, -0.11), crown(0.016, 0, -0.17), 0.004, leather)
        }
    } else if (cover === 'knit') {
      this.part(this.knit, crown(-0.011, 0, 0.116), 0.123, 0.104, 0.118, hat)
    } else {
      const steelShell = cover === 'steel'
      const shell = steelShell ? this.steelHelmet : this.coveredHelmets[kit.pattern]
      this.part(shell, crown(-0.01, 0, 0.128), 0.155, 0.134, 0.157, hat)
      if (steelShell) this.oval(crown(-0.012, 0, 0.061), 0.159, 0.138, 0.012, 0x525739)
      if (!steelShell || helmetTrim === 'band')
        this.part(
          this.band,
          crown(-0.01, 0, 0.079),
          0.159,
          0.138,
          0.022,
          steelShell ? kit.canvas : fatigueBand,
        )
      if (helmetTrim === 'goggles') {
        this.part(this.band, crown(-0.012, 0, 0.107), 0.154, 0.134, 0.026, dim)
        this.part(this.goggles, crown(0.139, 0, 0.108), 0.023, 0.114, 0.083, black)
        this.part(this.goggles, crown(0.147, 0, 0.108), 0.018, 0.102, 0.062, 0x687167)
      }
      if (helmetTrim === 'tape') {
        for (const j of [-1, 1]) this.kit(crown(-0.165, 0.036 * j, 0.078), 0.009, 0.019, 0.018, 0xccc6a2)
      }
      if (this.detail && (helmetTrim === 'net' || helmetTrim === 'scrim')) {
        // Follow the dome with strips of folded cloth or cord.
        const point = (angle: number, t: number) =>
          crown(
            -0.01 - 0.013 * t + 0.156 * Math.cos(angle) * Math.cos(t),
            0.138 * Math.sin(angle) * Math.cos(t),
            0.09 + 0.119 * Math.sin(t),
          )
        for (let i = 0; i < 12; i++) {
          const a = ((i + kit.pattern * 0.2) * Math.PI) / 6
          for (let k = 0; k < 5; k++) {
            const t = (k * Math.PI) / 10
            if (helmetTrim === 'net') {
              this.strap(point(a, t), point(a, t + Math.PI / 10), 0.0025, kit.harness)
              this.strap(point(a, t), point(a + Math.PI / 6, t), 0.0025, kit.harness)
            } else if ((i * 3 + k + kit.pattern) % 4 === 0)
              this.strap(point(a, t), point(a + 0.16, t + 0.38), 0.011, i % 2 ? kit.canvas : kit.harness)
          }
        }
      }
      for (const j of [-1, 1]) {
        this.strap(crown(0.045, j * 0.126, 0.059), crown(0.014, j * 0.093, -0.055), 0.008, kit.harness)
        this.strap(crown(0.014, j * 0.093, -0.055), crown(0.063, j * 0.036, -0.117), 0.009, kit.harness)
      }
    }
    if (this.distant) return
    if (kit.eyewear) this.strap(crown(0.116, -0.014, 0.02), crown(0.116, 0.014, 0.02), 0.0025, steel)
    for (const j of [-1, 1]) {
      if (kit.portrait !== 9) {
        this.oval(crown(-0.019, j * 0.073 * width, 0.047), 0.068, 0.026, 0.053, hair)
        this.oval(
          crown(0.013, j * 0.088 * width, 0.044 - kit.sideburn),
          0.016,
          0.009,
          kit.sideburn,
          hair,
        )
      }
      this.oval(crown(-0.024, j * 0.094 * width, -0.011), 0.03, 0.018, 0.038, skin)
      this.oval(crown(-0.023, j * 0.106 * width, -0.008), 0.016, 0.005, 0.024, (skin >> 1) & 0x7f7f7f)
      if (kit.beard)
        this.strap(
          crown(0.005, j * 0.077 * width, -0.067),
          crown(0.063, j * 0.027, -0.119),
          0.018,
          hair,
          true,
        )
      if (kit.eyewear) {
        const rim = (t: number) =>
          crown(
            0.111 + 0.007 * Math.cos(t),
            j * width * (0.044 - 0.034 * Math.cos(t)),
            0.015 + 0.025 * Math.sin(t),
          )
        for (let i = 0; i < 12; i++)
          this.strap(rim((i * Math.PI) / 6), rim(((i + 1) * Math.PI) / 6), 0.0024, dim)
        this.strap(rim(Math.PI), crown(-0.023, j * 0.096 * width, 0.024), 0.0027, dim)
      }
    }
  }
  private unit(
    u: Unit,
    b: Pick<Battle, 'map' | 'commander' | 'environment'>,
    gore: boolean,
    time: number,
  ) {
    const { hip, head, shoulders, limbs, barrel, angle, fall } = pose(u, time)
    this.turn.setFromAxisAngle(up, -angle)
    this.base.set(
      u.x,
      (altitude(b.environment ?? b.map, u) * Math.SQRT2 * 5) / 7,
      (u.y * Math.SQRT2 * 5) / 7,
    )
    const equipment = u.s.equipment
    const slot = u.slot + (u.side ? 14 : 0)
    const face = this.faces[slot]
    if (this.looks[slot]?.s !== u.s) {
      const uniform = fieldKit(u.s, u.side)
      const kit: Kit = equipment?.helmet ? { ...uniform, cover: 'steel', hat: 0x80805a } : uniform
      this.looks[slot] = { s: u.s, kit }
      face.geometry.dispose()
      face.geometry = sculptFace(kit)
    }
    const { kit } = this.looks[slot]
    const { shirt, trousers, harness, canvas, rolled, skin, frame, vest } = kit
    this.pattern = kit.pattern
    this.tint = kit.tint
    const tunic = this.tunics[this.swatch(shirt)]
    const jacket = this.arms[this.swatch(shirt)]
    const pants = this.legs[this.swatch(trousers)]
    const soviet = kit.force === 'USSR'
    const radio = equipment?.radio ?? b.commander(u.side) === u
    const armored = u.s.plates
    const front = armored ? 0.167 : 0.14
    // Rotate the equipment with the spine, including when prone and falling.
    const spine = this.delta
      .set(shoulders[0] - hip[0], shoulders[2] - hip[2], shoulders[1] - hip[1])
      .normalize()
    const pitch = Math.atan2(spine.x, spine.y)
    const normal = [Math.cos(pitch), 0, -Math.sin(pitch)]
    const body = (along: number, fwd: number, side = 0) =>
      offset(mix(hip, shoulders, along), normal[0] * fwd, side * frame, normal[2] * fwd)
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
    // The shirt and flak vest have separate shapes. All load-bearing gear rides
    // on a waist belt, with a pair of shoulder braces over the outer layer.
    this.fitted(tunic, body(1.083, 0), body(0.026, 0), 0.139, 0.198 * frame, shirt)
    this.joint(hip, 0.132, 0.169 * frame, 0.113, trousers)
    if (armored) {
      this.fitted(this.tunics[0], body(1.059, 0), body(0.137, 0), 0.168, 0.209 * frame, vest)
      this.fitted(this.tunics[0], body(1.178, 0.022), body(0.988, 0), 0.121, 0.137, 0x949669)
    }
    this.strap(body(0.94, 0), head, 0.079, skin)
    if (!armored) {
      this.fitted(tunic, body(1.162, -0.006), body(1.008, 0), 0.092, 0.118, shirt)
    }
    this.strap(body(0.065, 0), body(0.192, 0), 0.165, harness, false, 0.203 * frame)
    if (kit.scarf) {
      this.fitted(this.tunics[0], body(1.196, 0.012), body(1.049, 0), 0.128, 0.148, kit.scarfColor)
      for (const j of [-1, 1])
        this.strap(body(1.126, 0.048, j * 0.112), body(1.028, 0.14, 0.017), 0.029, kit.scarfColor)
    }
    if (equipment?.pack !== false && kit.pack === 'roll' && !radio) {
      this.strap(body(0.447, -0.214, -0.177), body(0.447, -0.214, 0.177), 0.069, kit.scarfColor)
      for (const j of [-1, 1])
        this.strap(body(0.447, -0.214, 0.097 * j), body(0.447, -0.214, 0.119 * j), 0.075, harness)
    } else if (equipment?.pack !== false && kit.pack === 'side') {
      pouch(0.078, -0.049, 0.209, 0.088, 0.053, 0.193, canvas)
      pouch(0.18, -0.048, 0.223, 0.091, 0.055, 0.068, harness)
    }
    if (this.distant) {
      // Keep the same headwear, sleeve length and low belt line at map scale.
      this.headgear(kit, head, face)
      if (equipment?.pack !== false)
        this.fitted(this.bags, body(0.34, -0.18), body(-0.04, -0.18), 0.078, 0.14, canvas)
      for (const l of limbs) {
        this.strap(body(1.055, 0, l.j * 0.124), body(0.18, front, l.j * 0.089), 0.033, harness)
        this.fitted(pants, l.thigh, l.knee, 0.105 * frame, 0.099 * frame, trousers)
        this.fitted(jacket, l.shoulder, l.elbow, 0.091 * frame, 0.087 * frame, shirt)
        if (!gore || u.lost !== limb(l.j, 'leg')) {
          this.fitted(pants, l.knee, l.boot, 0.082, 0.082, trousers)
          this.oval(offset(l.boot, 0.05, 0, -0.016), 0.142, 0.082, 0.081, leather)
        }
        if (!gore || u.lost !== limb(l.j, 'arm'))
          this.strap(l.elbow, l.hand, 0.066, rolled ? skin : printed(shirt) ? 0x52523a : shirt)
      }
      this.strap(barrel(0), barrel(0.67), 0.06, black)
      this.strap(barrel(0.63), barrel(weapons[u.s.gun].length), 0.027, black)
      return
    }
    this.fitted(pants, body(0.12, 0), body(-0.14, 0), 0.14, 0.177 * frame, trousers)
    // Approximate the fabric swatch on untextured seams.
    const collar = printed(shirt) ? 0x484831 : (shirt >> 1) & 0x7f7f7f
    this.strap(body(0.19, front), body(0.96, front), 0.006, armored ? harness : collar)
    this.kit(body(0.128, 0.164), 0.023, 0.084, 0.048, soviet ? 0xb79651 : steel)
    this.kit(body(0.128, 0.178), 0.01, 0.045, 0.026, dim)
    if (!armored) {
      this.oval(body(1.035, 0.065), 0.054, 0.061, 0.062, skin)
      for (const j of [-1, 1]) {
        this.strap(body(1.128, -0.056, j * 0.074), body(1.119, 0.084, j * 0.081), 0.025, collar)
        this.fitted(
          this.bags,
          body(1.145, 0.081, j * 0.079),
          body(0.93, 0.145, j * 0.051),
          0.018,
          0.042,
          shirt,
        )
        pouch(0.646, 0.127, j * 0.078, 0.013, 0.056, 0.125, shirt)
        pouch(0.731, 0.141, j * 0.078, 0.011, 0.057, 0.034, shirt)
      }
      if (this.detail)
        for (const n of [0.38, 0.55, 0.72, 0.89]) this.oval(body(n, 0.146), 0.005, 0.009, 0.009, leather)
    }
    // Low canvas field pack, flap, blanket straps and offset canteen.
    if (equipment?.pack !== false) {
      pouch(0.135, -0.192, 0, 0.081, 0.131, 0.205, canvas)
      pouch(0.262, -0.214, 0, 0.072, 0.137, 0.089, canvas)
      for (const j of [-1, 1]) {
        this.strap(body(0.322, -0.273, j * 0.076), body(-0.047, -0.259, j * 0.076), 0.011, harness)
        this.kit(body(0.094, -0.278, j * 0.076), 0.016, 0.032, 0.022, steel)
      }
    }
    this.strap(body(0.25, -0.124, -0.179), body(0.343, -0.124, -0.179), 0.029, dim)
    pouch(0.115, -0.124, -0.179, 0.067, 0.056, 0.171, canvas)
    this.strap(body(0.21, -0.124, -0.18), body(0.252, -0.124, -0.18), 0.07, harness, false, 0.063)
    for (const j of [-1, 1]) {
      // Broad canvas suspenders follow the shoulders, then split at the belt.
      const top = body(1.089, -0.014, j * 0.123)
      const chest = body(0.86, front + 0.004, j * 0.113)
      const back = body(0.83, -front - 0.003, j * 0.111)
      const frontFold = body(1.066, front * 0.74, j * 0.123)
      const backFold = body(1.073, -front * 0.69, j * 0.125)
      if (soviet && !armored) {
        this.strap(body(1.096, 0, j * 0.105), body(1.076, 0, j * 0.213), 0.026, canvas)
        this.oval(body(1.135, 0, j * 0.146), 0.009, 0.009, 0.006, 0xa29062)
      }
      const shoulderWidth = kit.force === 'USA' ? 0.04 : soviet ? 0.02 : 0.031
      this.strap(top, frontFold, 0.021, harness, false, shoulderWidth)
      this.strap(top, backFold, 0.021, harness, false, shoulderWidth)
      this.strap(frontFold, chest, 0.02, harness, false, 0.03)
      this.strap(backFold, back, 0.02, harness, false, 0.03)
      this.strap(chest, body(0.162, front - 0.01, j * 0.089), 0.019, harness, false, 0.024)
      this.strap(back, body(0.197, -front, j * 0.066), 0.019, harness, false, 0.024)
      if (this.detail) {
        this.kit(body(0.698, front + 0.017, j * 0.105), 0.017, 0.052, 0.03, steel)
        this.kit(body(0.698, front + 0.026, j * 0.105), 0.01, 0.031, 0.017, black)
      }
      // The Soviet belt carries a shorter utility pouch opposite the magazine bag.
      if (soviet && j < 0) {
        pouch(0.127, front + 0.011, -0.141, 0.049, 0.068, 0.125, canvas)
        pouch(0.191, front + 0.019, -0.141, 0.051, 0.07, 0.058, canvas)
        this.strap(body(0.21, front + 0.069, -0.141), body(0.103, front + 0.067, -0.141), 0.011, leather)
        continue
      }
      const x = front + 0.015
      const y = j * 0.127
      pouch(0.212, x, y, 0.056, 0.07, 0.197, canvas)
      pouch(0.341, x + 0.008, y, 0.059, 0.073, 0.073, canvas)
      this.strap(body(0.345, x + 0.065, y), body(0.146, x + 0.054, y), 0.011, harness)
      this.kit(body(0.201, x + 0.065, y), 0.012, 0.031, 0.021, steel)
    }
    this.strap(body(0.795, -front - 0.013, -0.11), body(0.795, -front - 0.013, 0.11), 0.018, harness)
    if (radio) {
      // A box radio with a whip aerial and a wired shoulder handset.
      const x = -front - 0.04
      pouch(0.536, x, 0.121, 0.064, 0.067, 0.266, 0x747457)
      this.strap(body(0.735, x, 0.147), body(1.725, x - 0.066, 0.143), 0.006, black)
      this.strap(body(0.762, x, 0.147), body(0.895, x - 0.01, 0.147), 0.013, dim)
      this.strap(body(0.794, x, 0.083), body(1.107, -0.012, 0.129), 0.008, black)
      this.strap(body(1.107, -0.012, 0.129), body(0.942, front, 0.117), 0.008, black)
      this.strap(body(0.974, front + 0.006, 0.128), body(0.719, front + 0.036, 0.13), 0.021, dim)
      for (const n of [0.741, 0.947])
        this.oval(body(n, front + 0.026, 0.132), 0.028, 0.034, 0.031, black)
    } else {
      pouch(0.128, -0.118, 0.181, 0.057, 0.048, 0.121, canvas)
    }
    this.headActive = true
    this.headPivot.set(head[0], head[2], head[1])
    const treating = u.aid?.started
    const { scan, tilt, size } = headPose(u, time)
    this.headSize = size
    this.neck.setFromEuler(
      new THREE.Euler(fall * 0.46, -scan, tilt + fall * (u.stance === 'Prone' ? -0.59 : 0.86), 'YXZ'),
    )
    this.headgear(kit, head, face)
    this.headActive = false
    if (gore) {
      for (const w of u.wounds) {
        if (w.blunt || w.limb) continue
        const h = w.part === 'abdomen' ? 0.22 : 0.704
        const c = w.dressed ? 0xbca591 : 0x65150c
        if (w.part === 'head') this.oval(offset(head, 0.069, 0.052, 0.037), 0.067, 0.071, 0.065, c)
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
      this.fitted(pants, thigh, knee, 0.105 * frame, 0.099 * frame, trousers)
      const outer = (t: number) => offset(mix(thigh, knee, t), 0, j * 0.089 * frame, 0)
      const cargo = printed(trousers) ? 0x98956b : trousers
      this.fitted(this.bags, outer(0.31), outer(0.675), 0.076, 0.029, cargo)
      this.fitted(this.bags, outer(0.301), outer(0.41), 0.08, 0.036, cargo)
      this.joint(knee, 0.089, 0.087, 0.092, trousers)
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
          this.fitted(pants, start, mix(start, end, 0.765), 0.086, 0.081, trousers)
          this.strap(mix(start, end, 0.64), end, 0.074, leather)
          this.strap(mix(start, end, 0.61), mix(start, end, 0.66), 0.079, dim)
          this.part(
            this.boots,
            offset(end, 0.049, 0, 0.003),
            0.153,
            0.065,
            0.163,
            kit.force === 'PMC' ? 0x867262 : 0x414240,
          )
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
          if (rolled) {
            this.fitted(this.forearm, start, end, 0.057, 0.055, skin)
            if (j < 0 && kit.watch) {
              const wrist = mix(start, end, 0.824)
              this.strap(mix(start, end, 0.785), mix(start, end, 0.864), 0.048, leather)
              this.oval(offset(wrist, 0, -0.043, 0.006), 0.025, 0.009, 0.023, steel)
              this.oval(offset(wrist, 0, -0.049, 0.006), 0.019, 0.006, 0.018, black)
            }
          } else {
            this.fitted(jacket, start, mix(start, end, 0.885), 0.068, 0.067, shirt)
            this.strap(mix(start, end, 0.844), mix(start, end, 0.947), 0.055, collar)
          }
          this.strap(mix(start, end, 0.87), end, 0.041, skin)
          this.oval(end, 0.053, 0.043, 0.049, skin)
          this.oval(offset(end, -0.013, j * 0.012, 0.027), 0.043, 0.038, 0.031, skin)
          if (this.detail)
            for (let k = -1; k <= 2; k++)
              this.oval(offset(end, k * 0.019, -j * 0.026, -0.011), 0.009, 0.034, 0.034, skin)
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
      this.joint(shoulder, 0.084, 0.083, 0.072, shirt)
      this.fitted(
        jacket,
        offset(shoulder, 0, 0, 0.027),
        mix(shoulder, elbow, rolled ? 0.711 : 1),
        0.091 * frame,
        0.087 * frame,
        shirt,
      )
      if (rolled) {
        this.strap(mix(shoulder, elbow, 0.62), elbow, 0.061, skin)
        this.fitted(
          jacket,
          mix(shoulder, elbow, 0.566),
          mix(shoulder, elbow, 0.796),
          0.095 * frame,
          0.093 * frame,
          shirt,
        )
        this.strap(mix(shoulder, elbow, 0.695), mix(shoulder, elbow, 0.728), 0.096 * frame, collar)
      }
      if (rolled) this.oval(elbow, 0.061, 0.06, 0.061, skin)
      else this.joint(elbow, 0.074, 0.073, 0.074, shirt)
      lower('arm', elbow, hand)
    }
    if (equipment && !equipment.serial) return
    const gun = u.s.gun
    const stock = gun === 1 ? dim : gun === 2 ? 0x704023 : 0xa35e2c
    const length = weapons[gun].length
    if (treating || u.drag?.linked || u.human.surrendered || u.human.response?.kind === 'Frozen')
      this.strap(offset(shoulders, -0.13, 0.102, 0.02), barrel(0.4), 0.016, harness)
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
      if (!treating) {
        // Let the sling hang under gravity and take up slack close to the ground.
        const heel = barrel(0.065, -0.065)
        const swivel = barrel(0.672, -0.026)
        const slack = clamp(Math.min(heel[2], swivel[2]) - 0.052, 0, 0.288)
        const swing = Math.sin(u.travel * 4.33) * slack * 0.115
        let last = heel
        for (let i = 1; i <= 10; i++) {
          const t = i / 10
          const bend = 4 * t * (1 - t)
          const point = offset(mix(heel, swivel, t), 0, bend * (swing - 0.064), -bend * slack)
          this.strap(last, point, 0.011, harness)
          last = point
        }
      }
      if (gun === 1)
        for (let n = 0; n < 8; n++) component(0.513 + n * 0.021, 0.005, 0.008, 0.071, 0.079, black)
      if (gun === 0 || gun === 3) {
        component(0.59, 0.048, 0.166, 0.048, 0.031, 0x804223)
        this.strap(barrel(0.71, 0.034), barrel(0.59, 0.043), 0.016, steel)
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
    if (equipment?.brake) this.strap(barrel(length - 0.03), barrel(length + 0.07), 0.038, steel)
    if (gun === 1) {
      // Fixed carry handle and front sight on the carbine.
      component(0.267, 0.085, 0.029, 0.039, 0.062, dim)
      component(0.404, 0.085, 0.022, 0.035, 0.058, dim)
      component(0.336, 0.116, 0.176, 0.044, 0.022, black)
      this.strap(barrel(0.678, 0.016), barrel(0.74, 0.093), 0.009, dim)
      component(0.741, 0.068, 0.013, 0.024, 0.079, dim)
    }
    if (equipment?.optic ?? gun === 2) {
      component(0.321, 0.083, 0.093, 0.054, 0.05, black)
      this.strap(barrel(0.227, 0.112), barrel(0.526, 0.112), 0.036, dim)
      this.strap(barrel(0.224, 0.112), barrel(0.261, 0.112), 0.041, black)
      this.strap(barrel(0.448, 0.112), barrel(0.53, 0.112), 0.049, black)
    }
    if (gun === 3 && !treating)
      for (const j of [-1, 1])
        this.strap(barrel(0.89), offset(barrel(0.84), 0, j * 0.128, -0.22), 0.011, dim)
  }
  private flush() {
    for (const m of this.batches) {
      m.visible = m.count > 0
      if (!m.visible) continue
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
    shown: Unit[],
  ) {
    const pixel = cameraScale(w, h)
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
    const brightness = 1.15 + 0.55 * clamp((65 - scale * this.size) / 45, 0, 1)
    this.distant = scale * this.size < 30
    this.detail = !this.distant && cam.zoom >= 4
    this.light(cam.x, 1, cam.y * Math.SQRT2, Math.max(4.5, c.top * 0.95))
    for (const m of this.batches) m.count = 0
    for (const u of shown)
      if (
        Math.abs(u.x - cam.x) < c.right + 4 &&
        Math.abs((u.y - altitude(b.terrain, u)) * 0.714 - cam.y) < c.top + 7
      ) {
        // The grip and casualty must stay in contact even at map zoom.
        const normal = this.size
        if (u.drag?.linked || u.draggedBy?.drag?.linked) this.size = 1
        const light = b.environment?.illumination(u, time, b.units) ?? 1
        this.brightness = brightness * (0.32 + 0.68 * light)
        this.unit(u, b, gore, time)
        this.size = normal
      }
    this.flush()
  }
}
