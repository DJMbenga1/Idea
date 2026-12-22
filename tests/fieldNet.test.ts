import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createCompany, loadCompany, offers, settle } from '../src/campaign'
import { archiveNet, fieldClip, fieldLines, sender, type Cue } from '../src/fieldNet'
import { perceive } from '../src/perception'
import { lifeline } from '../src/lifeline'
import { campaignRules, type Plan } from '../src/model'
import { orders, updateObjective, type Task } from '../src/operations'
import { Battle, hz, resume, tick } from '../src/sim'

function deploy(task?: Task) {
  const c = createCompany(17)
  const mission = task === 'Search and rescue' ? lifeline(1, c.seed) : offers(c)[0]
  if (task) Object.assign(mission, { task, defend: orders[task].defend })
  const plan: Plan = {
    team: structuredClone(c.team),
    mission,
    route: 'Center',
    start: 'Advance',
    reserve: 0,
  }
  c.battle = { rules: campaignRules, plan, commands: [], tick: 0 }
  return { b: new Battle(plan, campaignRules), c }
}

test('all field calls have an offline recording and caption', () => {
  for (const cue of Object.keys(fieldLines) as Cue[]) {
    const audio = readFileSync(new URL('../src/airwaves/' + fieldClip(cue) + '.mp3', import.meta.url))
    assert.equal(audio.toString('ascii', 0, 3), 'ID3')
    assert.ok(audio.length > 2000 && fieldLines[cue][1])
  }
})
test('field calls follow the radio delay and reconstruct across save, pre-roll and settlement', () => {
  const { b, c } = deploy()
  const { mission, team } = b.plan
  assert.equal(sender(mission, b.fieldCalls[0], team), mission.client === 'USA' ? 'CEDAR' : 'VOLNA')
  assert.ok(b.command('Hold'))
  const due = b.pending!.due
  while (b.tick < due - 1) b.step()
  assert.ok(!b.fieldCalls.some((c) => c.cue === 'Hold'))
  b.step()
  assert.equal(b.fieldCalls.find((c) => c.cue === 'Hold')?.tick, due)
  assert.ok(b.command('Withdraw'))
  while (!b.outcome) b.step()
  assert.equal(b.fieldCalls.at(-1)?.cue, 'Withdrawn')
  settle(c, b)
  const saved = loadCompany(JSON.stringify(c))
  const { record, fieldTape } = saved.reports[0]
  const snapshot = JSON.stringify(saved)
  const replay = resume({ ...record, tick: due - 1 }, false)
  while (!replay.outcome) tick(replay, record)
  assert.deepEqual(archiveNet(replay, hz), fieldTape)
  assert.deepEqual(fieldTape?.calls, b.fieldCalls)
  assert.equal(snapshot, JSON.stringify(saved))
  delete saved.reports[0].fieldTape
  assert.equal(loadCompany(JSON.stringify(saved)).reports[0].record.tick, b.tick)
})
test('plot omits the patrol, stranded airmen and uncalled reserves', () => {
  const { b } = deploy('Search and rescue')
  const deployment = new Battle({ ...b.plan, reserve: 1 }, campaignRules)
  assert.equal(deployment.crew.length, 2)
  const patrol = deployment.units.find((u) => u.side)!
  deployment.net('Takeover', patrol)
  assert.equal(deployment.fieldCalls.length, 1)
  deployment.step()
  assert.deepEqual(
    archiveNet(deployment, hz).tracks.map((t) => t.id),
    [b.plan.team[0].id],
  )
})
test('objective calls distinguish both legs, the two buses and each specialist task', () => {
  const cases: [Task, Cue[]][] = [
    ['Convoy escort', ['Securing', 'Column']],
    ['Recovery', ['Securing', 'Film']],
    ['Evacuation', ['Securing', 'BusOne', 'BusTwo']],
    ['VIP protection', ['Envoy']],
    ['Reconnaissance', ['Recording']],
    ['Village defense', ['School']],
    ['Facility protection', ['Switchboard']],
  ]
  for (const [task, expected] of cases) {
    const { b } = deploy(task)
    for (b.tick = 1; b.tick <= b.duration * hz && !b.outcome; b.tick++)
      updateObjective(b, [b.units[0]], 1 / hz)
    assert.equal(b.outcome, 'Secured', task)
    assert.deepEqual(
      b.fieldCalls.slice(1, -1).map((c) => c.cue),
      expected,
      task,
    )
    assert.equal(b.fieldCalls.at(-1)?.cue, b.plan.mission.client === 'USA' ? 'SuccessUS' : 'SuccessSU')
  }
})
test('a contested exchange warns once, even after the patrol loses and retakes the switchboard', () => {
  const { b } = deploy('Facility protection')
  const patrol = b.units.find((u) => u.side)!
  for (let i = 0; i < 2; i++) {
    for (let t = 1; t <= 7 * hz; t++) updateObjective(b, [patrol], 1 / hz)
    updateObjective(b, [patrol, b.units[0]], 1 / hz)
  }
  assert.equal(b.fieldCalls.filter((c) => c.cue === 'Breach').length, 1)
  assert.equal(b.fieldCalls.at(-1)?.subject, undefined)
})

test('only first visual contact records a fixed sighting, never a moving enemy track', () => {
  const { b } = deploy()
  const observer = b.units[0]
  const patrol = b.units.filter((u) => u.side)
  b.boxes = []
  b.tick = hz
  Object.assign(observer, { x: 10, y: 30 })
  for (const u of patrol) Object.assign(u, { x: 99, y: 61 })
  perceive(b, observer)
  assert.ok(!b.fieldCalls.some((c) => c.cue === 'Contact'))
  Object.assign(patrol[0], { x: 17, y: 30 })
  for (let i = 0; i < 6; i++) {
    b.tick += hz / 4
    perceive(b, observer)
  }
  const first = b.fieldCalls.find((c) => c.cue === 'Contact')
  assert.deepEqual(first?.sighting, [17, 30])
  assert.equal(first?.detail, '7 m · E')
  assert.equal(first?.subject, observer.s.id)
  patrol[0].x += 6
  b.tick += hz
  perceive(b, observer)
  assert.equal(b.fieldCalls.filter((c) => c.cue === 'Contact').length, 1)
  assert.deepEqual(first?.sighting, [17, 30])
})
