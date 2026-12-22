import { rupture } from './rupture'
import { bend, fractureSpan, yieldJoints, system, type Matrix, type Bending } from './bending'
import type { Box, CoverState } from './arena'
import { sectionWidth } from './destruction'

// Relative game loads. Treat the surviving wall as vertical springs
// connected by a continuous header. The unsupported weight of each bay
// travels through the header, including across more than one missing bay.
export function wallLoads(
  box: Box,
  wall: CoverState,
  flex = false,
): { capacity: number[]; load: number[]; weights: number[]; beam?: Bending } {
  if (wall.fractures?.length) flex = true
  const capacity = wall.health.slice()
  const n = capacity.length,
    step = sectionWidth(wall)
  const first = capacity.findIndex((h) => h > 0),
    last = capacity.findLastIndex((h) => h > 0)
  const stiffness = capacity.map((h) => (h > 0 ? 0.45 + 0.55 * h : 0))
  const coupling = 0.21 * (2 / step) ** 2
  const slenderness = box.h / Math.min(wall.w, wall.d)
  const header =
    (step * (box.kind === 'house' ? 0.14 : 0.315) * slenderness) /
    (box.kind === 'house' ? 7.5 : 2.85 / 0.65)
  const roof = box.roof
  const weights = capacity.map((h, i) => {
    // A free end retains only one projecting bay of lintel. Interior
    // spans bridge the complete gap. A dropped roof no longer contributes.
    if (h > 0 || first < 0 || i < first - 1 || i > last + 1) return 0
    return header + (roof && !roof.dropped.has(i) ? 0.03 * step * roof.d : 0)
  })
  const load = Array<number>(n).fill(0)
  if (first < 0 || (!weights.some(Boolean) && !(flex && wall.hinges))) return { capacity, load, weights }
  if (flex) {
    const matrix = system(2 * n)
    const beam = bend(matrix, 0, capacity, step, Math.min(wall.w, wall.d), wall.hinges, wall.fractures)
    for (let i = 0; i < n; i++) {
      matrix[i][2 * n] += weights[i]
      matrix[i][i] += stiffness[i]
      if (i && !wall.fractures?.some((f) => f.span === i - 1)) {
        matrix[i][i] += coupling
        matrix[i - 1][i - 1] += coupling
        matrix[i][i - 1] -= coupling
        matrix[i - 1][i] -= coupling
      }
    }
    const live = wall.fractures && detach(matrix, [{ capacity, weights }])
    const u = solve(matrix)
    return { capacity, weights, load: stiffness.map((k, i) => k * u[i]), beam: beam(u, live) }
  }
  // Solve (vertical stiffness + header coupling) * deflection = weight.
  // The banded matrix has only two off-diagonals, both -coupling.
  const rhs = weights.slice()
  const diag = stiffness.map((k, i) => k + coupling * (Number(i > 0) + Number(i < n - 1)))
  for (let i = 1; i < n; i++) {
    const q = coupling / diag[i - 1]
    diag[i] -= q * coupling
    rhs[i] += q * rhs[i - 1]
  }
  let next = 0
  for (let i = n - 1; i >= 0; i--) {
    next = (rhs[i] + coupling * next) / diag[i]
    load[i] = next * stiffness[i]
  }
  return { capacity, load, weights }
}
export type LoadSnapshot = ReturnType<typeof wallLoads> & { faces?: FaceLoads[] }

type Face = NonNullable<Box['face']>
export type HouseFrame = {
  walls: Record<Face, CoverState>
  roof: NonNullable<Box['roof']>
  height: number
}
export type FaceLoads = ReturnType<typeof wallLoads> & { face: Face }
const faces: Face[] = ['North', 'South', 'West', 'East']

// The four walls keep their original section indices even after a breach
// splits one wall into several separate navigation obstacles.
export function connectHouse(walls: Box[]) {
  const states = {} as HouseFrame['walls']
  for (const o of walls) {
    const { x, y, w, d } = o
    states[o.face!] = o.structure ??= {
      x,
      y,
      w,
      d,
      base: o.base!,
      marks: [],
      health: Array(Math.max(1, Math.round(Math.max(w, d) / 2))).fill(1),
    }
  }
  const frame: HouseFrame = { walls: states, roof: walls.find((o) => o.roof)!.roof!, height: walls[0].h }
  for (const o of walls) o.frame = frame
  return frame
}

