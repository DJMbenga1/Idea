// Vertical displacement and slope at each bay center. Four-by-four
// Euler-Bernoulli elements share both degrees of freedom at interior nodes.
// Game loads use a displacement scale of 10 mm per unit of spring travel.
export type Bending = { sag: number[]; slope: number[]; moment: number[]; step: number }
export type Matrix = Float64Array[]
export const system = (n: number): Matrix => Array.from({ length: n }, () => new Float64Array(n + 1))

export function bend(
  matrix: Matrix,
  start: number,
  capacity: number[],
  step: number,
  thickness: number,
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
    for (const [i, row] of k.entries())
      for (const [j, value] of row.entries()) {
        row[j] = (value * EI) / L ** 3
        matrix[ids[i]][ids[j]] += row[j]
      }
    return { k, ids }
  })
  if (!spans.length) matrix[n + start][n + start] = 1
  return (u: Float64Array): Bending => {
    const sag = capacity.map((_, i) => u[start + i] * 0.01)
    const slope = capacity.map((_, i) => u[n + start + i] * 0.01)
    const moment = capacity.map(() => 0)
    for (const [i, { k, ids }] of spans.entries()) {
      const end = (row: number) => k[row].reduce((sum, c, j) => sum + c * u[ids[j]], 0)
      moment[i] = -end(1)
      moment[i + 1] = end(3)
    }
    return { sag, slope, moment, step }
  }
}
