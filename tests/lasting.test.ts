import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { assess, changeStance, impairment, type Wound } from '../src/care'
import { campaignRules } from '../src/model'
import { wound } from '../src/physics'
import { senses } from '../src/perception'
import { altitude } from '../src/arena'
import type { Strike } from '../src/body'
import {
  applyEyeHit,
  blinded,
  canClimb,
  easeSight,
  hearReach,
  lastingRevision,
  noticeWounds,
  recoverCrawler,
  sightLoss,
  throwReach,
  visibleWound,
} from '../src/lasting'
import { climb } from '../src/buildings'
import { createCompany, settle } from '../src/campaign'
import { markWound, remainingBleed, tickRecovery } from '../src/wounds'

function graze(): Wound {
  return {
    part: 'leg',
    limb: 'left leg',
    time: 0,
    severity: 0.18,
    bleed: 0.12,
    blunt: false,
    dressed: false,
    angle: 0,
    noticed: false,
    care: 'open',
    kind: 'graze',
  }
}

test('v0.37.0 delays notice of a graze and then lets the soldier feel it', () => {
  const b = new Battle(toPlan(defaults()), campaignRules)
  const u = b.allies[0]
  assert.equal(b.revision, lastingRevision)
  u.wounds = [graze()]
  u.wounds[0].time = b.time
  u.wounds[0].heldPain = 12
  u.pain = 4
  u.human.adrenaline = 0
  noticeWounds(b, u)
  assert.equal(u.wounds[0].noticed, false)
  assert.equal(u.pain, 4)
  u.wounds[0].time = b.time - 3
  noticeWounds(b, u)
  assert.equal(u.wounds[0].noticed, true)
  assert.ok(u.pain > 4)
})

test('v0.35.0 still feels a wound at once', () => {
  const b = new Battle(toPlan(defaults()), '0.35.0')
  const u = b.allies[0]
  u.wounds = [graze()]
  delete u.wounds[0].noticed
  noticeWounds(b, u)
  assert.equal(u.wounds[0].noticed, undefined)
})

test('v0.36.0 still feels a wound at once', () => {
  const b = new Battle(toPlan(defaults()), '0.36.0')
  const u = b.allies[0]
  u.wounds = [graze()]
  delete u.wounds[0].noticed
  noticeWounds(b, u)
  assert.equal(b.revision, 61)
  assert.equal(u.wounds[0].noticed, undefined)
})

test('self-aid waits until the wound is felt', () => {
  const b = new Battle(toPlan(defaults()), campaignRules)
  const u = b.allies[0]
  u.wounds = [
    {
      part: 'arm',
      limb: 'left arm',
      time: 0,
      severity: 0.4,
      bleed: 0.7,
      blunt: false,
      dressed: false,
      angle: 0,
      noticed: false,
    },
  ]
  markWound(u.wounds[0], true, true)
  u.wounds[0].noticed = false
  u.bleeding = remainingBleed(u)
  u.kit = true
  u.stress = 0
  u.lastThreat = -20
  u.woundTime = b.time - 2
  assess(b, u)
  assert.equal(u.aid, undefined)
  u.wounds[0].noticed = true
  u.nextAid = 0
  assess(b, u)
  assert.ok(u.aid)
})

test('a face hit can damage an eye and shrink the field of view', () => {
  const b = new Battle(toPlan(defaults()), campaignRules)
  const u = b.allies[0]
  const before = senses(u)
  applyEyeHit(u, 'head', 'jaw', 0.5, false, u.face + 0.4)
  assert.ok((u.eyes?.right ?? 0) > 0.3)
  assert.ok(sightLoss(u) > 0.15)
  const after = senses(u)
  assert.ok(after.half < before.half)
  assert.ok(after.range < before.range)
})

test('blindness cuts recognition to close range', () => {
  const b = new Battle(toPlan(defaults()), campaignRules)
  const u = b.allies[0]
  u.eyes = { left: 0.9, right: 0.88 }
  assert.equal(blinded(u), true)
  assert.ok(senses(u).range <= 5)
})

