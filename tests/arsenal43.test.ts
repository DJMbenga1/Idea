import assert from 'node:assert/strict'
import test from 'node:test'
import { distance, Paths } from '../src/arena'
import { callings, dealCallings, pouch, type Calling } from '../src/callings'
import { advance, campaignPlan, createCompany, hire, offers } from '../src/campaign'
import { daylight } from '../src/environment'
import type { Opponent } from '../src/factions'
import { loadKg } from '../src/handling'
import { hasHazard } from './hazardProbe'
import { addAsset, issued, outfitted, spec, toggleIssue } from '../src/logistics'
import { listings } from '../src/market'
import {
  acceptsMagazine,
  drilledPatrol,
  patrolKit,
  patrolKits,
  soldierRole,
  standardWeapons,
  weaponFamily,
  weapons,
  type Mission,
} from '../src/model'
import {
  advanceOrdnance,
  choking,
  considerKit,
  detonate,
  flash,
  gasLife,
  grenadeKinds,
  specialKinds,
  type Special,
} from '../src/ordnance'
import { startingPost } from '../src/patrolTactics'
import { checkIn } from '../src/returns'
import { defaults, toPlan } from '../src/scenario'
import { fieldNote } from '../src/shortwave'
import { Battle, hz, resume } from '../src/sim'
import { patrolStance } from '../src/stance'

const orders = { route: 'Center', start: 'Balanced', reserve: 0 } as const
const open = (rules: '0.42.0' | '0.43.0' = '0.43.0') =>
  new Battle(toPlan(defaults(daylight), true), rules)

// One man of each side on bare ground, and everybody else out of the way.
function duel(gap: number) {
  const b = open()
  b.boxes = []
  b.paths = new Paths([])
  const u = b.units.find((v) => !v.side && !v.reserve)!
  const foe = b.units.find((v) => v.side && !v.reserve)!
  b.units.forEach((v, i) => Object.assign(v, { x: 6, y: 4 + i * 1.5, frags: 0, smokes: 0 }))
  Object.assign(u, { x: 40, y: 35, face: 0, stress: 5, nextThrow: 0 })
  Object.assign(foe, {
    x: 40 + gap,
    y: 35,
    face: Math.PI,
    stress: 5,
    stance: 'Standing',
    cover: undefined,
  })
  return { b, u, foe }
}
// Real signed work, a few days in.
function signed(seeds: number) {
  const list: { c: ReturnType<typeof createCompany>; m: Mission }[] = []
  for (let seed = 1; seed <= seeds; seed++) {
    const c = createCompany(seed * 613)
    c.funds = 90000
    for (let i = 0; i < 2; i++) {
      for (const s of [...c.pool]) hire(c, s.id)
      advance(c)
    }
    for (const m of offers(c)) list.push({ c, m })
  }
  return list
}
const work = signed(14)

test('each class has three more weapons that keep its magazines and its job', () => {
  assert.equal(weapons.length, 22)
  for (let family = 0; family < 4; family++) {
    const added = weapons.map((_, i) => i).filter((i) => i >= 10 && weaponFamily(i) === family)
    assert.equal(added.length, 3)
    for (const i of added) {
      assert.equal(weapons[i].mag, standardWeapons[family].mag)
      assert.equal(soldierRole({ gun: i }), soldierRole({ gun: family }))
      assert.ok(acceptsMagazine(i, family))
      assert.ok(spec({ slot: 'Weapon', model: i }).name.length > 0)
    }
  }
  assert.equal(new Set(weapons.map((w) => w.name)).size, weapons.length)
})

test('dealers sell the new weapons and grenades without changing the older lots', () => {
  const c = createCompany(99)
  const guns = new Set<number>(),
    grenades = new Set<number>()
  for (let n = 0; n < 4; n++) {
    const list = listings(c, n)
    const added = list.filter((o) => {
      const lot = Number(o.key.split('-')[2])
      return lot >= 50 && lot < 100
    })
    assert.equal(added.length, n ? 6 : 2)
    for (const o of added) (o.slot === 'Weapon' ? guns : grenades).add(o.model)
    // Older lots come first and hold none of the new models.
    for (const o of list.slice(0, list.length - added.length))
      if (o.slot === 'Weapon') assert.ok(o.model < 4)
      else if (o.slot === 'Grenade') assert.ok(o.model < 2)
    assert.equal(new Set(list.map((o) => o.key)).size, list.length)
  }
  assert.deepEqual(
    [...guns].sort((a, b) => a - b),
    Array.from({ length: 12 }, (_, i) => i + 10),
  )
  assert.deepEqual([...grenades].sort(), [2, 3, 4, 5])
})

