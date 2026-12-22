import * as THREE from 'three'
import type { Vec } from './body'
import { fabric, panel } from './tailoring'

// Skin the whole sleeve or trouser leg to two bones. All vertices in a
// cross-section share a rotation, so the outside of a flexed knee keeps
// its volume. Both renderers consume the same deformed positions/normals.
export class Cloth {
  readonly geometry: THREE.BufferGeometry
  private rest: THREE.BufferAttribute
  constructor(
    private leg: boolean,
    woodland: boolean,
    pattern = 0,
  ) {
    this.geometry = panel(fabric(leg ? 'trousers' : 'sleeve'), woodland ? 0 : 3, pattern)
    const positions = this.geometry.getAttribute('position') as THREE.BufferAttribute
    this.rest = positions.clone()
    positions.setUsage(THREE.DynamicDrawUsage)
  }
  bend(start: Vec, pivot: Vec, end: Vec) {
    const bone = (a: Vec, b: Vec) => new THREE.Vector3(a[0] - b[0], a[2] - b[2], a[1] - b[1])
    const upper = bone(start, pivot)
    const lower = bone(pivot, end)
    const length = upper.length()
    const reach = lower.length() * (this.leg ? 0.77 : 0.91)
    upper.normalize()
    lower.normalize()
    const proximal = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), upper)
    const distal = new THREE.Quaternion().setFromUnitVectors(upper, lower).multiply(proximal)
    const fold = 1 - upper.dot(lower)
    const rotation = new THREE.Quaternion()
    const v = new THREE.Vector3()
    const pos = this.geometry.getAttribute('position')
    const rest = this.rest
    for (let i = 0; i < rest.count; i++) {
      const t = rest.getY(i) / 0.54
      const w = THREE.MathUtils.smoothstep(t, -0.36, 0.36)
      rotation.slerpQuaternions(distal, proximal, w)
      const radius =
        (this.leg ? 0.086 + 0.017 * w : 0.068 + 0.02 * w) *
        (1 + fold * 0.047 * Math.cos(31 * t) * (1 - Math.min(1, Math.abs(t) * 3)))
      v.set(rest.getX(i) * radius, 0, rest.getZ(i) * radius).applyQuaternion(rotation)
      v.addScaledVector(t > 0 ? upper : lower, t * (t > 0 ? length : reach))
      pos.setXYZ(i, v.x, v.y, v.z)
    }
    pos.needsUpdate = true
    this.geometry.computeVertexNormals()
  }
}