test('a lost arm can stay in the fight while a lost leg falls and later crawls', () => {
  const b = new Battle(toPlan(defaults(), true), campaignRules)
  const u = b.allies[0]
  const enemy = b.units.find((v) => v.side !== u.side)!
  b.boxes = []
  u.x = 42
  u.y = 34
  const strike = (hit: Strike, energy = 1) => {
    b.fire(enemy, u)
    const r = b.rounds.pop()!
    Object.assign(r, { x: u.x, y: u.y, z: altitude(b.terrain, u) + 1.2, energy })
    wound(b, u, r, hit)
  }
  u.injuries = ['left arm']
  u.trauma = 0
  strike({ part: 'arm', limb: 'left arm', region: 'elbow', t: 0.5 }, 1.05)
  assert.ok(u.lost === 'left arm' || u.wounds.some((w) => w.severed && w.limb === 'left arm'))
  assert.equal(u.down, false)
  assert.ok(impairment(u, 'arm') > 0.8)
  const v = b.allies[1]
  v.lost = 'left leg'
  v.wounds = [
    {
      part: 'leg',
      limb: 'left leg',
      time: 0,
      severity: 0.9,
      bleed: 0.1,
      blunt: false,
      dressed: true,
      angle: 0,
      severed: true,
      noticed: true,
    },
  ]
  v.down = true
  v.conscious = 70
  v.blood = 80
  v.bleeding = 0.05
  recoverCrawler(b, v)
  assert.equal(v.down, false)
  assert.equal(v.stance, 'Prone')
  changeStance(v, 'Standing', b.time)
  assert.equal(v.stance, 'Prone')
})

test('lasting limp and weak grip stay after a severe wound heals', () => {
  const c = createCompany(86)
  const s = c.team[0]
  s.recovery = [
    { part: 'leg', limb: 'left leg', name: 'left leg', severity: 0.34, days: 1, kind: 'fracture' },
    { part: 'arm', limb: 'right arm', name: 'right arm', severity: 0.31, days: 1, kind: 'fracture' },
  ]
  s.days = 1
  tickRecovery(s)
  assert.equal(s.limits?.limp, true)
  assert.equal(s.limits?.grip, true)
})

test('teammates can see bleeding before the wounded man feels it', () => {
  const b = new Battle(toPlan(defaults()), campaignRules)
  const u = b.allies[0]
  u.wounds = [{ ...graze(), bleed: 0.34, noticed: false }]
  u.bleeding = 0.34
  u.injury = 'leg'
  assert.equal(u.wounds[0].noticed, false)
  assert.equal(visibleWound(u), true)
})

test('a lost arm shortens a throw and a lost leg cannot climb', () => {
  const b = new Battle(toPlan(defaults()), campaignRules)
  const u = b.allies[0]
  u.lost = 'left arm'
  assert.equal(throwReach(u, 28), 16)
  const v = b.allies[1]
  v.lost = 'left leg'
  v.wounds = [
    {
      part: 'leg',
      limb: 'left leg',
      time: 0,
      severity: 0.9,
      bleed: 0.1,
      blunt: false,
      dressed: true,
      angle: 0,
      severed: true,
      noticed: true,
    },
  ]
  assert.equal(canClimb(v), false)
  v.lift = 0
  assert.equal(climb(b, v, { x: v.x, y: v.y, lift: 1 }, 0.1), false)
})

test('blindness lengthens hearing and partial sight eases at base', () => {
  const b = new Battle(toPlan(defaults()), campaignRules)
  const u = b.allies[0]
  u.eyes = { left: 0.9, right: 0.88 }
  assert.ok(hearReach(u, 20) > 20)
  const c = createCompany(77)
  const s = c.team[0]
  s.sight = { left: 0.46, right: 0.1 }
  easeSight(s)
  assert.ok((s.sight?.left ?? 0) < 0.46)
  s.sight = { left: 0.9, right: 0.88 }
  easeSight(s)
  assert.equal(s.sight?.left, 0.9)
})

test('partial eye damage returns on the next deployment', () => {
  const c = createCompany(91)
  const plan = toPlan(defaults())
  plan.team = c.team.slice(0, 2)
  const b = new Battle(plan, campaignRules)
  const u = b.allies[0]
  u.eyes = { left: 0.46, right: 0.1 }
  u.injury = 'head'
  u.wounds = [
    {
      part: 'head',
      time: 1,
      severity: 0.4,
      bleed: 0.2,
      blunt: false,
      dressed: true,
      angle: 0,
      noticed: true,
    },
  ]
  c.battle = { plan: b.plan, tick: 0, commands: [], rules: campaignRules }
  b.finish('Secured')
  settle(c, b)
  const saved = c.team.find((p) => p.id === u.s.id)
  assert.ok(saved)
  assert.ok((saved!.sight?.left ?? 0) >= 0.46)
  const next = new Battle({ ...plan, team: c.team.slice(0, 2) }, campaignRules)
  const again = next.allies.find((v) => v.s.id === u.s.id)
  assert.ok((again?.eyes?.left ?? 0) >= 0.46)
})
