// Run unchanged on the same 16 setups in 0.5.0 and 0.5.1.
import { Battle, hz, type Unit } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { distance } from '../src/arena'

let errors = 0,
  recovered = 0,
  seconds = 0,
  advances = 0,
  following = 0,
  crowded = 0
for (let n = 0; n < 16; n++) {
  const b = new Battle(toPlan({ ...defaults(), seed: 42822 + n, map: (n + 3) % 4 }))
  const unclear = new Map<Unit, number>()
  while (!b.outcome) {
    b.step()
    for (const u of b.units) {
      if (u.down) continue
      const s = u.squad
      // Time from the most recent misunderstanding to the next clear order.
      if (s.lastChange === b.time) {
        if (s.status === 'Unclear') {
          errors++
          unclear.set(u, b.time)
        }
        const start = unclear.get(u)
        if (s.status === 'Linked' && start != null) {
          recovered++
          seconds += b.time - start
          unclear.delete(u)
        }
      }
      // Sample ordinary approaches at 4 Hz. Count each soldier independently.
      if (
        b.tick % (hz / 4) ||
        !u.moving ||
        !u.advancing ||
        u.aid ||
        u.cover ||
        u.target ||
        u.mind.team.leg ||
        distance(u, u.goal) < 10 ||
        b.time - u.lastThreat < 2
      )
        continue
      advances++
      const slot = s.order?.adjusted ?? s.order?.point
      if (slot && u.path.at(-1) === slot) following++
      if (b.units.some((v) => u !== v && v.side === u.side && !v.down && distance(u, v) < 1.5)) crowded++
    }
  }
}
console.table({
  errors,
  recovered,
  meanSeconds: recovered ? seconds / recovered : null,
  advances,
  following,
  crowded,
})
