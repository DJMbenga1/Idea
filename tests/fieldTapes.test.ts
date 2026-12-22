import { pose } from '../src/body'
import test from 'node:test'
import assert from 'node:assert/strict'
import { animatedPose } from '../src/animation'
import { createCompany, offers, settle } from '../src/campaign'
import { forecast } from '../src/environment'
import { advanceReload, beginReload } from '../src/feed'
import { campaignRules, type Plan } from '../src/model'
import { Battle, hz, resume } from '../src/sim'
import {
  featuredMark,
  playback,
  scanTape,
  tapeAngles,
  tapeMarks,
  tapeRecord,
  tapesFor,
} from '../src/tapes'
import { boltTravel, carriedMagazine, charging, weaponStatus } from '../src/weaponMotion'

function deploy(reserve = 0) {
  const c = createCompany(17)
  const mission = offers(c)[0]
  const plan: Plan = {
    mission,
    team: structuredClone(c.team),
    conditions: forecast(mission),
    route: 'Center',
    start: 'Advance',
    reserve,
  }
  const b = new Battle(plan, campaignRules)
  c.battle = { rules: b.rules, plan, tick: 0, commands: [] }
  return { b, c }
}

test('field tapes follow the operator, skip unused reserves and retain a single rescue recording', () => {
  const { c, b } = deploy(1)
  const [active, held] = b.allies
  b.step()
  b.finish('Secured')
  settle(c, b)
  const id = active.s.id
  assert.deepEqual(tapesFor(c, held.s.id), [])
  assert.deepEqual(tapesFor(c, -1), [])
  c.lifeline = structuredClone(c.reports[0])
  assert.equal(tapesFor(c, id).length, 1)
  c.reports = []
  assert.equal(tapesFor(c, id)[0].number, 1)
  delete c.lifeline
  assert.equal(tapesFor(c, id).length, 0)
  assert.equal(c.files[id].tours.length, 1)
})

test('preview is cancellable, restores orders at the selected tick and leaves the service record unchanged', (t) => {
  const { c, b } = deploy()
  b.step()
  assert.ok(b.command('Withdraw'))
  while (!b.outcome) b.step()
  settle(c, b)
  const id = b.allies[0].s.id
  const [tape] = tapesFor(c, id)
  const snapshot = structuredClone(c)
  const record = tapeRecord(tape)
  const callbacks = new Map<number, FrameRequestCallback>()
  let sequence = 0
  const old = {
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  }
  t.after(() => {
    Object.assign(globalThis, old)
  })
  globalThis.requestAnimationFrame = (fn) => {
    callbacks.set(++sequence, fn)
    return sequence
  }
  globalThis.cancelAnimationFrame = (n) => {
    callbacks.delete(n)
  }
  const stop = scanTape(record, record.tick, () => assert.fail('stale frame'))
  stop()
  assert.equal(callbacks.size, 0)
  const preview = (at: number) => {
    let result: Battle | undefined
    scanTape(record, at, (battle) => {
      result = battle
    })
    for (const [id, fn] of callbacks) {
      callbacks.delete(id)
      fn(0)
    }
    assert.ok(result)
    return result
  }
  assert.deepEqual(preview(1).orders, b.orders)
  const end = preview(b.tick)
  assert.equal(end.rules, campaignRules)
  assert.equal(end.outcome, b.outcome)
  assert.deepEqual(tapeMarks(end, id), tapeMarks(b, id))
  const marker = { tick: hz + 1, label: 'Radio' }
  const p = playback(tape, end, marker, tapeAngles(0))
  assert.equal(p.start, 1)
  assert.equal(p.subject, id)
  assert.equal(playback(tape, end, marker).start, 0)
  p.record.plan.team[0].name = 'Edited copy'
  assert.deepEqual(c, snapshot)
  delete tape.report.record.rules
  assert.equal(tapeRecord(tape).rules, '0.6.5')
})

