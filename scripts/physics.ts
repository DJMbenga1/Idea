// Same maps and seeds as study.ts. Audit every shot and team inventory.
import assert from 'node:assert/strict'
import { sectionWidth, type CoverDamage } from '../src/destruction'
import { sampleFlight } from '../src/ballistics'
import { castBody } from '../src/body'
import { impactFrame } from '../src/impactView'
import type { Cartridge } from '../src/feed'
import { weapons } from '../src/model'
import { defaults, toPlan } from '../src/scenario'
import { Battle } from '../src/sim'

const runs = 24
const totals = {
  rounds: 0,
  malfunctions: 0,
  duds: 0,
  reloads: 0,
  retainedShots: 0,
  magazines: 0,
  roofContacts: 0,
  punctures: 0,
  cracks: 0,
  flowChecks: 0,
  flowCells: 0,
  clottedChannels: 0,
  headerFalls: 0,
  fracturedHeaders: 0,
  splits: 0,
  channels: 0,
  priorChannels: 0,
  debrisContacts: 0,
  plasticSnapshots: 0,
  coverContacts: 0,
  chipped: 0,
  grazes: 0,
  boneContacts: 0,
  organContacts: 0,
  fallsWithCollisions: 0,
  wallFailures: 0,
  roofFailures: 0,
  fragments: 0,
  debrisHits: 0,
  stoneSections: 0,
  houseSections: 0,
  millSections: 0,
  layers: 0,
  wornContacts: 0,
  crates: 0,
  penetrations: 0,
  deflections: 0,
  closePasses: 0,
  impacts: 0,
  through: 0,
  multiple: 0,
  multiplePeople: 0,
  crossWall: 0,
  plateStops: 0,
  plateBreaches: 0,
}
const endings: Record<string, number> = {}
for (let i = 0; i < runs; i++) {
  const seed = 42817 + i
  const b = new Battle(toPlan({ ...defaults(), map: i % 4, seed }))
  // Keep the original issue list. Every cartridge must end up in exactly
  // one place, even across a transfer, an interrupted swap or a stoppage.
  const issued = new Map(
    b.units.flatMap((u) =>
      [u.inserted!, ...u.spares].map(
        (m) => [m.id, { side: u.side, gun: u.s.gun, capacity: weapons[u.s.gun].mag }] as const,
      ),
    ),
  )
  assert.equal(issued.size, b.units.length * 5)
  totals.magazines += issued.size
  while (!b.outcome) b.step()
  const counts = new Map<string, number>()
  const debrisCounts = b.collapses.map(() => 0)
  const consumed = new Map<string, Set<number>>()
  function account(round: Cartridge, side: number, gun: number) {
    const { source, number } = round
    const m = issued.get(source)
    assert.ok(m && m.gun === gun && m.side === side, source)
    assert.ok(Number.isInteger(number) && number > 0 && number <= m.capacity, source)
    const set = consumed.get(source) ?? new Set<number>()
    assert.ok(!set.has(number), seed + ' · duplicate ' + source + ' #' + number)
    set.add(number)
    consumed.set(source, set)
  }
  for (const e of b.weaponEvents) {
    if (e.kind === 'Reload') totals.reloads++
    if (e.kind === 'Dropped') {
      assert.ok(issued.has(e.magazine) && !counts.has(e.magazine) && !e.rounds)
      counts.set(e.magazine, 0)
    }
    if (e.kind === 'Misfire') {
      const u = b.units.find((v) => v.s.id === e.soldier)!
      account(e.round, u.side, u.s.gun)
    }
  }
  assert.equal(b.rounds.length, 0)
  const history = new Map<string, CoverDamage[]>()
  const openings = new Set(b.rubble)
  const stock = new Map<string, number>()
  for (const u of b.units) {
    let lost = 0
    for (const { flow } of u.wounds)
      if (flow) {
        assert.ok(flow.retained.every((q) => q >= 0 && Number.isFinite(q)))
        assert.ok(Math.abs(flow.lost - flow.drained - flow.retained.reduce((s, v) => s + v, 0)) < 1e-7)
        lost += flow.lost
        assert.ok(flow.path && flow.path.edges.length === flow.capacity.length + 1)
        assert.ok(flow.path.bound.every((v, i) => v >= 0 && v <= flow.retained[i] + 1e-10))
        assert.ok(flow.path.seal >= 0 && flow.path.seal <= 1 + 1e-10)
        totals.flowCells += flow.retained.length
        if (flow.path.bound.some((v) => v > 0)) totals.clottedChannels++
        totals.flowChecks++
      }
    assert.ok(Math.abs(lost + u.blood - 100) < 1e-7)
    const label = seed + ' · ' + b.name(u)
    const magazine = weapons[u.s.gun].mag
    for (const m of [...u.spares, ...(u.inserted ? [u.inserted] : [])]) {
      const origin = issued.get(m.id)
      assert.ok(origin && origin.side === u.side && origin.gun === u.s.gun && !counts.has(m.id), label)
      assert.ok(Number.isInteger(m.rounds) && m.rounds >= 0 && m.rounds <= magazine, label)
      counts.set(m.id, m.rounds)
    }
    assert.ok(!u.chamber || !u.blockedRound, label)
    if (u.chamber) account(u.chamber, u.side, u.s.gun)
    if (u.blockedRound) account(u.blockedRound, u.side, u.s.gun)
    assert.equal(!!u.blockedRound, u.fault === 'Feed jam', label)
    assert.equal(
      b.weaponEvents.filter((e) => e.soldier === u.s.id && e.kind === 'Misfire').length,
      u.duds,
      label,
    )
    // Compatible magazines can change hands within a team.
    const key = u.side + '/' + u.s.gun
    stock.set(key, (stock.get(key) ?? 0) + u.mag + u.ammo + u.shots + u.duds - 5 * magazine)
    totals.malfunctions += u.jams
    totals.duds += u.duds
    assert.equal(u.shots, u.shotLog.length, label)
    const enemyIds = new Set(b.units.filter((v) => v.side !== u.side).map((v) => v.s.id))
    assert.equal(
      u.shotLog.filter((shot) => shot.impacts?.some((h) => h.strike.response && enemyIds.has(h.victim)))
        .length,
      u.hits,
      label,
    )
    for (const [number, shot] of u.shotLog.entries()) {
      account(shot.feed.round, u.side, u.s.gun)
      if (shot.feed.round.source !== shot.feed.inserted) totals.retainedShots++
      else assert.equal(shot.feed.round.number + shot.feed.rounds, magazine, label)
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
        if (c.fragment) {
          const { fall, piece, impulse } = c.fragment
          const event = b.collapses[fall]
          assert.ok(
            event &&
              event.fragments[piece] &&
              event.tick <= c.tick &&
              impulse > 0 &&
              Number.isFinite(impulse),
            label,
          )
          const split = c.fragment.split
          if (split) {
            assert.ok(
              split.mass > 0 &&
                split.other != null &&
                event.fragments[split.other] &&
                split.fraction > 0 &&
                split.fraction < 1,
            )
            assert.ok(split.cut && split.work! > split.limit! && split.cut.length > 0)
            const [a, b] = split.cut.pieces
            assert.ok(Math.abs(split.fraction - a.area / (a.area + b.area)) < 1e-10)
            totals.splits++
          }
          debrisCounts[fall]++
          totals.debrisContacts++
        }
        if (c.roof) {
          const hole = c.roof.hole
          if (c.result === 'Deflected') assert.equal(hole, undefined, label)
          else {
            assert.ok(hole && hole.radius > 0 && hole.depth > 0 && hole.number > 0, label)
            assert.ok(hole.depth + 1e-8 >= c.material!.layers.reduce((n, l) => n + l.traveled, 0), label)
            assert.ok(hole.profile?.radii.every((r) => r > 0))
            totals.cracks += hole.cracks!.length
            totals.punctures++
          }
          totals.roofContacts++
          assert.ok(
            c.material?.layers.every((l) => ['Tile', 'Timber'].includes(l.name)),
            label,
          )
        }
        if (c.thickness != null) {
          const m = c.material
          assert.ok(m && m.strength > 0 && m.strength <= 1 && m.layers.length, label)
          assert.ok(
            m.layers.every((l) => l.length > 0 && l.absorbed >= 0 && l.cost > 0),
            label,
          )
          assert.ok(Math.abs(m.layers.reduce((n, l) => n + l.length, 0) - c.thickness) < 1e-8, label)
          assert.ok(
            Math.abs(m.layers.reduce((n, l) => n + l.absorbed, 0) + c.after - c.before) < 1e-8,
            label,
          )
          for (const l of m.layers) assert.ok(l.traveled >= 0 && l.traveled <= l.length, label)
          const traveled = m.layers.reduce((n, l) => n + l.traveled, 0)
          if (c.result === 'Deflected') assert.equal(traveled, 0, label)
          if (c.result === 'Penetrated') assert.ok(Math.abs(traveled - c.thickness) < 1e-8, label)
          if (m.chipping > 0) totals.chipped++
          totals.layers += m.layers.length
          if (m.strength < 1) totals.wornContacts++
        }
        if (['wood', 'stone', 'masonry', 'house'].includes(c.surface)) {
          const d = c.damage
          assert.ok(d && d.before > 0 && d.before <= 1, label)
          const after = d.health[d.section]
          assert.ok(after >= 0 && after < d.before, label)
          assert.equal(c.remaining, after, label)
          assert.deepEqual(
            d.marks.at(-1),
            { x: c.x, y: c.y, height: c.z - d.base, section: d.section },
            label,
          )
          assert.equal(c.material!.strength < 1, d.before < 1, label)
          const key = [d.x, d.y, d.w, d.d].join(',')
          const contacts = history.get(key) ?? []
          contacts.push(d)
          history.set(key, contacts)
          totals.coverContacts++
          if (!after) {
            const gap = b.rubble.find(
              (r) => r.shooter === u.s.id && r.shot === number && r.contact === index,
            )
            assert.ok(gap && openings.delete(gap), label)
            assert.equal(gap.tick, c.tick, label)
            assert.equal(gap.kind, c.surface, label)
            assert.equal(gap.face, d.face, label)
            const step = sectionWidth(d)
            const along = d.w >= d.d
            assert.deepEqual(
              [gap.x, gap.y, gap.w, gap.d],
              along
                ? [d.x + step * d.section, d.y, step, d.d]
                : [d.x, d.y + step * d.section, d.w, step],
              label,
            )
            if (c.surface === 'wood') totals.crates++
            else if (c.surface === 'house') totals.houseSections++
            else if (c.surface === 'masonry') totals.millSections++
            else totals.stoneSections++
          }
        }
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
      assert.ok(
        end.result !== 'Through' && end.result !== 'Penetrated' && end.result !== 'Deflected',
        label,
      )
      assert.equal(end.seconds, shot.seconds, label)
      assert.equal(sampleFlight(shot, shot.seconds).energy, end.after, label)
      const hits = shot.impacts ?? []
      assert.equal(shot.impact, hits[0], label)
      assert.equal(hits.length, shot.contacts.filter((c) => c.outcome).length, label)
      if (hits.length > 1) totals.multiple++
      if (new Set(hits.map((h) => h.victim)).size > 1) totals.multiplePeople++
      const lastExit = new Map<number, number>()
      for (const hit of hits) {
        const response = hit.strike.response
        if (response) {
          assert.ok(
            response.peak >= 0 && response.peak <= response.length * 0.22 && response.rise > 0,
            label,
          )
          const channel = response.channel
          if (channel) {
            assert.ok(
              channel.length > 0 &&
                channel.radius > 0 &&
                Math.abs(Math.hypot(...channel.axis) - 1) < 1e-8,
              label,
            )
            assert.ok(hit.residual > 0, label)
            assert.ok(channel.profile?.radii.every((v) => v > 0 && Number.isFinite(v)))
            totals.channels++
          }
        } else
          assert.ok(
            hit.strike.tissue?.track?.layers.every((l) => l.kind === 'Channel'),
            label,
          )
        const contact = shot.contacts[hit.contactIndex]
        assert.ok(contact?.outcome && contact.meters + 1e-6 >= (lastExit.get(hit.victim) ?? 0), label)
        if (contact.result === 'Through') {
          totals.through++
          assert.ok(contact.after > 0 && contact.after === hit.strike.tissue?.track?.remainder, label)
          lastExit.set(hit.victim, contact.meters + hit.strike.tissue!.depth)
        } else assert.equal(contact.after, 0, label)
        const victim = b.units.find((v) => v.s.id === hit.victim)
        assert.ok(victim && b.name(victim) === hit.name, label)
        assert.equal(!!hit.armor, victim.s.plates, label)
        const frame = impactFrame(hit, false, 220)
        const { x, y, ray, origin, candidates } = frame
        const sample = castBody(hit.strike.body, origin(x, y), ray, 6, candidates(x, y))
        if (hits.find((h) => h.victim === hit.victim) === hit) {
          assert.equal(sample?.index, hit.strike.index, label)
          assert.equal(sample?.contact?.zone, hit.strike.contact?.zone, label)
        } else {
          // A later entry can be occluded by the preceding limb in projection.
          const entry = frame.project(hit.strike.point)
          assert.ok(Math.abs(entry.x - x) + Math.abs(entry.y - y) < 1e-8, label)
          assert.ok(sample, label)
        }
        assert.ok(hit.residual >= 0 && hit.residual <= hit.incident, label)
        if (hit.armor && hit.strike.contact) {
          const { face, zone } = hit.strike.contact
          assert.ok(hit.before != null && hit.before >= hit.armor[face][zone], label)
          assert.notEqual(hit.armor[face], victim.armor[face], label)
          if (hit.residual === 0) totals.plateStops++
          else if (hit.before > 0) totals.plateBreaches++
        } else assert.equal(hit.residual, hit.incident, label)
        if (hit.residual) {
          const t = hit.strike.tissue
          assert.ok(t && t.depth > 0 && t.depth < 2, label)
          assert.ok(t.track && t.track.traveled > 0 && t.track.traveled <= t.depth + 1e-8, label)
          let depth = 0,
            balance = hit.residual
          for (const layer of t.track.layers) {
            assert.ok(
              Math.abs(layer.start - depth) < 1e-8 &&
                layer.end > layer.start &&
                (layer.kind === 'Channel' ? layer.absorbed === 0 : layer.absorbed > 0),
              label,
            )
            if (layer.kind === 'Channel') totals.priorChannels++
            depth = layer.end
            balance -= layer.absorbed
          }
          assert.equal(depth, t.track.traveled, label)
          assert.ok(Math.abs(balance - t.track.remainder) < 1e-8 && t.track.remainder >= 0, label)
          if (t.track.layers.some((l) => l.kind === 'Organ')) totals.organContacts++
          if (t.graze) totals.grazes++
          if (t.bone) totals.boneContacts++
        } else assert.equal(hit.strike.tissue, undefined, label)
        totals.impacts++
      }
      endings[end.result] = (endings[end.result] ?? 0) + 1
      totals.rounds++
    }
  }
  assert.equal(counts.size, issued.size)
  for (const [id, { capacity }] of issued) {
    const fed = capacity - counts.get(id)!
    const used = consumed.get(id)
    assert.equal(used?.size ?? 0, fed, id)
    for (let n = 1; n <= fed; n++) assert.ok(used!.has(n), id)
  }
  assert.equal(openings.size, 0)
  for (const [fall, e] of b.collapses.entries()) {
    assert.equal(e.shotHits ?? 0, debrisCounts[fall])
    const { shooter, shot, contact, tick } = e.source
    const c = b.units.find((u) => u.s.id === shooter)!.shotLog[shot].contacts[contact]
    assert.equal(c.tick, tick)
    assert.ok(c.damage && e.tick >= tick)
    if (e.contacts > 0) totals.fallsWithCollisions++
    if (e.loads) {
      const sum = (v: number[]) => v.reduce((a, x) => a + x, 0)
      const walls = e.loads.faces ?? [e.loads]
      for (const { beam, capacity } of walls)
        if (beam) {
          for (const data of [beam.sag, beam.slope, beam.moment])
            assert.ok(data.length === capacity.length && data.every(Number.isFinite))
        }
      for (const row of walls)
        if (row.beam?.plasticRotation)
          assert.ok(
            row.beam.plasticRotation.length === row.capacity.length &&
              row.beam.plasticRotation.every((x) => Number.isFinite(x) && Math.abs(x) <= 0.04),
          )
      if (walls.some((row) => row.beam?.plasticRotation?.some(Boolean))) totals.plasticSnapshots++
      if (walls.some((w) => w.beam?.fractures?.length)) totals.fracturedHeaders++
      for (const wall of walls)
        for (const fracture of wall.beam?.fractures ?? []) {
          assert.ok(fracture.at != null && fracture.at > 0 && fracture.at < 1)
          assert.ok(fracture.demand > fracture.limit)
          assert.equal(wall.beam!.demand[fracture.span], 0)
        }
      if (walls.length > 1) totals.crossWall++
      assert.ok(
        Math.abs(sum(walls.flatMap((row) => row.load)) - sum(walls.flatMap((row) => row.weights))) <
          1e-8,
      )
      if (e.support) {
        assert.equal(e.loads.capacity[e.section], e.support.before)
        assert.equal(e.loads.load[e.section], e.support.load)
      }
    }
    if (e.cause === 'Impact') assert.equal(c.remaining, 0)
    if (e.cause === 'Support') {
      assert.ok(e.support && e.support.before < e.support.load && e.tick > tick)
      totals.wallFailures++
    }
    if (e.cause === 'Roof') totals.roofFailures++
    if (e.cause === 'Header') totals.headerFalls++
    assert.equal(
      e.settled != null,
      e.fragments.every((p) => p.resting),
    )
    for (const p of e.fragments) {
      assert.ok(Number.isFinite(p.x + p.y + p.z) && p.mass > 0)
      assert.ok(p.rotation && Math.abs(Math.hypot(...p.rotation) - 1) < 1e-8)
      assert.ok([p.rollRate, p.pitchRate, p.spin].every(Number.isFinite))
      if (p.resting) assert.equal(Math.hypot(p.rollRate!, p.pitchRate!, p.spin), 0)
    }
    totals.fragments += e.fragments.length
    totals.debrisHits += e.strikes.length
  }
  for (const contacts of history.values()) {
    // Strike order comes from the simulation, independent of roster order.
    contacts.sort((a, b) => a.marks.length - b.marks.length)
    const last = contacts.at(-1)!
    const health = last.health.map(() => 1)
    for (const [j, d] of contacts.entries()) {
      assert.equal(d.marks.length, j + 1)
      assert.deepEqual(d.marks, last.marks.slice(0, j + 1))
      assert.equal(d.before, health[d.section])
      health[d.section] = d.health[d.section]
      assert.deepEqual(d.health, health)
      // Include each delayed break after the last mark it observed. No
      // bullet is invented when a neighboring section loses support.
      for (const { support, section } of b.collapses) {
        if (support?.wall.x !== d.x || support.wall.y !== d.y || support.marks !== d.marks.length)
          continue
        assert.equal(health[section], support.before)
        health[section] = 0
      }
    }
    const fragments = b.boxes.filter(
      ({ structure: s }) => s?.x === last.x && s.y === last.y && s.w === last.w && s.d === last.d,
    )
    const step = sectionWidth(last)
    for (const [j, hp] of health.entries()) {
      const x = last.x + (last.w >= last.d ? (j + 0.5) * step : last.w / 2)
      const y = last.y + (last.d > last.w ? (j + 0.5) * step : last.d / 2)
      const standing = fragments.filter((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.d)
      assert.equal(standing.length, hp > 0 ? 1 : 0)
    }
  }
  for (const v of b.units) {
    const hits = b.units
      .flatMap((u) => u.shotLog)
      .flatMap((s) => s.impacts ?? [])
      .filter((h) => h.victim === v.s.id)
    assert.equal(hits.length, v.wounds.length, seed + ' · ' + b.name(v))
    for (const zones of [v.armor.front, v.armor.back]) {
      assert.equal(zones.length, 9)
      assert.ok(zones.every((n) => n >= 0 && n <= 1))
    }
  }
  for (const [key, delta] of stock) assert.equal(delta, 0, seed + ' · side/weapon ' + key)
}
console.log({ runs, ...totals, endings })
