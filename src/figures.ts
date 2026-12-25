import { LensPass } from './lensPass'
import { directSun, SunMap } from './daylight'
import type { FieldLens } from './fieldLens'
import { airAt, fieldLights, lightLimit, orbitRange } from './fieldLight'
import { canopyLight } from './canopy'
import { wetness } from './precipitation'
import { dressingSite, rollHand } from './aidMotion'
import { mainWound, smooth, wrapping } from './rescue'
import type { Wound } from './care'
import { eyeWound, limbWound, skull, stump, torsoWounds } from './injuryArt'
import { flightAt, injuryEffect, releases, type Remnant } from './trauma'
import { gesture } from './signals'
import { OrbitScene } from './orbitScene'
import type { FloorView } from './floors'
import { flex, sling } from './webbing'
import { Cloth } from './cloth'
import { altitude } from './arena'
import * as THREE from 'three'
import { SoftwareRenderer } from './software'
import { displayPose } from './playbackPose'
import { localFloor } from './animation'
import { boltTravel, carriedMagazine, charging } from './weaponMotion'
import { feltAge, missing, limb, mix, offset, headPose, type Vec } from './body'
import { shownMissing } from './lasting'
import type { Unit, Battle } from './sim'
import type { Camera } from './camera'
import { weaponFamily, weaponStock, clamp, weapons } from './model'
import { fabric, panel, sculptFace } from './tailoring'
import { wornKit, oldSkin, printed, type Kit } from './wardrobe'

