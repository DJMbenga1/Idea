import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Color,
  Fog,
  CanvasTexture,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  PointLight,
  Scene,
} from 'three'
import { SoftwareRenderer } from '../src/software'

function fixture() {
  let frame: ImageData
  const ctx = {
    createImageData(width: number, height: number) {
      return { width, height, data: new Uint8ClampedArray(width * height * 4) }
    },
    putImageData(image: ImageData) {
      frame = image
    },
  }
  const canvas = { width: 16, height: 16, getContext: () => ctx } as unknown as HTMLCanvasElement
  const renderer = new SoftwareRenderer(canvas)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  camera.position.z = 5
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), new MeshStandardMaterial(), 2)
  mesh.setColorAt(0, new Color(0xff0000))
  mesh.setColorAt(1, new Color(0x0000ff))
  const scene = new Scene()
  scene.add(mesh)
  function pixel(x: number, y: number) {
    const start = (frame.width * y + x) * 4
    return frame.data.slice(start, start + 4)
  }
  return { renderer, mesh, camera, scene, pixel }
}

test('software figures preserve frontmost surfaces as overlapping instances move', () => {
  const { renderer, mesh, camera, scene, pixel } = fixture()
  mesh.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, 1))
  mesh.setMatrixAt(1, new Matrix4())
  renderer.render(scene, camera)
  assert.ok(pixel(8, 8)[0] > 0)
  assert.equal(pixel(8, 8)[2], 0)
  assert.equal(pixel(0, 0)[3], 0)

  mesh.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, -1))
  renderer.render(scene, camera)
  assert.ok(pixel(8, 8)[2] > 0)
  assert.equal(pixel(8, 8)[0], 0)
  mesh.count = 0
  renderer.render(scene, camera)
  assert.equal(pixel(8, 8)[3], 0)
})

test('software figures follow camera pans and canvas resizes', () => {
  const { renderer, mesh, camera, scene, pixel } = fixture()
  mesh.count = 1
  mesh.setMatrixAt(0, new Matrix4())
  renderer.render(scene, camera)
  assert.equal(pixel(8, 8)[3], 255)
  camera.position.x = 0.75
  renderer.setSize(32, 16, false)
  renderer.render(scene, camera)
  assert.equal(pixel(4, 8)[3], 255)
  assert.equal(pixel(16, 8)[3], 0)
})

test('a live orbit texture keeps the ground lighting and updates after a fresh footprint', () => {
  const { renderer, mesh, camera, scene, pixel } = fixture()
  const data = new Uint8ClampedArray([78, 95, 42, 255])
  const ground = {
    width: 1,
    height: 1,
    getContext: () => ({ getImageData: () => ({ width: 1, height: 1, data }) }),
  }
  mesh.material.map = new CanvasTexture(ground as unknown as HTMLCanvasElement)
  mesh.count = 1
  mesh.setColorAt(0, new Color(0xffffff))
  mesh.setMatrixAt(0, new Matrix4())
  renderer.render(scene, camera)
  assert.deepEqual([...pixel(8, 8)], [78, 95, 42, 255])
  data[1] = 62
  renderer.render(scene, camera)
  assert.equal(pixel(8, 8)[1], 62)
})

test('a close muzzle warms facing surfaces for the duration of the flash', () => {
  const { renderer, mesh, camera, scene, pixel } = fixture()
  mesh.count = 1
  mesh.setColorAt(0, new Color(0x606060))
  mesh.setMatrixAt(0, new Matrix4())
  const flash = new PointLight(0xffb45f, 0, 4)
  scene.add(flash)
  function sample(z: number) {
    flash.position.z = z
    renderer.render(scene, camera)
    return pixel(8, 8)
  }
  const base = sample(1)
  flash.intensity = 4
  const [r, g, b] = sample(1)
  assert.ok(r > g && g > b && b > base[2])
  assert.deepEqual(sample(-1), base)
  assert.deepEqual(sample(5), base)
  flash.intensity = 0
  assert.deepEqual(sample(1), base)
})

test('fog blends once at the frontmost depth and leaves the transparent background untouched', () => {
  const { renderer, mesh, scene, camera, pixel } = fixture()
  mesh.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, -1))
  mesh.setMatrixAt(1, new Matrix4().makeTranslation(0, 0, 1))
  scene.fog = new Fog(0x7799aa, 4, 6)
  renderer.render(scene, camera)
  assert.equal(pixel(8, 8)[0], 0)
  assert.deepEqual([...pixel(0, 0)], [0, 0, 0, 0])
  mesh.count = 1
  renderer.render(scene, camera)
  assert.deepEqual([...pixel(8, 8)], [119, 153, 170, 255])
  mesh.setMatrixAt(0, new Matrix4())
  renderer.render(scene, camera)
  assert.ok(Math.abs(pixel(8, 8)[1] - 76.5) <= 0.5)
})

test('a warm lamp and a second light contribute independently to the same surface', () => {
  const { renderer, mesh, scene, camera, pixel } = fixture()
  mesh.count = 1
  mesh.setMatrixAt(0, new Matrix4())
  mesh.setColorAt(0, new Color(0x606060))
  const lamp = new PointLight(0xff8800, 2, 5)
  const pulse = new PointLight(0x0000ff, 0, 4)
  lamp.position.z = pulse.position.z = 1
  scene.add(lamp, pulse)
  renderer.render(scene, camera)
  const base = pixel(8, 8)
  pulse.intensity = 3
  renderer.render(scene, camera)
  const lit = pixel(8, 8)
  assert.equal(lit[0], base[0])
  assert.ok(lit[2] > base[2])
  lamp.intensity = 0
  renderer.render(scene, camera)
  assert.ok(pixel(8, 8)[0] < lit[0])
})

test('changing a mesh draw range does not leave old panels in the depth buffer', () => {
  const { renderer, mesh, camera, scene, pixel } = fixture()
  mesh.count = 1
  mesh.setMatrixAt(0, new Matrix4())
  mesh.geometry.setDrawRange(0, 3)
  renderer.render(scene, camera)
  const first = pixel(5, 5)[3]
  mesh.geometry.setDrawRange(3, 3)
  renderer.render(scene, camera)
  assert.notEqual(first, pixel(5, 5)[3])
  mesh.geometry.setDrawRange(0, 0)
  renderer.render(scene, camera)
  assert.equal(pixel(8, 8)[3], 0)
})