test('issued grenades reach the battle, add their weight and only the unused ones come back', () => {
  const { c } = work[0]
  const s = c.team[0]
  for (const [model, g] of grenadeKinds.entries()) {
    if (model < 2) continue
    const item = addAsset(c, 'Grenade', 'Test', model)
    toggleIssue(c, s.id, item.id)
    assert.ok(issued(c, s.id).includes(item), g.name)
    assert.equal(outfitted(c, s).equipment!.specials![g.kind as Special], 1)
    const b = new Battle({ ...orders, mission: work[0].m, team: [outfitted(c, s)] }, '0.43.0')
    const u = b.allies[0]
    assert.equal(u.specials[g.kind as Special], 1)
    const kg = loadKg(u)
    u.specials[g.kind as Special] = 0
    assert.ok(Math.abs(kg - loadKg(u) - g.kg) < 1e-8)
    checkIn(c, b, [u])
    assert.ok(!issued(c, s.id).includes(item), g.name + ' was used up')
  }
})

test('a stun grenade blinds the man facing it and spares the floor above', () => {
  const { b, foe } = duel(12)
  const at = { x: foe.x - 2, y: foe.y }
  flash(b, at)
  const blind = foe.stunnedUntil - b.time
  assert.ok(blind > 2.5 && blind <= 4)
  assert.equal(foe.wounds.length, 0)
  foe.stunnedUntil = 0
  foe.face = 0
  flash(b, at)
  assert.ok(foe.stunnedUntil - b.time < blind)
  foe.stunnedUntil = 0
  foe.lift = 3
  flash(b, at)
  assert.equal(foe.stunnedUntil, 0)
})

test('a concussion grenade reaches less far than fragments and tears nothing off', () => {
  const near = (kind?: 'concussion') => {
    const { b, foe } = duel(12)
    if (kind) detonate(b, { x: foe.x - 1.2, y: foe.y }, undefined, 5.4, 1.35, kind)
    else detonate(b, { x: foe.x - 1.2, y: foe.y }, undefined, 7.4, 1.75)
    return foe
  }
  const shaken = near('concussion')
  assert.ok(shaken.wounds.length > 0 && shaken.wounds.every((w) => w.blunt && !w.severed))
  assert.ok(near().trauma > shaken.trauma)
  const { b, foe } = duel(12)
  detonate(b, { x: foe.x - 6, y: foe.y }, undefined, 5.4, 1.35, 'concussion')
  assert.equal(foe.wounds.length, 0)
})

test('tear gas spoils aim without wounding, drives men out and clears', () => {
  const { b, foe } = duel(30)
  b.ordnance.gas.push({ x: foe.x, y: foe.y, radius: 6, until: b.time + gasLife })
  assert.ok(hasHazard(b, foe))
  advanceOrdnance(b, 1 / hz)
  assert.ok(choking(b, foe))
  let out = false
  for (let i = 0; i < 9 * hz && !out && !foe.down; i++) {
    b.step()
    out = !hasHazard(b, foe)
  }
  assert.ok(out, 'he left the cloud')
  assert.equal(foe.wounds.filter((w) => w.burn).length, 0)
  b.tick += 18 * hz
  advanceOrdnance(b, 1 / hz)
  assert.equal(b.ordnance.gas.length, 0)
})

test('an incendiary burns where it lands', () => {
  const { b, u, foe } = duel(18)
  b.ordnance.flying.push({
    x: u.x,
    y: u.y,
    tx: foe.x,
    ty: foe.y,
    due: b.time,
    kind: 'incendiary',
    from: u.s.id,
    side: 0,
  })
  advanceOrdnance(b, 1 / hz)
  assert.equal(b.ordnance.fires.length, 1)
  assert.ok(foe.wounds.some((w) => w.burn))
  assert.ok(hasHazard(b, foe))
})

test('soldiers choose a grenade by range and hold it when a friend is too near', () => {
  const thrown = (kind: Special, gap: number, friend = false) => {
    const { b, u, foe } = duel(gap)
    u.specials[kind] = 1
    u.pinned = true
    u.shots = 5
    u.target = foe
    const contact = {
      number: 1,
      id: foe.s.id,
      x: foe.x,
      y: foe.y,
      at: b.time,
      expires: b.time + 20,
      visible: true,
      precision: 1,
    }
    u.mind.contacts = [contact as never]
    if (friend) {
      const mate = b.units.find((v) => !v.side && v !== u && !v.reserve)!
      Object.assign(mate, { x: foe.x - 3, y: foe.y })
      u.mind.allies = [{ id: mate.s.id, x: mate.x, y: mate.y } as never]
    }
    considerKit(b, u)
    return u.mind.throwing?.kind
  }
  assert.equal(thrown('concussion', 14), 'concussion')
  assert.equal(thrown('concussion', 14, true), undefined)
  assert.equal(thrown('concussion', 26), undefined)
  assert.equal(thrown('stun', 11), 'stun')
  assert.equal(thrown('stun', 21), undefined)
})

