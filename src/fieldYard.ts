// What the company brings home from an operation: only what men in the field
// did to and for each other. Read once from the finished battle.
import { record, type Happening } from './annals'
import type { Company } from './campaign'
import { stir } from './feelings'
import { dealer, last, type Soldier } from './model'
import { affinity } from './social'
import type { Unit } from './sim'

export function reckonField(c: Company, units: Unit[]) {
  const day = c.day
  const r = c.reports[0]
  if (!r) return
  const place = r.record.plan.mission.name
  const field = units.filter((u) => !u.reserve)
  const home = (id: number) => c.team.find((s) => s.id === id)
  const present = c.team.filter((s) => field.some((u) => u.s.id === s.id))
  const enter = (e: Omit<Happening, 'id' | 'day' | 'place' | 'kind'> & { kind?: Happening['kind'] }) =>
    record(c, { kind: 'Field', ...e, day, place })
  // Look for the last thing that happened to a man before he died. If one of
  // his own had just hit him, the two belong together.
  const shots = new Map<number, Happening>()
  for (const u of field)
    for (const id of new Set(u.friendlyHits)) {
      const shooter = field.find((v) => v.s.id === id)
      if (!shooter) continue
      const grudge = u.feud?.peer === id || shooter.feud?.peer === u.s.id
      const meant = grudge && shooter.feud?.outcome === 'Fired'
      const e = enter({
        tag: 'shotOwn',
        by: id,
        to: u.s.id,
        title: last(shooter.s) + (meant ? ' shoots ' : ' hits ') + last(u.s),
        text: meant
          ? 'He took his time over it. Nobody who saw it has called it an accident.'
          : 'It was one of ours. It does not take long for a thing like that to get round.',
        weight: 3,
      })
      shots.set(u.s.id, e)
      const a = home(id),
        b = home(u.s.id)
      if (b)
        stir(c, b, day, 'ownShot', 'to be hit by ' + last(shooter.s) + ' at ' + place, {
          peer: id,
          event: e.id,
        })
      if (a && !meant)
        stir(c, a, day, 'shotOwn', 'over the round that hit ' + last(u.s), { peer: u.s.id, event: e.id })
    }
  for (const u of field) {
    if (!u.dead) continue
    const e = enter({
      kind: 'Death',
      tag: 'death',
      by: u.s.id,
      title: u.s.name + ' is killed',
      text:
        'Operation ' +
        place +
        '. ' +
        (u.s.ops
          ? 'It was his ' + ordinal(u.s.ops + 1) + ' time out with the company.'
          : 'It was his first time out.'),
      because: shots.get(u.s.id)?.id,
      weight: 3,
    })
    for (const s of c.team)
      if (present.includes(s) || affinity(s, u.s.id) >= 20)
        stir(c, s, day, 'death', 'when ' + last(u.s) + ' was killed at ' + place, {
          peer: u.s.id,
          event: e.id,
        })
  }
  const pairs = new Set<string>()
  for (const u of field)
    for (const id of [u.evacuatedBy, u.treatedBy]) {
      if (id == null || id === u.s.id || pairs.has(id + '-' + u.s.id)) continue
      const carrier = field.find((v) => v.s.id === id)
      if (!carrier) continue
      pairs.add(id + '-' + u.s.id)
      const carried = u.evacuatedBy === id
      const e = enter({
        tag: 'rescue',
        by: id,
        to: u.s.id,
        title:
          last(carrier.s) +
          (carried ? ' brings ' + last(u.s) + ' out' : ' stops ' + last(u.s) + '’s bleeding'),
        text: carried
          ? 'He went out for him and came back with him. Neither of them has said anything about it that was not about boots.'
          : 'He knelt on the wound and talked about football until it slowed.',
        weight: carried ? 3 : 2,
      })
      const a = home(id),
        b = home(u.s.id)
      if (a && !u.dead)
        stir(c, a, day, 'rescuing', 'to have got to ' + last(u.s) + ' in time', {
          peer: u.s.id,
          event: e.id,
        })
      if (b)
        stir(c, b, day, 'rescued', 'that ' + last(carrier.s) + ' came for him', {
          peer: id,
          event: e.id,
        })
    }
  for (const u of field) {
    const s = home(u.s.id)
    if (!s) continue
    if (u.breakdowns) {
      const e = enter({
        tag: 'broke',
        by: s.id,
        title: last(s) + ' breaks',
        text: 'He could not make his hands do anything. He got up again afterwards, which is the part he leaves out.',
        weight: 1,
      })
      stir(c, s, day, 'broke', 'about how he was at ' + place, { event: e.id })
    }
    if (u.kills && dealer(c.seed, day, s.id * 61 + 0x5).rng() < (s.kills <= u.kills ? 1 : 0.3))
      stir(c, s, day, 'killing', killed(s, u), {})
  }
  if (!present.length) return
  const won = r.outcome === 'Secured'
  const e = enter({
    tag: won ? 'won' : 'lost',
    by: present[0].id,
    also: present.slice(1).map((s) => s.id),
    title: place + (won ? ' is secured' : ' · ' + r.outcome.toLowerCase()),
    text: won
      ? 'They walked back in, asked what there was to eat, and were told.'
      : 'They came in by twos and threes and nobody asked them anything.',
    weight: 1,
  })
  for (const s of present)
    stir(c, s, day, won ? 'won' : 'lost', (won ? 'to come back from ' : 'about ') + place, {
      event: e.id,
    })
}
const killed = (s: Soldier, u: Unit) =>
  s.kills <= u.kills ? 'over the first man he killed here' : 'over a man he killed'
const ordinal = (n: number) => {
  const tail = n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return n + tail
}
