import assert from 'node:assert/strict'
import { defaults, maps, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'
import { windNames, crossing } from '../src/weather'

// Keep the squads and orders fixed. Each map gets the same transition
// in all four directions, plus a uniform change in calm conditions.
const transitions = [
  ['Day', 'Clear', 'Fog'],
  ['Dusk', 'Fog', 'Rain'],
  ['Night', 'Rain', 'Clear'],
  ['Day', 'Clear', 'Rain'],
] as const
const results = []
for (const [map, [light, weather, change]] of transitions.entries())
  for (const wind of windNames) {
    const start = 5
    const plan = toPlan({
      ...defaults({ weather, light, wind, front: { weather: change, start } }),
      map,
    })
    const b = new Battle(plan)
    while (!b.outcome && b.time <= b.duration) {
      b.step()
      for (const u of b.units) assert.ok(Number.isFinite(u.x + u.y + u.blood + u.fatigue))
      assert.equal(b.time, b.environment!.time)
    }
    assert.ok(b.outcome)
    assert.deepEqual(
      b.events.filter((e) => e.text.startsWith('Weather')).map((e) => e.time),
      [start, start + crossing / 2, start + crossing].filter((t) => t <= b.time),
    )
    results.push({
      map: maps[map][0],
      wind,
      light,
      weather,
      change,
      outcome: b.outcome,
      seconds: b.time,
    })
  }
console.table(results)