test('the same order always deals the same specialists, and older rules deal none', () => {
  const later = work.map((w) => w.m).filter((m) => m.drilled && !m.rescue)
  assert.ok(later.length > 20)
  const met = new Set<Calling>()
  for (const m of later) {
    const kits = patrolKits(m)
    assert.deepEqual(kits, patrolKits(structuredClone(m)))
    assert.deepEqual(
      kits,
      Array.from({ length: m.count }, (_, i) => patrolKit(m, i)),
    )
    for (const k of kits) if (k.calling) met.add(k.calling)
    assert.ok(kits.filter((k) => k.calling === 'Heavy').length <= 1)
    assert.ok(kits.every((k) => !(k.calling && (k.medic || k.demolition))))
    // The class of weapon, and so the role, is what the older rules dealt.
    const old = patrolKits(m, '0.42.0')
    assert.ok(old.every((k) => !k.calling && k.gun < 10))
    assert.deepEqual(kits.map(soldierRole), old.map(soldierRole))
    assert.equal(kits[0].gun, old[0].gun)
    const plain = { ...m, drilled: undefined }
    assert.ok(!drilledPatrol(plain, '0.43.0'))
    assert.deepEqual(patrolKits(plain), old)
  }
  assert.deepEqual([...met].sort(), Object.keys(callings).sort())
  assert.ok(offers(createCompany(5)).every((m) => !m.drilled))
})

test('forces differ in who they send and what their grenadiers throw', () => {
  const m = work.find((w) => w.m.drilled && !w.m.rescue)!.m
  const share = (enemy: Opponent) => {
    const seen: Partial<Record<Calling, number>> = {}
    for (let seed = 1; seed < 200; seed++) {
      const kits = Array.from({ length: 6 }, () => ({ gun: 0, plates: false }))
      for (const k of dealCallings({ ...m, enemy, seed, level: 1, defend: false }, kits))
        if (k.calling) seen[k.calling] = (seen[k.calling] ?? 0) + 1
    }
    return seen
  }
  const guard = share('Civil Guard'),
    raiders = share('Red Hand'),
    militia = share('Home Guard')
  assert.ok(guard.Sentry! > (raiders.Sentry ?? 0) && !guard.Raider)
  assert.ok(raiders.Raider! > militia.Raider!)
  assert.ok(militia.Conscript! > raiders.Conscript!)
  assert.deepEqual(pouch('Grenadier', 'Civil Guard').specials, { gas: 2 })
  assert.deepEqual(pouch('Grenadier', 'USA').specials, { stun: 2 })
  for (const kind of specialKinds)
    assert.ok(
      (['Civil Guard', 'USA', 'Vympel', 'USSR'] as const).some(
        (e) => pouch('Grenadier', e).specials[kind],
      ),
    )
})

test('the shortwave note counts the specialists it reports', () => {
  const m = work.map((w) => w.m).find((m) => patrolKits(m).some((k) => k.calling === 'Raider'))!
  const n = patrolKits(m).filter((k) => k.calling === 'Raider').length
  assert.match(fieldNote(m), new RegExp(' · ' + n + ' raiders?( |$)'))
  assert.doesNotMatch(fieldNote(m, '0.42.0'), /raider/)
})

test('specialists take their own ground and a patrol replays the same way', () => {
  const stances = new Set<string>(),
    errands = new Set<string>()
  let compared = 0
  for (const { c, m } of work) {
    if (!m.drilled || m.rescue) continue
    const plan = campaignPlan(c, m, c.team.slice(0, 5), orders)
    const stance = patrolStance(plan)
    if (stance) stances.add(stance)
    const b = new Battle(structuredClone(plan))
    for (const u of b.units) {
      if (u.mind.errand) errands.add(u.mind.errand.kind)
      if (u.side) assert.ok(b.bounds.contains(u))
      else assert.equal(u.s.calling, undefined)
    }
    if (compared++ >= 5) continue
    const old = new Battle(structuredClone(plan), '0.42.0')
    assert.ok(old.units.every((u) => !u.s.calling && !u.mind.errand))
    for (let i = 0; i < 12 * hz; i++) b.step()
    const copy = resume(
      JSON.parse(JSON.stringify({ plan, rules: b.rules, tick: b.tick, commands: [] })),
      false,
    )
    assert.deepEqual(
      copy.units.map((u) => [u.x, u.y, u.shots, u.mind.errand?.kind]),
      b.units.map((u) => [u.x, u.y, u.shots, u.mind.errand?.kind]),
    )
    assert.equal(copy.rng(), b.rng())
  }
  for (const name of ['Outposts', 'Depth', 'High ground', 'Waves']) assert.ok(stances.has(name), name)
  assert.deepEqual([...errands].sort(), ['Flank', 'Overwatch', 'Watch'])
})

test('sentries stand forward, raiders come round, and a sharpshooter keeps his distance', () => {
  const found = work.find(({ m }) => m.drilled && !m.rescue)!
  const b = new Battle(campaignPlan(found.c, found.m, found.c.team.slice(0, 4), orders))
  const u = b.units.find((v) => v.side)!
  const stop = { x: 40, y: 35 }
  const post = (calling: Calling) => {
    u.s.calling = calling
    return startingPost(b, u, 1, stop, undefined)!
  }
  assert.ok(distance(post('Sentry'), stop) < distance(post('Sharpshooter'), stop))
  assert.ok(Math.abs(post('Raider').y - 35) > 15)
  assert.equal(Math.sign(post('Raider').y - 35), -Math.sign(post('Scout').y - 35))
})
