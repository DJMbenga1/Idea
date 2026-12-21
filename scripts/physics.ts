// Same maps and seeds as study.ts. Audit every shot and team inventory.
import assert from 'node:assert/strict'
import { sampleFlight } from '../src/ballistics'
import { castBody } from '../src/body'
import { impactFrame } from '../src/impactView'
import { weapons } from '../src/model'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'

const runs = 24
const totals = {
  rounds: 0,
  malfunctions: 0,
  duds: 0,
  collapsed: 0,
  penetrations: 0,
  deflections: 0,
  closePasses: 0,
  impacts: 0,
  plateStops: 0,
  plateBreaches: 0,
}
const endings: Record<string, number> = {}
for (let i = 0; i < runs; i++) {
  const seed = 42817 + i
  const b = new Battle(toPlan({ ...defaults(), map: i % 4, seed }))
  while (!b.outcome) b.step()
  assert.equal(b.rounds.length, 0)
  totals.collapsed += b.rubble.length
  const stock = new Map<string, number>()
  for (const u of b.units) {
    const label = seed + ' · ' + b.name(u)
    const magazine = weapons[u.s.gun].mag
    for (const n of [u.mag, ...u.spares])
      assert.ok(Number.isInteger(n) && n >= 0 && n <= magazine, label)
    // Compatible magazines can change hands within a team.
    const key = u.side + '/' + u.s.gun
    stock.set(key, (stock.get(key) ?? 0) + u.mag + u.ammo + u.shots + u.duds - 5 * magazine)
    totals.malfunctions += u.jams
    totals.duds += u.duds
    assert.equal(u.shots, u.shotLog.length, label)
    for (const shot of u.shotLog) {
      let energy = 1,
        meters = 0,
        seconds = 0
      for (const p of shot.path) {
        assert.ok(
          p.meters >= meters && p.seconds >= seconds && p.energy <= energy && p.energy >= 0,
          label,
        )
        assert.ok([p.x, p.y, p.z, p.meters, p.seconds].every(Number.isFinite), label)
        meters = p.meters
        seconds = p.seconds
        energy = p.energy
      }
      assert.equal(seconds, shot.seconds, label)
      assert.equal(meters, shot.meters, label)
      meters = seconds = 0
      energy = 1
      for (const [index, c] of shot.contacts.entries()) {
        assert.equal(sampleFlight(shot, c.seconds, index).energy, c.after, label)
        assert.ok(c.seconds >= seconds && c.seconds <= shot.seconds && c.speed > 0, label)
        seconds = c.seconds
        assert.ok(c.before <= energy && c.before >= c.after && c.after >= 0, label)
        assert.ok(c.meters >= meters && c.meters <= shot.meters, label)
        energy = c.after
        meters = c.meters
        if (c.result === 'Penetrated') totals.penetrations++
        if (c.result === 'Deflected') totals.deflections++
      }
      seconds = 0
      for (const pass of shot.closePasses) {
        assert.ok(pass.seconds >= seconds && pass.seconds <= shot.seconds, label)
        assert.ok(pass.gap >= 0 && pass.gap < 2.6, label)
        seconds = pass.seconds
        totals.closePasses++
      }
      const end = shot.contacts.at(-1)
      assert.ok(end && end.tick === shot.endTick && end.tick >= shot.tick && end.tick <= b.tick, label)
      assert.ok(end.result !== 'Penetrated' && end.result !== 'Deflected', label)
      assert.equal(end.seconds, shot.seconds, label)
      assert.equal(sampleFlight(shot, shot.seconds).energy, end.after, label)
      const hit = shot.impact
      assert.equal(!!hit, !!end.outcome, label)
      if (hit) {
        const victim = b.units.find((v) => v.s.id === hit.victim)
        assert.ok(victim && b.name(victim) === hit.name, label)
        assert.equal(!!hit.armor, victim.s.plates, label)
        const frame = impactFrame(hit, false, 220)
        const { x, y, ray, origin, candidates } = frame
        const sample = castBody(hit.strike.body, origin(x, y), ray, 6, candidates(x, y))
        assert.equal(sample?.index, hit.strike.index, label)
        assert.equal(sample?.contact?.zone, hit.strike.contact?.zone, label)
        assert.ok(hit.residual >= 0 && hit.residual <= hit.incident, label)
        if (hit.armor && hit.strike.contact) {
          const { face, zone } = hit.strike.contact
          assert.ok(hit.before != null && hit.before >= hit.armor[face][zone], label)
          assert.notEqual(hit.armor[face], victim.armor[face], label)
          if (hit.residual === 0) totals.plateStops++
          else if (hit.before > 0) totals.plateBreaches++
        } else assert.equal(hit.residual, hit.incident, label)
        totals.impacts++
      }
      endings[end.result] = (endings[end.result] ?? 0) + 1
      totals.rounds++
    }
  }
  for (const v of b.units) {
    const hits = b.units.flatMap((u) => u.shotLog).filter((s) => s.impact?.victim === v.s.id)
    assert.equal(hits.length, v.wounds.length, seed + ' · ' + b.name(v))
    for (const zones of [v.armor.front, v.armor.back]) {
      assert.equal(zones.length, 9)
      assert.ok(zones.every((n) => n >= 0 && n <= 1))
    }
  }
  for (const [key, delta] of stock) assert.equal(delta, 0, seed + ' · side/weapon ' + key)
}
console.log({ runs, ...totals, endings })
