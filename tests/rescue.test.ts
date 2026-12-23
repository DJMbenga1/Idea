import { millRules } from './fixtures'
import assert from 'node:assert/strict'
import test from 'node:test'
import { dressingSite, rollHand, socket } from '../src/aidMotion'
import { animatedPose } from '../src/animation'
import { mix } from '../src/body'
import { cancelAid } from '../src/care'
import { daylight } from '../src/environment'
import type { Rules } from '../src/model'
import { orbitCenter, rescueFrame } from '../src/orbit'
import { mainWound, nextCase, rescueCases, rescueChapters, rescueMarks, wrapping } from '../src/rescue'
import { defaults, lifelineDrill, toPlan } from '../src/scenario'
import { Battle, hz, resume } from '../src/sim'

const mill = (rules: Rules = millRules) => new Battle(toPlan(defaults(daylight), true), rules)
function play(b: Battle, seconds: number) {
  while (!b.outcome && b.tick < Math.round(seconds * hz)) b.step()
  return b
}

test('the two 0.9 lines keep independent medical and learning rules on the same frame', () => {
  for (const rules of ['0.9.1', '0.9.2', '0.9.3', '0.9.4', '0.9.5-visual', millRules] as const) {
    const b = play(mill(rules), 9)
    const petric = b.allies[3]
    assert.equal(!!petric.lost, rules === '0.9.5-visual' || rules === millRules, rules)
    assert.equal(!!petric.study, rules === '0.9.4' || rules === millRules, rules)
    assert.equal(!!petric.impressions, rules !== '0.9.1' && rules !== '0.9.5-visual', rules)
  }
})

test('the mill keeps its v0.9.9 rescue sequence on the original tape', () => {
  const b = mill('0.9.9')
  assert.equal(nextCase(b, 0), undefined)
  play(b, 40)
  assert.deepEqual(
    rescueCases(b).map((c) => c.patient),
    [3, 1],
  )
  assert.deepEqual(
    rescueChapters(b, 3).map((m) => [m.stage, m.time]),
    [
      ['Wounded', 8.55],
      ['First aid', 12.1],
      ['Pressure', 12.475],
      ['Dressing secured', 16.6],
      ['Lift', 17.225],
      ['Evacuated', 20.05],
    ],
  )
  assert.equal(nextCase(b, 12, 3)?.stage, 'Self-aid')
  assert.equal(nextCase(b, 36, 1)?.patient, 3)
  assert.equal(nextCase(b, 13)?.patient, 1)
  assert.deepEqual(rescueChapters(b, 0), [])
  const restored = resume({ plan: b.plan, rules: b.rules, commands: [], tick: 14 * hz }, false)
  assert.ok(rescueMarks(restored).every((m) => m.time <= 14))
  assert.equal(rescueMarks(restored).at(-1)?.stage, 'Pressure')
  play(restored, 40)
  assert.deepEqual(rescueMarks(restored), rescueMarks(b))
  assert.equal(restored.rng(), b.rng())
})