test('a reinforcing soldier starts at entry, and same-tick bookmarks retain the selected event', () => {
  const { b, c } = deploy(1)
  const id = b.allies[1].s.id
  assert.ok(b.command('Reinforce'))
  while (b.tick < 7 * hz) b.step()
  b.finish('Secured')
  settle(c, b)
  const [tape] = tapesFor(c, id)
  const end = resume(tapeRecord(tape), false)
  const [arrival] = tapeMarks(end, id)
  assert.ok(arrival.tick > 0)
  assert.equal(playback(tape, end, arrival, tapeAngles(0)).start, arrival.tick)
  assert.equal(playback(tape, end, arrival).start, arrival.tick)
  const marks = [arrival, { tick: 320, label: 'Shot' }, { tick: 320, label: 'Radio · Covering' }]
  assert.equal(featuredMark(marks), 1)
  assert.equal(featuredMark(marks, marks[2]), 2)
})

test('a partial magazine travels to the belt and a retained round skips the charging stroke', () => {
  const { b } = deploy()
  const u = b.units[0],
    old = u.inserted!
  old.rounds = 3
  const chamber = u.chamber
  assert.ok(beginReload(b, u, 3))
  const next = u.swap!.next
  advanceReload(b, u, 1.2)
  assert.equal(carriedMagazine(u), old.id)
  assert.equal(weaponStatus(u), 'Stowing mag')
  const rig = () => animatedPose(b.terrain, u, 1)
  const first = rig()
  advanceReload(b, u, 0)
  assert.deepEqual(rig().limbs, first.limbs)
  advanceReload(b, u, 0.42)
  assert.equal(carriedMagazine(u), next)
  advanceReload(b, u, 0.99)
  assert.equal(u.inserted!.id, next)
  assert.equal(charging(u).pull, 0)
  assert.equal(carriedMagazine(u), undefined)
  advanceReload(b, u, 0.5)
  assert.deepEqual(u.chamber, chamber)
})

test('empty magazines fall free and the bolt follows the support hand during chambering and jam clearance', () => {
  const { b } = deploy()
  const u = b.units[0]
  u.chamber = undefined
  u.inserted!.rounds = 0
  assert.ok(beginReload(b, u, 3))
  advanceReload(b, u, 1.27)
  assert.equal(carriedMagazine(u), undefined)
  advanceReload(b, u, 1.37)
  assert.equal(weaponStatus(u), 'Chambering')
  assert.equal(boltTravel(u, 1), 0.079)
  const rig = animatedPose(b.terrain, u, 1)
  assert.deepEqual(rig.limbs[1].hand, rig.barrel(0.256, -0.057))
  assert.ok(rig.limbs[0].hand[0] < rig.barrel(0.4)[0])
  advanceReload(b, u, 1)
  assert.ok(u.chamber)
  assert.equal(boltTravel(u, 1), 0)
  u.jam = 0.32
  assert.equal(weaponStatus(u), 'Clearing jam')
  assert.equal(boltTravel(u, 1), 0.079)
  u.jam = 0.01
  assert.equal(boltTravel(u, 1), 0)
})

test('the rifle eases into and out of a reload without moving the collision rig', () => {
  const { b } = deploy()
  const u = b.allies[0]
  const muzzle = () => animatedPose(b.terrain, u, 1).barrel(1)[2]
  const ready = muzzle()
  u.inserted!.rounds = 1
  assert.ok(beginReload(b, u, 3))
  assert.ok(Math.abs(muzzle() - ready) < 1e-6)
  const lowered = pose(u, 1).barrel(1)
  advanceReload(b, u, 0.16)
  const mid = muzzle()
  advanceReload(b, u, 0.32)
  assert.ok(muzzle() < mid && mid < ready)
  assert.deepEqual(pose(u, 1).barrel(1), lowered)
  advanceReload(b, u, 2.519)
  assert.ok(Math.abs(muzzle() - ready) < 0.0001)
  advanceReload(b, u, 0.01)
  assert.equal(muzzle(), ready)
})
