import assert from 'node:assert/strict'
import { inside, storey } from '../src/arena'
import { currentRules } from '../src/model'
import { defaults, maps, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'

// Vary only the environment. Keep the roster, starting orders, objective
// and seed fixed so changes in timing and distance can be compared directly.
const results = []
for (const light of ['Day', 'Dusk', 'Night'] as const)
  for (const weather of ['Clear', 'Rain', 'Fog'] as const)
    for (const [map, [name]] of maps.entries()) {
      const b = new Battle(toPlan({ ...defaults({ light, weather }), map }))
      assert.equal(b.rules, currentRules)
      const env = b.environment!
      let stairs = 0,
        heard = 0,
        smoke = 0
      while (!b.outcome && b.time <= b.duration) {
        b.step()
        smoke = Math.max(smoke, env.smoke.size)
        for (const u of b.units) {
          assert.ok(Number.isFinite(u.x + u.y + u.blood + u.fatigue))
          for (const sound of u.mind.heard) {
            if (sound.time !== b.time) break
            assert.ok(Number.isFinite(sound.x + sound.y) && sound.error > 0)
            heard++
          }
          if (!u.lift) continue
          assert.ok(u.lift <= storey && env.stairs.some((s) => inside(s.home, u)))
          if (u.stair) stairs++
        }
      }
      assert.ok(b.outcome)
      const contact = b.events.find((e) => e.text.includes('Contact,'))
      results.push({
        name,
        light,
        weather,
        first: contact?.time,
        range: contact?.text.split(', ')[1],
        shots: b.units.reduce((n, u) => n + u.shots, 0),
        doors: env.open.length,
        heard,
        stairs: stairs > 0,
        smoke,
        breaches: b.rubble.length,
        outcome: b.outcome,
        seconds: b.time,
      })
    }

console.table(results)
assert.ok(results.some((r) => r.doors && r.stairs))
assert.ok(results.some((r) => r.smoke))
assert.ok(results.some((r) => r.heard))
assert.ok(results.some((r) => r.breaches))
