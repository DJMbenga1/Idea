// Vertical displacement and slope at each bay center. Four-by-four
// Euler-Bernoulli elements share both degrees of freedom at interior nodes.
// Game loads use a displacement scale of 10 mm per unit of spring travel.
export type Bending = {
  sag: number[]
  slope: number[]
  moment: number[]
  step: number
  plasticRotation?: number[]
}
export type Matrix = Float64Array[]
export const system = (n: number): Matrix => Array.from({ length: n }, () => new Float64Array(n + 1))

export function bend(
  matrix: Matrix,
  start: number,
  capacity: number[],
  step: number,
  thickness: number,
  hinges?: number[],
) {
  const n = matrix.length / 2
  const spans = capacity.slice(1).map((h, j) => {
    const a = start + j,
      L = step
    // A damaged joint retains the header's own stiffness.
    const EI = 0.032 * (thickness / 0.42) ** 3 * (0.55 + 0.45 * Math.min(h, capacity[j]))
    const k = [
      [12, 6 * L, -12, 6 * L],
      [6 * L, 4 * L * L, -6 * L, 2 * L * L],
      [-12, -6 * L, 12, -6 * L],
      [6 * L, 2 * L * L, -6 * L, 4 * L * L],
    ]
    const ids = [a, n + a, a + 1, n + a + 1]
    // A yielded joint has two different unloaded tangents. Split its
    // permanent change of slope between the two adjoining elements.
    const offset = [0, (hinges?.[j] ?? 0) / 2, 0, -(hinges?.[j + 1] ?? 0) / 2]
    for (const [i, row] of k.entries())
      for (const [j, value] of row.entries()) {
        row[j] = (value * EI) / L ** 3
        matrix[ids[i]][ids[j]] += row[j]
        if (offset[j]) matrix[ids[i]][matrix.length] -= row[j] * offset[j]
      }
    return { k, ids, offset }
  })
  if (!spans.length) matrix[n + start][n + start] = 1
  return (u: Float64Array): Bending => {
    const sag = capacity.map((_, i) => u[start + i] * 0.01)
    const slope = capacity.map((_, i) => u[n + start + i] * 0.01)
    const moment = capacity.map(() => 0)
    for (const [i, { k, ids, offset }] of spans.entries()) {
      const end = (row: number) => k[row].reduce((sum, c, j) => sum + c * (u[ids[j]] + offset[j]), 0)
      moment[i] = -end(1)
      moment[i + 1] = end(3)
    }
    return {
      sag,
      slope,
      moment,
      step,
      ...(hinges ? { plasticRotation: hinges.map((v) => v * 0.01) } : {}),
    }
  }
}

// Elastic predictor / plastic correction. The growing yield limit models
// hardening. Below that limit unloading is elastic and preserves the set.
export function yieldJoints(beam: Bending, wall: import('./arena').CoverState) {
  const section = Math.min(wall.w, wall.d) / 0.42
  const scale = (0.032 * section ** 3) / beam.step
  let changed = false
  for (let i = 1; i < beam.moment.length - 1; i++) {
    const m = beam.moment[i]
    const rest = wall.hinges?.[i] ?? 0
    const limit = 0.005 * section ** 2 * (0.55 + 0.45 * wall.health[i])
    const excess = Math.abs(m) - limit - 0.5 * scale * Math.abs(rest)
    if (excess < 1e-9) continue
    const next = Math.max(-4, Math.min(4, rest + (Math.sign(m) * excess) / (4 * scale)))
    if (next === rest) continue
    wall.hinges ??= wall.health.map(() => 0)
    wall.hinges[i] = next
    changed = true
  }
  return changed
}
