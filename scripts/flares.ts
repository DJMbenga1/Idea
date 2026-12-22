import assert from 'node:assert/strict'
import { defaults, maps, toPlan } from '../src/scenario'
import { Battle, hz } from '../src/sim'

// Vary only the illumination point. The same squads advance under a clear
// night sky with an eastbound wind, with and without the flare.
const results = []
for (const [map, [name]] of maps.entries()) {
  for (const x of [undefined, 28, 50, 72]) {
    const plan = toPlan({ ...defaults({ light: 'Night', weather: 'Clear', wind: 'East' }), map })
    const b = new Battle(plan)
    while (!b.outcome && b.time <= b.duration) {
      if (b.tick === 7 * hz && x != null) assert.ok(b.launchFlare(x, 35))
      b.step()
      for (const u of b.units) assert.ok(Number.isFinite(u.x + u.y + u.blood + u.fatigue))
    }
    assert.ok(b.outcome)
    const events = b.events.filter((e) => e.text.startsWith('Flare ')).map((e) => e.time)
    assert.deepEqual(events, x == null ? [] : [9, 17, 25].filter((t) => t <= b.time))
    results.push({
      name,
      x: x ?? 'Off',
      contact: b.events.find((e) => e.text.includes('Contact,'))?.time,
      shots: b.units.reduce((sum, u) => sum + u.shots, 0),
      outcome: b.outcome,
      seconds: b.time,
    })
  }
}
console.table(results)