// Solve the coupled spring network for a small house. Headers meet at the
// four corners. Each roof strip ties the two eaves until it actually drops.
// Only the added weight over openings is included in the demand.
export function houseLoads(frame: HouseFrame, flex = false): FaceLoads[] {
  const { walls, roof, height } = frame
  if (faces.some((f) => walls[f].fractures?.length)) flex = true
  let n = 0
  const offsets = {} as Record<Face, number>
  const output: FaceLoads[] = faces.map((face) => {
    offsets[face] = n
    const capacity = walls[face].health.slice()
    n += capacity.length
    return { face, capacity, load: capacity.map(() => 0), weights: capacity.map(() => 0) }
  })
  if (!output.some((row) => row.capacity.some(Boolean))) return output
  const matrix = system(flex ? 2 * n : n)
  const beams = new Map<Face, ReturnType<typeof bend>>()
  function tie(a: number, b: number, k: number) {
    matrix[a][a] += k
    matrix[b][b] += k
    matrix[a][b] -= k
    matrix[b][a] -= k
  }
  const last = (face: Face) => offsets[face] + walls[face].health.length - 1
  for (const { face, capacity, weights } of output) {
    const start = offsets[face],
      w = walls[face],
      step = sectionWidth(w)
    if (flex)
      beams.set(face, bend(matrix, start, capacity, step, Math.min(w.w, w.d), w.hinges, w.fractures))
    const header = (step * 0.14 * height) / (7.5 * Math.min(w.w, w.d))
    for (const [j, h] of capacity.entries()) {
      const i = start + j
      if (j && !w.fractures?.some((f) => f.span === j - 1)) tie(i - 1, i, 0.21 * (2 / step) ** 2)
      const eave = face === 'North' || face === 'South'
      if (h > 0) matrix[i][i] += 0.45 + 0.55 * h
      else {
        weights[j] = header + (eave && !roof.dropped.has(j) ? 0.03 * step * roof.d : 0)
        matrix[i][matrix.length] += weights[j]
      }
      if (face === 'North' && !roof.dropped.has(j)) tie(i, offsets.South + j, (0.12 * step) / roof.d)
    }
  }
  tie(offsets.North, offsets.West, 0.13)
  tie(last('North'), offsets.East, 0.13)
  tie(offsets.South, last('West'), 0.13)
  tie(last('South'), last('East'), 0.13)
  const live = faces.some((f) => walls[f].fractures) ? detach(matrix, output) : undefined
  const displacement = solve(matrix)
  for (const row of output) row.beam = beams.get(row.face)?.(displacement, live)
  for (const { face, capacity, load } of output)
    for (const [j, h] of capacity.entries()) {
      if (h) load[j] = displacement[offsets[face] + j] * (0.45 + 0.55 * h)
    }
  return output
}

export function loadSnapshot(
  box: Box,
  flex = false,
  plastic = false,
  fracture: boolean | 'localized' = false,
): LoadSnapshot {
  function snapshot(): LoadSnapshot {
    if (!box.frame) return wallLoads(box, box.structure!, flex)
    const faces = houseLoads(box.frame, flex)
    return { ...faces.find((f) => f.face === box.face)!, faces }
  }
  let result = snapshot()
  // Only a change in support or roof load can advance plastic history.
  // Correct all four faces together and solve again for equilibrium.
  if (!plastic) return result
  // Each pass either finishes or severs another span. A rupture starts
  // its own equilibrium solve, even if plastic relaxation hit its cap.
  for (;;) {
    for (let iteration = 0; iteration < 80; iteration++) {
      let changed = false
      if (result.faces) {
        for (const row of result.faces)
          if (row.beam && yieldJoints(row.beam, box.frame!.walls[row.face])) changed = true
      } else if (result.beam) changed = yieldJoints(result.beam, box.structure!)
      if (!changed) break
      result = snapshot()
    }
    if (!fracture) break
    const fail = (beam: Bending, wall: CoverState) =>
      fracture === 'localized'
        ? rupture(beam, wall, box.frame?.height ?? box.h)
        : fractureSpan(beam, wall)
    const broken = result.faces
      ? result.faces.some((row) => row.beam && fail(row.beam, box.frame!.walls[row.face]))
      : result.beam && fail(result.beam, box.structure!)
    if (!broken) break
    result = snapshot()
  }
  return result
}
function solve(matrix: Matrix) {
  const n = matrix.length
  // The connected frame is positive definite while any support survives.
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const ratio = matrix[j][i] / matrix[i][i]
      if (ratio) for (let k = i + 1; k <= n; k++) matrix[j][k] -= ratio * matrix[i][k]
    }
  }
  const displacement = new Float64Array(n)
  for (let i = n - 1; i >= 0; i--) {
    let x = matrix[i][n]
    for (let j = i + 1; j < n; j++) x -= matrix[i][j] * displacement[j]
    displacement[i] = x / matrix[i][i]
  }
  return displacement
}

// A severed group without any surviving support has shed its weight.
// Flood from supports through the remaining ties (including roof and
// corner links), then remove free components before factorization.
function detach(matrix: Matrix, rows: { capacity: number[]; weights: number[] }[]) {
  const n = matrix.length / 2
  const live = rows.flatMap((row) => row.capacity.map((h) => h > 0))
  const queue = live.flatMap((v, i) => (v ? [i] : []))
  for (const i of queue)
    for (let j = 0; j < n; j++)
      if (!live[j] && matrix[i][j] !== 0) {
        live[j] = true
        queue.push(j)
      }
  let index = 0
  for (const row of rows)
    for (let j = 0; j < row.weights.length; j++, index++)
      if (!live[index]) {
        row.weights[j] = 0
        for (const i of [index, index + n]) {
          matrix[i].fill(0)
          matrix[i][i] = 1
        }
      }
  return live
}
