import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { treat, type Wound } from '../src/care'
import { campaignRules } from '../src/model'
import { advance, createCompany, loadCompany, offers, settle } from '../src/campaign'
import { markWound, remainingBleed } from '../src/wounds'

function wound(part: Wound['part'], extra: Partial<Wound> = {}): Wound {
  return {
    part,
    time: 0,
    severity: 0.55,
    bleed: 0.8,
    blunt: false,
    dressed: false,
    angle: 0,
    ...extra,
  }
}

test('v0.32.0 treats one wound per dressing and leaves the other wound open', () => {
  const b = new Battle(toPlan(defaults()), campaignRules)
  const u = b.allies[0]
  u.wounds = [
    wound('arm', { limb: 'left arm', bleed: 1.1 }),
    wound('leg', { limb: 'left leg', bleed: 0.7 }),
  ]
  for (const w of u.wounds) markWound(w)
  u.bleeding = remainingBleed(u)
  u.kit = true
  u.sparesMedical = 0
  u.stress = 0
  u.lastThreat = -20
  u.aid = { patient: u, stop: u, elapsed: 20, duration: 1, started: true }
  assert.equal(b.rules, '0.32.0')
  treat(b, u, 0.05)
  assert.equal(u.wounds.filter((w) => w.dressed).length, 1)
  assert.equal(u.wounds.filter((w) => !w.dressed).length, 1)
  assert.ok(u.bleeding > 0.05)
  assert.ok(!u.kit)
})

test('v0.31.0 still closes every bleeding wound with one dressing', () => {
  const b = new Battle(toPlan(defaults()), '0.31.0')
  const u = b.allies[0]
  u.wounds = [wound('arm', { limb: 'left arm' }), wound('leg', { limb: 'right leg' })]
  u.bleeding = 1.6
  u.kit = true
  u.stress = 0
  u.lastThreat = -20
  u.aid = { patient: u, stop: u, elapsed: 20, duration: 1, started: true }
  treat(b, u, 0.05)
  assert.ok(u.wounds.every((w) => w.dressed))
  assert.equal(u.bleeding, 0)
})

test('settlement keeps every wound on the injury chart and aftercare continues by wound', () => {
  const c = createCompany(11)
  const mission = offers(c)[0]
  const b = new Battle(
    {
      team: structuredClone(c.team),
      start: 'Balanced',
      reserve: 0,
      route: 'Center',
      mission,
    },
    campaignRules,
  )
  const patient = b.allies[0]
  patient.injury = 'leg'
  patient.wounds = [
    wound('leg', { limb: 'left leg', severity: 0.72, bleed: 1.1, dressed: true, care: 'dressed' }),
    wound('arm', { limb: 'right arm', severity: 0.12, bleed: 0.2 }),
    wound('abdomen', { severity: 0.48, bleed: 0.9 }),
  ]
  for (const w of patient.wounds) if (!w.care) markWound(w)
  patient.bleeding = remainingBleed(patient)
  c.battle = { plan: b.plan, tick: 0, commands: [], rules: campaignRules }
  b.finish('Secured')
  settle(c, b)
  const s = c.team.find((v) => v.id === patient.s.id)!
  const file = c.files[s.id]
  assert.equal(s.recovery?.length, 3)
  assert.equal(file.injuries?.length, 3)
  assert.ok(s.recovery?.some((w) => w.name.includes('leg') || w.part === 'leg'))
  assert.ok(s.recovery?.some((w) => w.severity < 0.18 || w.part === 'arm'))
  assert.ok(s.recovery?.some((w) => w.fieldCare === 'untreated'))
  assert.ok(s.days >= 3)
  const loaded = loadCompany(JSON.stringify(c))
  assert.equal(loaded.files[s.id].injuries?.length, 3)
  advance(c)
  const night = c.team.find((v) => v.id === s.id)!
  assert.ok(night.recovery?.every((w) => w.fieldCare !== 'untreated'))
  assert.ok(c.files[s.id].injuries?.some((w) => w.fieldCare === 'untreated'))
  assert.ok(c.files[s.id].injuries?.some((w) => w.name.includes('leg') && w.fieldCare === 'dressed'))
  const days = Math.max(...(night.recovery ?? []).map((w) => w.days))
  for (let i = 0; i < days + 2; i++) advance(c)
  const after = c.team.find((v) => v.id === s.id)!
  assert.equal(after.recovery, undefined)
  assert.equal(c.files[s.id].injuries?.length, 3)
  assert.ok(c.files[s.id].injuries?.every((w) => w.care === 'healed'))
})
