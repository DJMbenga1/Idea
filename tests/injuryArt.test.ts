import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pose } from '../src/body'
import { animatedPose } from '../src/animation'
import { Battle } from '../src/sim'
import { defaults, toPlan } from '../src/scenario'
import { campaignRules } from '../src/model'
import { eyeWound, limbWound, stump } from '../src/injuryArt'
import type { Wound } from '../src/care'
import { noticeWounds } from '../src/lasting'
import type { Vec } from '../src/body'

function draws() {
  const marks: number[] = []
  const tips: number[] = []
  return {
    marks,
    tips,
    oval: (at: Vec, _x: number, _y: number, _z: number, tint: number) => {
      marks.push(tint)
      if (tint === 0x7a0c0e) tips.push(at[2])
    },
    rod: (_a: Vec, _b: Vec, _r: number, tint: number) => {
      marks.push(tint)
    },
  }
}

test('limb wounds draw a torn hole and a dressed soak', () => {
  const open = draws()
  const dressed = draws()
  const wound: Wound = {
    part: 'leg',
    limb: 'left leg',
    time: 0,
    severity: 0.42,
    bleed: 0.3,
    blunt: false,
    dressed: false,
    angle: 0,
  }
  limbWound(wound, [0, 0, 0.4], [0, 0, 0.1], 0.09, open.oval, open.rod, 0.2)
  const later = draws()
  limbWound(wound, [0, 0, 0.4], [0, 0, 0.1], 0.09, later.oval, later.rod, 2.2)
  limbWound({ ...wound, dressed: true }, [0, 0, 0.4], [0, 0, 0.1], 0.09, dressed.oval, dressed.rod)
  assert.ok(open.marks.includes(0x4d0708))
  assert.ok(open.marks.includes(0xa31012))
  assert.ok(open.marks.includes(0x7a0c0e))
  assert.ok(Math.min(...later.tips) < Math.min(...open.tips) - 0.04)
  assert.ok(dressed.marks.includes(0xc4ae87))
  assert.ok(dressed.marks.includes(0x763829))
})

test('eye wounds and stumps leave visible blood', () => {
  const eyes = draws()
  const cut = draws()
  eyeWound([0, 0, 1.6], { left: 0.62, right: 0.1 }, eyes.oval, eyes.rod)
  stump([0, 0, 0.4], [0, 0, 0.7], true, false, cut.oval, cut.rod)
  assert.ok(eyes.marks.includes(0xa31012))
  assert.ok(cut.marks.includes(0xa31012))
  assert.ok(cut.marks.length > 20)
})

test('an unfelt graze holds the flinch until the soldier feels it', () => {
  const b = new Battle(toPlan(defaults()), campaignRules)
  const u = b.allies[0]
  const rest = pose(u, b.time)
  u.wounds = [
    {
      part: 'leg',
      limb: 'left leg',
      time: b.time,
      severity: 0.18,
      bleed: 0.12,
      blunt: false,
      dressed: false,
      angle: 0,
      noticed: false,
    },
  ]
  u.woundTime = b.time
  u.injury = 'leg'
  u.stunnedUntil = b.time + 1
  const held = pose(u, b.time + 0.2)
  assert.equal(held.hip[2], rest.hip[2])
  u.wounds[0].time = b.time - 3
  noticeWounds(b, u)
  const felt = pose(u, b.time + 0.2)
  assert.ok(felt.hip[2] < rest.hip[2] - 0.01)
})

test('an unfelt graze holds the displayed hit until the soldier feels it', () => {
  const b = new Battle(toPlan(defaults()), campaignRules)
  const u = b.allies[0]
  const rest = animatedPose(b.terrain, u, b.time)
  u.wounds = [
    {
      part: 'leg',
      limb: 'left leg',
      time: b.time,
      severity: 0.18,
      bleed: 0.12,
      blunt: false,
      dressed: false,
      angle: 0,
      noticed: false,
    },
  ]
  u.woundTime = b.time
  u.injury = 'leg'
  u.stunnedUntil = b.time + 1
  const held = animatedPose(b.terrain, u, b.time + 0.12)
  assert.ok(Math.abs(held.shoulders[0] - rest.shoulders[0]) < 0.02)
  u.wounds[0].time = b.time - 3
  noticeWounds(b, u)
  const felt = animatedPose(b.terrain, u, b.time + 0.12)
  assert.ok(
    Math.hypot(felt.shoulders[0] - held.shoulders[0], felt.shoulders[1] - held.shoulders[1]) > 0.01,
  )
})
