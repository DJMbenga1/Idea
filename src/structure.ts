import type { Box, CoverState } from './arena'
import { sectionWidth } from './destruction'

// Relative game loads. Treat the surviving wall as vertical springs
// connected by a continuous header. The unsupported weight of each bay
// travels through the header, including across more than one missing bay.
export function wallLoads(box: Box, wall: CoverState) {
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
  if (first < 0 || !weights.some(Boolean)) return { capacity, load, weights }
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
export type LoadSnapshot = ReturnType<typeof wallLoads>