// The field monitor has a fixed signal resolution, even on high-DPI desktops.
export const cameraScale = (width: number, height: number) => Math.min(0.75, 352 / width, 288 / height)
// Below the old overview, on the wide surveyed fields, people keep growing a
// little so that they never shrink to specks.
export const figureScale = (zoom: number) =>
  zoom < 1 ? Math.min(2.8, 1.98 + (1 - zoom) * 1.37) : clamp(2.1 - zoom * 0.11, 1, 1.98)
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
  private ball = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), this.material, 7200)
  private box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.material, 7200)
  private tube = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.91, 1, 1, 10), this.material, 7200)
  private batches: THREE.InstancedMesh[] = [this.box, this.ball, this.tube]
  private uniform = new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true })
  private skinMaterial = new THREE.MeshStandardMaterial({ roughness: 0.82, vertexColors: true })
  readonly images = new THREE.LoadingManager()
  private textiles = new THREE.TextureLoader(this.images).load('/art/fabric.webp', (texture) => {
    this.uniform.map = texture
    this.uniform.bumpMap = texture
    this.uniform.bumpScale = 0.008
    this.uniform.needsUpdate = true
  })
  private portraits = new THREE.TextureLoader(this.images).load('/art/faces.webp', (texture) => {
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
  private sources = Array.from({ length: lightLimit }, () => new THREE.PointLight(0xffffff, 0, 4))
  private air = new THREE.Fog(0xffffff)
  private rim = new THREE.DirectionalLight(0xffe2ad, 1.13)
  private sky = new THREE.HemisphereLight(0xeaeffa, 0x958569, 2.15)
  private sun = new THREE.DirectionalLight(0xffecd0, 2.85)
  private orbit?: OrbitScene
  private daylight?: SunMap
  private lensPass?: LensPass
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
  private fabricLight = 1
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
      texture.anisotropy = 8
    }
    const sun = this.sun
    sun.shadow.mapSize.set(1024, 1024)
    Object.assign(sun.shadow.camera, { left: -5, right: 5, bottom: -5, top: 5, near: 1, far: 42 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias = 0.012
    sun.shadow.bias = -0.00013
    this.scene.add(sun.target, ...this.sources)
    sun.position.set(8, 10, 3)
    this.rim.position.set(-4, 3, -8)
    this.scene.add(this.sky, sun, this.rim)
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
    this.orbit?.dispose()
    this.lensPass?.dispose()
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
    m.setColorAt(
      m.count++,
      color
        .setHex(c)
        .multiplyScalar(this.brightness * (m.material === this.uniform ? this.fabricLight : 1)),
    )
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
  // Reuse a small pool across frames. Distant figures retain instancing.
  private skins = new Map<number, { cloth: Cloth; mesh: THREE.InstancedMesh }[]>()
  private skin(leg: boolean, start: Vec, pivot: Vec, end: Vec, tint: number) {
    const key = Number(leg) * 5 + this.swatch(tint)
    const pool = this.skins.get(key) ?? []
    let entry = pool.find((v) => !v.mesh.count)
    if (!entry) {
      const cloth = new Cloth(leg, printed(tint), this.pattern)
      const mesh = new THREE.InstancedMesh(cloth.geometry, this.uniform, 1)
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow = true
      mesh.count = 0
      this.batches.push(mesh)
      this.scene.add(mesh)
      entry = { cloth, mesh }
      pool.push(entry)
      this.skins.set(key, pool)
    }
    entry.cloth.bend(start, pivot, end)
    this.part(entry.mesh, pivot, 1, 1, 1, tint)
  }
  // The sleeve badge sits on the outside of the upper arm. Project the
  // shoulder line onto its cross-section so it rolls with a prone soldier.
  private badge(a: Vec, b: Vec, side: number, lateral: THREE.Vector3, kit: Kit) {
    const axis = new THREE.Vector3(a[0] - b[0], a[2] - b[2], a[1] - b[1]).normalize()
    const across = new THREE.Vector3().crossVectors(axis, lateral)
    if (across.lengthSq() < 0.01) return
    across.normalize()
    const out = new THREE.Vector3().crossVectors(across, axis)
    const rot = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(across, axis, out),
    )
    const center = mix(a, b, 0.315)
    const radius = kit.rolled ? 0.088 * kit.frame : 0.086
    const at = (x: number, y: number, z: number) => {
      const v = this.delta.set(x, z, side * (radius + y)).applyQuaternion(rot)
      return offset(center, v.x, v.z, v.y)
    }
    this.part(this.ball, at(0, -0.006, 0), 0.056, 0.017, 0.061, 0x24291e, rot)
    this.part(
      this.ball,
      at(0, 0, 0),
      0.049,
      0.014,
      0.053,
      kit.force === 'USSR' ? 0x763b29 : 0x656636,
      rot,
    )
    const thread = kit.force === 'PMC' ? 0xdab374 : 0xbcb893
    for (const j of [-1, 1]) this.strap(at(0, 0.014, 0.021), at(j * 0.031, 0.01, -0.012), 0.0075, thread)
  }
  private headgear(kit: Kit, head: Vec, face: THREE.InstancedMesh, open?: Wound) {
    const crown = (x: number, y: number, z: number) => offset(head, x, y, z)
    const { hat, cover, skin, hair, width, height, helmetTrim } = kit
    if (open) {
      this.part(face, crown(0, 0, -0.043), 0.109, 0.093, 0.171, kit.complexion)
      this.oval(crown(-0.053, 0, -0.036), 0.069, 0.088, 0.071, kit.skin)
      if (open.dressed) {
        this.oval(crown(-0.015, 0, 0.045), 0.134, 0.107, 0.083, 0xc4ae87)
        this.strap(crown(-0.012, 0, 0.022), crown(-0.012, 0, 0.052), 0.137, 0x96795f, false, 0.112)
      } else skull(head, this.oval.bind(this), this.strap.bind(this), this.distant)
      return
    }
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
    b: Pick<Battle, 'map' | 'commander' | 'environment'> & Partial<Pick<Battle, 'plan' | 'revision'>>,
    gore: boolean,
    time: number,
    orbit = false,
  ) {
    const skeleton = displayPose(b.environment ?? b.map, u, time)
    const { hip, head, shoulders, limbs, barrel, angle, fall } = skeleton
    this.turn.setFromAxisAngle(up, -angle)
    const factor = orbit ? 1 : (Math.SQRT2 * 5) / 7
    this.base.set(u.x, altitude(b.environment ?? b.map, u) * factor, u.y * factor)
    const open = gore
      ? u.wounds.findLast((w) => time >= w.time && injuryEffect(w) === 'Open skull')
      : undefined
    const equipment = u.s.equipment
    const slot = u.slot + (u.side ? 14 : 0)
    const face = this.faces[slot]
    if (this.looks[slot]?.s !== u.s) {
      const kit = wornKit(u.s, u.side)
      this.looks[slot] = { s: u.s, kit }
      face.geometry.dispose()
      face.geometry = sculptFace(kit)
    }
    const { kit } = this.looks[slot]
    const { shirt, trousers, harness, canvas, rolled, skin, frame: build, vest } = kit
    this.pattern = kit.pattern
    this.tint = kit.tint
    const tunic = this.tunics[this.swatch(shirt)]
    const jacket = this.arms[this.swatch(shirt)]
    const pants = this.legs[this.swatch(trousers)]
    const soviet = kit.force === 'USSR'
    const hasRadio = equipment?.radio ?? b.commander(u.side) === u
    const armored = u.s.plates
    const front = armored ? 0.167 : 0.14
    // Rotate the equipment with the spine, including when prone and falling.
    const spine = this.delta
      .set(shoulders[0] - hip[0], shoulders[2] - hip[2], shoulders[1] - hip[1])
      .normalize()
    // Build a frame from the spine and the two shoulder sockets. The pack,
    // webbing and flak jacket roll with the torso during a sideways fall.
    const [left, right] = limbs.map((l) => l.shoulder)
    const lateral = new THREE.Vector3(right[0] - left[0], right[2] - left[2], right[1] - left[1])
    const forward = new THREE.Vector3().crossVectors(spine, lateral).normalize()
    lateral.crossVectors(forward, spine).normalize()
    const frame = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(forward, spine, lateral),
    )
    const dressed = (mesh: THREE.InstancedMesh, a: Vec, b: Vec, r: number, w: number, tint: number) => {
      const length = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
      this.part(mesh, mix(a, b, 0.5), r, w, length, tint, frame)
    }

    const body = (along: number, fwd: number, side = 0) =>
      offset(
        mix(hip, shoulders, along),
        forward.x * fwd + lateral.x * side * build,
        forward.z * fwd + lateral.z * side * build,
        forward.y * fwd + lateral.y * side * build,
      )
    const pouch = (
      along: number,
      fwd: number,
      j: number,
      depth: number,
      width: number,
      length: number,
      tint: number,
    ) => {
      dressed(this.bags, body(along + length, fwd, j), body(along - length, fwd, j), depth, width, tint)
    }
    // The shirt and flak vest have separate shapes. All load-bearing gear rides
    // on a waist belt, with a pair of shoulder braces over the outer layer.
    dressed(tunic, body(1.083, 0), body(0.026, 0), 0.139, 0.198 * build, shirt)
    this.joint(hip, 0.132, 0.169 * build, 0.113, trousers)
    if (armored) {
      dressed(this.tunics[0], body(1.059, 0), body(0.137, 0), 0.168, 0.209 * build, vest)
      dressed(this.tunics[0], body(1.178, 0.022), body(0.988, 0), 0.121, 0.137, 0x949669)
    }
    this.strap(body(0.94, 0), head, 0.079, skin)
    if (!armored) {
      dressed(tunic, body(1.162, -0.006), body(1.008, 0), 0.092, 0.118, shirt)
    }
    this.strap(body(0.065, 0), body(0.192, 0), 0.165, harness, false, 0.203 * build)
    if (kit.scarf) {
      this.fitted(this.tunics[0], body(1.196, 0.012), body(1.049, 0), 0.128, 0.148, kit.scarfColor)
      for (const j of [-1, 1])
        this.strap(body(1.126, 0.048, j * 0.112), body(1.028, 0.14, 0.017), 0.029, kit.scarfColor)
    }
    if (equipment?.pack !== false && kit.pack === 'roll' && !hasRadio) {
      this.strap(body(0.447, -0.214, -0.177), body(0.447, -0.214, 0.177), 0.069, kit.scarfColor)
      for (const j of [-1, 1])
        this.strap(body(0.447, -0.214, 0.097 * j), body(0.447, -0.214, 0.119 * j), 0.075, harness)
    } else if (equipment?.pack !== false && kit.pack === 'side') {
      pouch(0.078, -0.049, 0.209, 0.088, 0.053, 0.193, canvas)
      pouch(0.18, -0.048, 0.223, 0.091, 0.055, 0.068, harness)
    }
    if (this.distant) {
      // Keep the same headwear, sleeve length and low belt line at map scale.
      this.headgear(kit, head, face, open)
      if (equipment?.pack !== false)
        this.fitted(this.bags, body(0.34, -0.18), body(-0.04, -0.18), 0.078, 0.14, canvas)
      for (const l of limbs) {
        this.strap(body(1.055, 0, l.j * 0.124), body(0.18, front, l.j * 0.089), 0.033, harness)
        this.fitted(pants, l.thigh, l.knee, 0.105 * build, 0.099 * build, trousers)
        this.fitted(jacket, l.shoulder, l.elbow, 0.091 * build, 0.087 * build, shirt)
        if (!shownMissing(gore, b.revision, missing(u, limb(l.j, 'leg')))) {
          this.fitted(pants, l.knee, l.boot, 0.082, 0.082, trousers)
          this.oval(offset(l.boot, 0.05, 0, -0.016), 0.142, 0.082, 0.081, leather)
        }
        if (!shownMissing(gore, b.revision, missing(u, limb(l.j, 'arm'))))
          this.strap(l.elbow, l.hand, 0.066, rolled ? skin : printed(shirt) ? 0x52523a : shirt)
      }
      if (equipment && !equipment.serial) return
      this.strap(barrel(0), barrel(0.67), 0.06, black)
      this.strap(barrel(0.63), barrel(weapons[u.s.gun].length), 0.027, black)
      return
    }
    this.fitted(pants, body(0.12, 0), body(-0.14, 0), 0.14, 0.177 * build, trousers)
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
    const motion = flex(u, time)
    if (hasRadio) {
      // A box radio with a whip aerial and a wired shoulder handset.
      const x = -front - 0.04
      pouch(0.536, x, 0.121, 0.064, 0.067, 0.266, 0x747457)
      let antenna = body(0.735, x, 0.147)
      const links = this.detail ? 5 : 1
      for (let i = 1; i <= links; i++) {
        const t = i / links
        const point = body(
          0.735 + 0.99 * t,
          x - 0.066 * t - 0.051 * motion.bounce * t * t,
          0.147 + 0.086 * motion.lateral * t * t,
        )
        this.strap(antenna, point, 0.006, black)
        antenna = point
      }
      this.strap(body(0.762, x, 0.147), body(0.895, x - 0.01, 0.147), 0.013, dim)
      this.strap(body(0.794, x, 0.083), body(1.107, -0.012, 0.129), 0.008, black)
      this.strap(body(1.107, -0.012, 0.129), body(0.942, front, 0.117), 0.008, black)
      this.strap(body(0.974, front + 0.006, 0.128), body(0.719, front + 0.036, 0.13), 0.021, dim)
      for (const n of [0.741, 0.947])
        this.oval(body(n, front + 0.026, 0.132), 0.028, 0.034, 0.031, black)
    } else {
      pouch(0.128, -0.118, 0.181, 0.057, 0.048, 0.121, canvas)
    }
    if (this.detail) {
      // Topstitched epaulettes and brass snaps over the shoulder seams.
      for (const j of [-1, 1]) {
        const a = body(1.082, 0, j * 0.085),
          end = body(1.073, 0, j * 0.19)
        this.strap(a, end, 0.027, harness, false, 0.012)
        this.oval(body(1.109, 0, j * 0.105), 0.011, 0.011, 0.006, 0xc7a867)
        for (let n = 0; n < 6; n++)
          this.oval(body(0.407, front + 0.066, j * (0.079 + n * 0.019)), 0.004, 0.006, 0.003, 0xb8ad83)
      }
      if (u.medic) {
        this.part(this.box, body(0.17, -0.288), 0.01, 0.106, 0.106, 0xdcd5b9, frame)
        this.part(this.box, body(0.17, -0.295), 0.006, 0.076, 0.025, 0xa43221, frame)
        this.part(this.box, body(0.17, -0.296), 0.006, 0.025, 0.076, 0xa43221, frame)
      }
    }
    const signal = gesture(u, time)
    const radio =
      equipment?.radio !== false &&
      !open &&
      this.detail &&
      u.convoyIndex == null &&
      b.plan?.radio?.[u.side] !== 'Silent'
    if (radio) {
      const jack = offset(head, -0.049, -0.117, -0.012)
      const coil = body(1.02, 0.026, -0.142)
      this.strap(jack, coil, 0.008, black)
      this.strap(coil, body(0.86, front + 0.012, -0.12), 0.007, black)
    }
    this.headActive = true
    this.headPivot.set(head[0], head[2], head[1])
    const treating = u.aid?.started
    const { scan, tilt, size } = headPose(u, time)
    // Let the chin dip after the shoulders react. Blend the stunned tilt
    // in and out while keeping the collision head on the recorded tick.
    const feltAt = feltAge(u, time).feltAt
    const hurt =
      feltAt == null ? 0 : smooth((time - feltAt) / 0.14) * smooth((u.stunnedUntil - time) / 0.18)
    const nod = !treating && u.stunnedUntil > time ? tilt * hurt : tilt
    this.headSize = size
    this.neck.setFromEuler(
      new THREE.Euler(
        0,
        -scan + (signal && !signal.s.local ? signal.weight * 0.17 : 0),
        nod + (signal?.nod ?? 0),
        'YXZ',
      ),
    )
    if (fall > 0) {
      // Roll toward the lower shoulder as the torso settles.
      const yaw = 0.51 * Math.tanh((right[2] - left[2]) * 7) + 0.18 * Math.sin(u.s.id + u.fell)
      this.neck.slerp(frame.clone().multiply(new THREE.Quaternion().setFromAxisAngle(up, yaw)), fall)
    }
    this.headgear(kit, head, face, open)
    if (gore && !open && !this.distant) {
      const left = Math.max(u.eyes?.left ?? 0, u.s.sight?.left ?? 0)
      const right = Math.max(u.eyes?.right ?? 0, u.s.sight?.right ?? 0)
      if (left >= 0.18 || right >= 0.18)
        eyeWound(head, { left, right }, this.oval.bind(this), this.strap.bind(this))
    }
    if (radio) {
      this.oval(offset(head, -0.009, -0.112, 0.01), 0.049, 0.025, 0.061, black)
      this.oval(offset(head, -0.009, -0.13, 0.01), 0.039, 0.017, 0.049, 0x424733)
      const ear = offset(head, 0.012, -0.126, -0.008)
      const mic = offset(head, 0.114, -0.029, -0.053)
      this.strap(ear, mic, 0.006, dim)
      this.oval(mic, 0.015, 0.025, 0.016, black)
    }
    this.headActive = false
    if (gore && u.wounds.length)
      torsoWounds(
        u.wounds,
        time,
        angle,
        head,
        body,
        localFloor(b.environment ?? b.map, u),
        this.oval.bind(this),
        this.strap.bind(this),
      )
    for (const { j, thigh, knee, boot, shoulder, elbow, hand } of limbs) {
      const skinLeg = this.detail && !shownMissing(gore, b.revision, missing(u, limb(j, 'leg')))
      const skinArm =
        this.detail && !rolled && !shownMissing(gore, b.revision, missing(u, limb(j, 'arm')))
      if (skinLeg) this.skin(true, thigh, knee, boot, trousers)
      else this.fitted(pants, thigh, knee, 0.105 * build, 0.099 * build, trousers)
      const outer = (t: number) => offset(mix(thigh, knee, t), 0, j * 0.089 * build, 0)
      const cargo = printed(trousers) ? 0x98956b : trousers
      this.fitted(this.bags, outer(0.31), outer(0.675), 0.076, 0.029, cargo)
      this.fitted(this.bags, outer(0.301), outer(0.41), 0.08, 0.036, cargo)
      if (this.detail) {
        const flap = mix(outer(0.372), outer(0.41), 0.6)
        this.oval(offset(flap, 0, j * 0.036, 0), 0.012, 0.006, 0.011, 0x917b50)
        this.strap(offset(flap, 0.046, j * 0.031, 0), offset(flap, -0.046, j * 0.031, 0), 0.004, harness)
      }
      if (!skinLeg) this.joint(knee, 0.089, 0.087, 0.092, trousers)
      const lower = (kind: 'arm' | 'leg', start: Vec, end: Vec) => {
        const name = limb(j, kind)
        if (shownMissing(gore, b.revision, missing(u, name))) {
          const bandage = u.wounds.some((w) => w.limb === name && w.severed && w.dressed)
          const cut = u.wounds.findLast((w) => w.limb === name && w.severed)
          stump(
            start,
            kind === 'leg' ? thigh : shoulder,
            kind === 'leg',
            bandage || !gore,
            this.oval.bind(this),
            this.strap.bind(this),
            cut ? time - cut.time : 0,
          )
          return
        }
        if (kind === 'leg') {
          if (!skinLeg) this.fitted(pants, start, mix(start, end, 0.765), 0.086, 0.081, trousers)
          this.strap(mix(start, end, 0.64), end, 0.074, leather)
          this.strap(mix(start, end, 0.61), mix(start, end, 0.66), 0.079, dim)
          // The ankle follows the grade while planted and flexes when the
          // heel lifts. Rotate the sole and laces around the same joint.
          const floor = localFloor(b.environment ?? b.map, u)
          const lift = Math.max(0, end[2] - floor(end) - 0.091)
          const grade = (floor(offset(end, 0.15, 0, 0)) - floor(end)) / 0.15
          // The heel rises first on toe-off, then the toes lift for landing.
          // Once unsupported the ankle rolls with the individual shin.
          const swing = clamp(lift / 0.105, 0, 1)
          const flex = clamp((end[0] - start[0]) * 1.42 - 0.05, -0.42, 0.19)
          const pitch = Math.atan(grade) + swing * flex
          const ankle = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -j * 0.1, pitch, 'YXZ'))
          if (fall > 0) {
            const roll = clamp((start[1] - end[1]) * 2.5 + j * 0.33, -1.18, 1.18)
            const toe = clamp(0.35 + (end[0] - start[0]) * 2, 0.04, 1.2)
            ankle.slerp(
              new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, -j * 0.55, toe, 'YXZ')),
              fall,
            )
          }
          const foot = (x: number, y: number, z: number) => {
            const v = this.delta.set(x, z, y).applyQuaternion(ankle)
            return offset(end, v.x, v.z, v.y)
          }
          this.part(
            this.boots,
            foot(0.049, 0, 0.003),
            0.153,
            0.065,
            0.163,
            kit.force === 'PMC' ? 0x867262 : 0x414240,
            ankle,
          )
          this.part(this.ball, foot(0.05, 0, -0.067), 0.152, 0.071, 0.021, black, ankle)
          // Dried dirt accumulates along the welt, following ankle rotation.
          if (this.detail && u.travel > 0) {
            const count = Math.min(7, Math.floor(u.travel * 0.6))
            const dirt = this.fabricLight < 0.9 ? 0x56432f : 0x827050
            for (let n = 0; n < count; n++) {
              const a = n * 2.4 + j + u.slot
              this.part(
                this.ball,
                foot(0.052 + 0.137 * Math.cos(a), 0.064 * Math.sin(a), -0.054 + (n % 3) * 0.009),
                0.022,
                0.009,
                0.011,
                dirt,
                ankle,
              )
            }
          }
          if (this.detail)
            for (let n = 1; n <= 5; n++) {
              const x = n * 0.018,
                z = 0.083 - n * 0.01
              this.strap(foot(x, -0.039, z), foot(x + 0.009, 0.039, z), 0.005, 0x726659)
              this.strap(foot(x + 0.009, -0.039, z), foot(x, 0.039, z), 0.005, 0x726659)
              this.part(this.box, foot(0.012 + n * 0.029, 0, -0.086), 0.017, 0.105, 0.008, black, ankle)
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
            if (!skinArm) this.fitted(jacket, start, mix(start, end, 0.885), 0.068, 0.067, shirt)
            this.strap(mix(start, end, 0.844), mix(start, end, 0.947), 0.055, collar)
          }
          this.strap(mix(start, end, 0.87), end, 0.041, skin)
          this.oval(end, 0.053, 0.043, 0.049, skin)
          this.oval(offset(end, -0.013, j * 0.012, 0.027), 0.043, 0.038, 0.031, skin)
          const open = j < 0 && signal?.s.local && signal.issuing ? signal.weight : 0
          if (open) {
            const forward = signal?.s.formation === 'Column'
            for (let k = 0; k < 4; k++) {
              const base = offset(end, (k - 1.5) * 0.019, 0, 0.022)
              const length = (k === 3 ? 0.073 : 0.097) * open
              this.strap(
                base,
                offset(base, forward ? length : 0, -0.024 * open, forward ? 0.023 : length),
                0.012,
                skin,
              )
            }
          } else if (this.detail)
            for (let k = -1; k <= 2; k++)
              this.oval(offset(end, k * 0.019, -j * 0.026, -0.011), 0.009, 0.034, 0.034, skin)
        }
        const w = u.wounds.findLast((wound) => wound.limb === name)
        if (w && (gore || w.dressed)) {
          const leg = kind === 'leg'
          const upper = w.region === 'upper arm' || w.region === 'shoulder' || w.region === 'thigh'
          const joint = w.region === 'elbow' || w.region === 'knee'
          const distal = w.region === 'hand' || w.region === 'foot'
          const from = upper ? (leg ? thigh : shoulder) : start
          const to = upper ? start : end
          const at = joint ? 0.01 : distal ? 0.8 : upper ? 0.34 : 0.16
          const a = mix(from, to, at),
            z = mix(from, to, Math.min(1, at + 0.29))
          const radius = (leg ? 0.097 : 0.076) + (upper ? 0.014 : 0)
          if (gore)
            limbWound(w, a, z, radius, this.oval.bind(this), this.strap.bind(this), time - w.time)
          else {
            this.strap(a, z, radius, 0xc4ae87)
            for (let n = 1; n < 5; n++)
              this.strap(mix(a, z, n / 5), mix(a, z, n / 5 + 0.038), radius + 0.001, 0x87765d)
          }
        }
      }
      lower('leg', knee, boot)
      this.joint(shoulder, 0.084, 0.083, 0.072, shirt)
      if (skinArm) this.skin(false, shoulder, elbow, hand, shirt)
      else
        this.fitted(
          jacket,
          offset(shoulder, 0, 0, 0.027),
          mix(shoulder, elbow, rolled ? 0.711 : 1),
          0.091 * build,
          0.087 * build,
          shirt,
        )
      if (rolled) {
        this.strap(mix(shoulder, elbow, 0.62), elbow, 0.061, skin)
        this.fitted(
          jacket,
          mix(shoulder, elbow, 0.566),
          mix(shoulder, elbow, 0.796),
          0.095 * build,
          0.093 * build,
          shirt,
        )
        this.strap(mix(shoulder, elbow, 0.695), mix(shoulder, elbow, 0.728), 0.096 * build, collar)
      }
      if (this.detail && u.convoyIndex == null) this.badge(shoulder, elbow, j, lateral, kit)
      if (rolled) this.oval(elbow, 0.061, 0.06, 0.061, skin)
      else if (!skinArm) this.joint(elbow, 0.074, 0.073, 0.074, shirt)
      lower('arm', elbow, hand)
    }
    // A pad appears when pressure starts. Build up overlapping linen turns
    // around the animated bone. Finished wraps survive movement and pickup.
    const active = u.compression?.aid
    const site = active && mainWound(u)
    for (const w of u.wounds) {
      if (!w.dressed && w !== site) continue
      const { start, finish, center, radius } = dressingSite(skeleton, w)
      const amount = w.dressed ? 1 : wrapping(active!)
      const pad = offset(center, 0, 0, radius * 0.84)
      if (w.limb) {
        this.oval(pad, 0.089, 0.073, 0.042, 0xc3b495)
        for (let i = 0; i < 5 && i < amount * 5; i++) {
          const a = mix(start, finish, i / 5)
          const z = mix(start, finish, Math.min(1, amount + 0.02, (i + 1.1) / 5))
          this.strap(a, z, radius + 0.004 + i * 0.001, i % 2 ? 0xa29479 : 0xc3b799)
        }
      } else {
        const patch = w.part === 'head' ? pad : body(w.part === 'abdomen' ? 0.34 : 0.75, front + 0.02)
        this.oval(patch, 0.056, 0.073 + 0.068 * amount, 0.064, 0xd6caab)
      }
      if (gore && w.limb && amount > 0.35)
        this.oval(offset(pad, 0, 0, 0.036), 0.036, 0.03, 0.014, 0x763829)
    }
    if (u.aid?.started && this.detail) {
      const remaining = 1 - wrapping(u.aid)
      const hand = rollHand(u)
      const grip = limbs[hand].hand
      if (remaining > 0) {
        const roll = offset(grip, 0.013, 0.024, 0.041)
        const r = 0.025 + 0.03 * remaining
        this.strap(offset(roll, 0, -0.058, 0), offset(roll, 0, 0.058, 0), r, 0xcabd9d)
        this.strap(offset(roll, 0, 0.057, 0), offset(roll, 0, 0.061, 0), 0.014, 0x544832)
        if (u.aid.patient.compression === u && !missing(u, 'left arm') && !missing(u, 'right arm'))
          this.strap(
            roll,
            u.aid.patient === u && site?.part === 'arm'
              ? dressingSite(skeleton, site).center
              : limbs[1 - hand].hand,
            0.023,
            0xd7caaa,
            false,
            0.006,
          )
      }
    }
    if (equipment && !equipment.serial) return
    const gun = weaponFamily(u.s.gun)
    const stock = weaponStock(u.s.gun) ?? (gun === 1 ? dim : gun === 2 ? 0x704023 : 0xa35e2c)
    const length = weapons[u.s.gun].length
    if (treating || u.drag?.linked || u.human.surrendered || u.human.response?.kind === 'Frozen')
      this.strap(offset(shoulders, -0.13, 0.102, 0.02), barrel(0.4), 0.016, harness)
    const axis = barrel(0),
      tip = barrel(1)
    const direction = new THREE.Vector3(tip[0] - axis[0], tip[2] - axis[2], tip[1] - axis[1]).normalize()
    const stockUp = barrel(0, 1)
    const vertical = new THREE.Vector3(stockUp[0] - axis[0], stockUp[2] - axis[2], stockUp[1] - axis[1])
    const side = new THREE.Vector3().crossVectors(direction, vertical).normalize()
    vertical.crossVectors(side, direction)
    const rotation = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(direction, vertical, side),
    )
    const component = (pos: number, h: number, l: number, w: number, d: number, tint: number) => {
      this.part(this.box, barrel(pos, h), l, w, d, tint, rotation)
    }
    if (this.detail) {
      // Ejection port, bolt and moving charging handle.
      const bolt = 0.4 - boltTravel(u, time)
      if (gun === 1) component(0.21 - 0.079 * charging(u).pull, 0.045, 0.023, 0.106, 0.018, steel)
      this.part(this.box, offset(barrel(0.37, 0.014), 0, 0.034, 0), 0.13, 0.006, 0.031, black, rotation)
      this.part(
        this.box,
        offset(barrel(bolt, 0.014), 0, 0.038, 0),
        0.061,
        0.004,
        0.023,
        0x7c817b,
        rotation,
      )
      if (gun !== 1)
        this.strap(
          offset(barrel(bolt, 0.017), 0, 0.034, 0),
          offset(barrel(bolt, 0.019), 0, 0.071, 0),
          0.009,
          steel,
        )
    }
    component(0.026, -0.024, 0.047, 0.056, 0.112, black)
    component(0.084, -0.022, 0.135, 0.052, 0.086, stock)
    this.strap(barrel(0.077), barrel(0.244), 0.031, stock)
    component(0.35, 0, 0.287, 0.065, 0.102, black)
    component(0.36, 0.052, 0.28, 0.069, 0.018, steel)
    this.strap(barrel(0.27, -0.013), barrel(0.236, -0.151), 0.028, dim)
    component(0.335, -0.069, 0.079, 0.02, 0.011, steel)
    const carrying =
      !u.down &&
      !treating &&
      !u.drag?.linked &&
      u.human.response?.kind !== 'Frozen' &&
      carriedMagazine(u)
    if (u.inserted || carrying) {
      // Keep the same ribbed box and curved toe as it leaves the receiver.
      const center = carrying ? offset(limbs[0].hand, 0, 0.038, 0) : barrel(0.402, -0.113)
      const point = (x: number, z: number) =>
        offset(
          center,
          direction.x * x + vertical.x * z,
          direction.z * x + vertical.z * z,
          direction.y * x + vertical.y * z,
        )
      this.part(this.box, point(0, 0.033), 0.075, 0.046, 0.13, steel, rotation)
      const box = carrying ? u.spares.find((m) => m.id === carrying) : u.inserted
      this.strap(
        point(0, -0.002),
        point(0.047, (box?.capacity ?? weapons[gun].mag) > 30 ? -0.145 : -0.082),
        0.037,
        dim,
      )
      if (this.detail)
        for (let n = 0; n < 3; n++)
          this.part(this.box, point(-0.02 + n * 0.02, 0.017), 0.008, 0.049, 0.084, 0x50544b, rotation)
    }
    component(0.585, 0.003, 0.214, 0.066, 0.074, stock)
    this.strap(barrel(0.676), barrel(length), 0.015, black)
    this.strap(barrel(length - 0.055), barrel(length), 0.023, dim)
    component(0.741, 0.028, 0.021, 0.027, 0.072, dim)
    component(0.743, 0.066, 0.037, 0.029, 0.011, black)
    if (this.detail) {
      if (gun === 0 || gun === 3) {
        component(0.449, 0.068, 0.073, 0.029, 0.016, dim)
        for (const j of [-1, 1])
          this.part(
            this.box,
            offset(barrel(0.419, 0.079), 0, j * 0.012, 0),
            0.013,
            0.009,
            0.016,
            black,
            rotation,
          )
        component(0.742, 0.076, 0.009, 0.006, 0.018, black)
      }
      if (!treating) {
        // Let the sling hang under gravity and take up slack close to the ground.
        const heel = barrel(0.065, -0.065)
        const swivel = barrel(0.672, -0.026)
        const webbing = sling(heel, swivel, localFloor(b.environment ?? b.map, u), motion)
        for (let i = 1; i < webbing.length; i++) this.strap(webbing[i - 1], webbing[i], 0.011, harness)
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
    if (equipment?.variants?.Brake) {
      this.strap(barrel(length - 0.03), barrel(length + 0.09), 0.042, dim)
      for (const offset of [0.025, 0.062])
        this.strap(barrel(length + offset), barrel(length + offset + 0.012), 0.044, steel)
    } else if (equipment?.brake) this.strap(barrel(length - 0.03), barrel(length + 0.07), 0.038, steel)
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
      if (equipment?.variants?.Optic) {
        this.strap(barrel(0.493, 0.112), barrel(0.509, 0.112), 0.051, 0xc2a062)
        component(0.34, 0.157, 0.041, 0.042, 0.032, dim)
      }
    }
    if (gun === 3 && !treating)
      for (const j of [-1, 1])
        this.strap(barrel(0.89), offset(barrel(0.84), 0, j * 0.128, -0.22), 0.011, dim)
  }
  private flush(lens?: FieldLens) {
    for (const m of this.batches) {
      m.visible = m.count > 0
      if (!m.visible) continue
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    if (this.renderer instanceof SoftwareRenderer) this.renderer.render(this.scene, this.camera, lens)
    else if (lens) {
      this.lensPass ??= new LensPass(lens.sun)
      this.lensPass.render(this.renderer, this.scene, this.camera, lens)
    } else this.renderer.render(this.scene, this.camera)
  }
  private sizeFeed(w: number, h: number) {
    const el = this.renderer.domElement
    const pixel = cameraScale(w, h)
    if (el.width !== Math.floor(w * pixel) || el.height !== Math.floor(h * pixel))
      this.renderer.setSize(w * pixel, h * pixel, false)
  }
  inspect(u: Unit, leader: boolean, w: number, h: number, close: boolean, time: number) {
    if (!w || !h) return
    this.sizeFeed(w, h)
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
  private scattered(b: Battle, time: number, orbit: boolean, floors: FloorView, observer?: Unit) {
    this.turn.identity()
    this.base.set(0, 0, 0)
    this.size = 1
    const k = orbit ? 1 : (Math.SQRT2 * 5) / 7
    const convert = ([x, y, z]: Vec): Vec => [x, y * k, z * k]
    const draw = (piece: Remnant, { start, end }: Pick<Remnant, 'start' | 'end'>, age = 8) => {
      const { kind, rolled, skin, tint, lift } = piece
      const complexion = piece.complexion ?? oldSkin(skin)
      this.pattern = piece.pattern ?? 0
      this.tint = piece.dye ?? 0xffffff
      const p = { x: start[0], y: start[1], lift }
      if (!floors.onFloor(p)) return
      this.brightness = 0.38 + 0.79 * (b.environment?.illumination(p, time, floors.shown) ?? 1)
      const a = convert(start),
        z = convert(end)
      // Recover a local frame from the tumbling link. Keep the boot
      // sole, headwear and wrist attached throughout the bounce.
      const shaft = new THREE.Vector3(z[0] - a[0], z[2] - a[2], z[1] - a[1]).normalize()
      if (kind !== 'helmet') shaft.negate()
      const front = new THREE.Vector3(-shaft.z, 0, shaft.x)
      if (front.lengthSq() < 1e-8) front.set(1, 0, 0)
      front.normalize()
      const across = new THREE.Vector3().crossVectors(front, shaft)
      const rot = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(front, shaft, across),
      )
      const local = (p: Vec, x: number, y: number, h: number) => {
        const d = this.delta.set(x, h, y).applyQuaternion(rot)
        return offset(p, d.x, d.z, d.y)
      }
      if (kind === 'helmet') {
        const cap = piece.cover
        if (cap === 'patrol') {
          this.part(this.cap, a, 0.131, 0.108, 0.099, tint, rot)
          this.part(this.peak, local(a, 0.123, 0, -0.029), 0.086, 0.096, 0.01, tint, rot)
        } else if (cap === 'bush') this.part(this.bush, a, 0.21, 0.185, 0.114, tint, rot)
        else if (cap === 'knit') this.part(this.knit, a, 0.123, 0.104, 0.118, tint, rot)
        else
          this.part(
            cap === 'steel' ? this.steelHelmet : this.coveredHelmets[this.pattern],
            a,
            0.155,
            0.134,
            0.157,
            tint,
            rot,
          )
        const deep = cap === 'covered' || cap === 'steel' || !cap
        this.part(
          this.ball,
          local(a, 0, 0, deep ? -0.062 : -0.039),
          deep ? 0.146 : 0.12,
          deep ? 0.127 : 0.101,
          0.018,
          dim,
          rot,
        )
        return
      }
      const leg = kind.endsWith('leg')
      if (leg) {
        this.fitted(this.legs[this.swatch(tint)], a, mix(a, z, 0.78), 0.086, 0.081, tint)
        this.strap(mix(a, z, 0.63), z, 0.077, leather)
        this.strap(mix(a, z, 0.62), mix(a, z, 0.69), 0.081, dim)
        this.part(this.boots, local(z, 0.049, 0, 0.003), 0.153, 0.065, 0.163, 0x867262, rot)
        this.part(this.ball, local(z, 0.05, 0, -0.067), 0.152, 0.071, 0.021, black, rot)
        if (this.detail)
          for (let i = 0; i < 5; i++) {
            this.part(this.box, local(z, 0.007 + 0.032 * i, 0, -0.086), 0.018, 0.105, 0.009, black, rot)
          }
      } else {
        if (rolled) this.fitted(this.forearm, a, z, 0.057, 0.055, complexion)
        else this.fitted(this.arms[this.swatch(tint)], a, mix(a, z, 0.89), 0.068, 0.067, tint)
        this.part(this.ball, z, 0.051, 0.03, 0.069, complexion, rot)
        this.strap(local(z, 0.03, 0, 0.017), local(z, 0.062, -0.012, -0.032), 0.016, complexion)
        if (this.detail)
          for (let i = 0; i < 4; i++) {
            const p = local(z, (i - 1.5) * 0.019, 0, -0.041)
            const mid = local(p, 0, -0.009, -0.039)
            this.strap(p, mid, 0.011, complexion)
            this.strap(mid, local(mid, 0, -0.024, -0.01), 0.009, complexion)
          }
      }
      stump(a, z, leg, false, this.oval.bind(this), this.strap.bind(this), age)
    }
    for (const p of b.plan.sector?.remains ?? []) draw(p, p)
    for (const p of releases(b)) {
      if (p.time > time || (observer && p.side !== observer.side)) continue
      draw(p, flightAt(p, time), time - p.time)
    }
  }
  render(
    b: Battle,
    cam: Camera,
    w: number,
    h: number,
    scale: number,
    gore: boolean,
    poseTime: number,
    shown: Unit[],
    orbit: {
      floors: FloorView
      focus?: Unit
      observer?: Unit
      paint?: (g: CanvasRenderingContext2D) => void
    },
  ) {
    const time = Math.max(b.time, poseTime)
    this.sizeFeed(w, h)
    const c = this.camera
    c.left = -w / (2 * scale)
    c.right = -c.left
    c.top = h / (2 * scale)
    c.bottom = -c.top
    const view = cam.orbit
    if (view && orbit.paint) {
      if (!this.orbit) {
        this.orbit = new OrbitScene(this.scene, this.images)
        this.batches.push(...this.orbit.meshes)
      }
      c.position.set(
        view.x + view.sx * view.run * orbitRange,
        view.z + view.rise * orbitRange,
        view.y + view.sy * view.run * orbitRange,
      )
      c.lookAt(view.x, view.z, view.y)
    } else {
      c.position.set(cam.x, 140, 140 + cam.y * Math.SQRT2)
      c.lookAt(cam.x, 0, cam.y * Math.SQRT2)
    }
    c.updateProjectionMatrix()
    this.size = view ? 1 : figureScale(cam.zoom)
    // Lift the smallest silhouettes against shaded ground as the camera pulls back.
    const brightness = 1.15 + 0.55 * clamp((65 - scale * this.size) / 45, 0, 1)
    this.distant = scale * this.size < 30
    this.detail = !this.distant && cam.zoom >= 4
    const ambient = b.environment?.ambient(time) ?? 1
    const night = (1 - ambient) / 0.76
    this.sun.color.setHex(0xffecd0).lerp(color.setHex(0x86abe1), night)
    this.sun.intensity = 2.85 - 1.44 * night
    this.sky.color.setHex(0xeaeffa).lerp(color.setHex(0x97bcdf), night)
    this.sky.groundColor.setHex(0x958569).lerp(color.setHex(0x4e5f79), night)
    this.rim.color.setHex(0xffe2ad).lerp(color.setHex(0x98cdff), night)
    this.rim.intensity = 1.13 + 1.2 * night
    const env = b.environment
    const air = env && orbit.focus && airAt(env, orbit.focus, time)
    this.scene.fog = air ? this.air : null
    if (air) {
      this.air.color
        .setHex(0xc2cabc)
        .lerp(color.setHex(0x8098a2), air.rain)
        .lerp(color.setHex(0x354e63), night)
      this.air.near = air.near
      this.air.far = air.far
    }
    const sources = this.detail ? fieldLights(env, orbit.floors, time, orbit.focus) : []
    const factor = view ? 1 : (5 * Math.SQRT2) / 7
    for (const [i, lamp] of this.sources.entries()) {
      const p = sources[i]
      lamp.intensity = p?.power ?? 0
      if (!p) continue
      lamp.position.set(p.x, p.z * factor, p.y * factor)
      lamp.distance = p.range
      lamp.color.setHex(p.color)
    }
    const height = altitude(b.terrain, { x: cam.x, y: cam.y * 1.4 })
    this.light(
      cam.x,
      view?.z ?? height + 1,
      view?.y ?? cam.y * Math.SQRT2 + height,
      Math.max(2.4, c.right * 1.1),
    )
    for (const m of this.batches) m.count = 0
    let lens: FieldLens | undefined
    if (view && orbit.paint && this.orbit) {
      const strength = directSun(env, view, time)
      const sun = (this.daylight ??= new SunMap())
      if (strength) sun.update(view, b.terrain, b.boxes, time)
      lens = { view, strength, sun }
      orbit.paint(this.orbit.paint(b, view, c.right * 2, c.top * 2))
      this.orbit.build(b, lens, orbit.floors, time, c.right * 2, c.top * 2, orbit.observer, gore)
    }
    for (const u of shown) {
      const at = view?.project(u.x, u.y, altitude(b.terrain, u) + 0.85)
      if (
        at
          ? Math.abs(at.x) < c.right + 1.9 && Math.abs(at.y) < c.top + 1.9
          : Math.abs(u.x - cam.x) < c.right + 4 &&
            Math.abs((u.y - altitude(b.terrain, u)) * 0.714 - cam.y) < c.top + 7
      ) {
        // The grip and casualty must stay in contact even at map zoom.
        const normal = this.size
        if (u.drag?.linked || u.draggedBy?.drag?.linked || u.aid?.started || u.compression) this.size = 1
        const light = env?.illumination(u, time, shown) ?? 1
        this.brightness = brightness * (0.32 + 0.68 * light) * (env ? canopyLight(env, u, time) : 1)
        this.fabricLight = env && !env.sheltered(u) ? 1 - 0.27 * wetness(env, u, time) : 1
        this.unit(u, b, gore, poseTime, !!view)
        this.fabricLight = 1
        this.size = normal
      }
    }
    if (gore) this.scattered(b, time, !!view, orbit.floors, orbit.observer)
    this.flush(lens)
  }
}