test('the bandage and the two hands meet at the wounded joint without moving the simulated medic', () => {
  const b = play(mill('0.10.0'), 14.25)
  const [, , helper, u] = b.allies
  const before = JSON.stringify([helper.x, helper.y, helper.face, u.x, u.y, u.face])
  const p = animatedPose(b.terrain, u, b.time)
  const rig = animatedPose(b.terrain, helper, b.time)
  const site = dressingSite(p, mainWound(u)!)
  const pad = socket(b.terrain, u, p.angle, site.center)
  const hand = socket(b.terrain, helper, rig.angle, mix(rig.limbs[0].hand, rig.limbs[1].hand, 0.5))
  assert.ok(Math.hypot(pad.x - hand.x, pad.y - hand.y, pad.z + site.radius - hand.z) < 0.13)
  for (const l of rig.limbs) assert.ok(Math.hypot(...l.hand.map((v, i) => v - l.shoulder[i])) <= 0.64001)
  const center = orbitCenter(b, u, b.time, 1)
  assert.ok(rescueFrame(b, u, b.time, center) > 1)
  assert.ok(Math.hypot(center.x - pad.x, center.y - pad.y) < 0.32)
  assert.equal(JSON.stringify([helper.x, helper.y, helper.face, u.x, u.y, u.face]), before)
  assert.equal(u.compression, helper)
  const aid = helper.aid!
  assert.ok(wrapping(aid) > 0 && wrapping(aid) < 1)
  assert.equal(wrapping({ ...aid, elapsed: 0.26, pressureDelay: 0.26 }), 0)
  assert.equal(wrapping({ ...aid, elapsed: aid.duration }), 1)
  cancelAid(b, helper)
  assert.equal(u.compression, undefined)
  assert.equal(rescueMarks(b).at(-1)?.stage, 'Treatment interrupted')
  assert.ok(!u.wounds.some((w) => w.dressed))
})

test('lifeline pickup blends from the actual pose and each broken grip stays on its original tape', () => {
  const b = play(new Battle(lifelineDrill(daylight, '0.10.0'), '0.10.0'), 9.55)
  const u = b.crew[0]
  const before = animatedPose(b.terrain, u, b.time)
  b.step()
  const pickup = animatedPose(b.terrain, u, b.time)
  assert.equal(u.draggedBy?.drag?.linkedAt, b.time)
  assert.ok(Math.abs(before.angle - pickup.angle) < 0.05)
  assert.ok(Math.abs(before.shoulders[2] - pickup.shoulders[2]) < 0.01)
  play(b, 10.3)
  assert.ok(animatedPose(b.terrain, u, b.time).shoulders[2] > pickup.shoulders[2] + 0.12)
  play(b, 75)
  const marks = rescueChapters(b, u.s.id)
  assert.equal(marks.filter((m) => m.stage === 'Grip lost').length, 3)
  assert.equal(marks.at(-1)?.stage, 'Evacuated')
  assert.equal(marks.at(-1)?.time, u.evacuatedAt)
  assert.equal(rescueCases(b).length, 2)
  assert.equal(rescueCases(b)[0].patient, b.crew[1].s.id)
})

test('a second-floor treatment reaches the same wound without crossing levels', () => {
  const b = play(mill('0.10.0'), 14.25)
  const [, , helper, patient] = b.allies
  assert.ok(b.environment)
  b.environment.boxes = []
  const hands = () => animatedPose(b.terrain, helper, b.time).limbs.map((l) => l.hand)
  const base = hands()
  helper.lift = patient.lift = 3.2
  const deck = hands()
  assert.ok(deck.every((p, j) => p.every((n, i) => Math.abs(n - base[j][i]) < 1e-6)))
  patient.lift = 0
  assert.notDeepEqual(hands(), base)
})

test('self-aid braces the wounded arm and carries the roll in the other hand', () => {
  const b = mill()
  const u = b.allies[0]
  u.stance = 'Crouching'
  u.aid = { patient: u, stop: u, elapsed: 2, duration: 4, started: true }
  u.compression = u
  for (const limb of ['right arm', 'left arm'] as const) {
    u.wounds = [
      {
        time: 0,
        part: 'arm',
        limb,
        region: 'forearm',
        bleed: 1,
        severity: 0.2,
        dressed: false,
        blunt: false,
        angle: 0,
      },
    ]
    const p = animatedPose(b.terrain, u, b.time)
    const { center } = dressingSite(p, u.wounds[0])
    const hand = rollHand(u)
    assert.equal(hand, limb === 'right arm' ? 0 : 1)
    assert.ok(Math.hypot(...center.map((x, i) => x - p.limbs[hand].hand[i])) < 0.18)
    const focus = orbitCenter(b, u, b.time, 1)
    assert.ok(rescueFrame(b, u, b.time, focus) > 1)
  }
})
