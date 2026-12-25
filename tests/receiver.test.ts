import { listen, localSpot, onAir, sourceFor, stations, strengthLabel } from '../src/shortwave'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { advance, createCompany, loadCompany, offers } from '../src/campaign'
import { transmissions, morning, transcripts, clipId, liaisonPreset } from '../src/broadcast'
import { fieldImpact, recruitSource } from '../src/world'
import { lifeline } from '../src/lifeline'
import { places } from '../src/model'

test('every station transcript has its own offline MP3', () => {
  const ids = new Set<string>()
  for (const [preset, station] of transcripts.entries()) {
    for (const [key, words] of Object.entries(station)) {
      const id = clipId(preset, key)
      assert.ok(words.length > 0 && !ids.has(id))
      ids.add(id)
      const audio = readFileSync(new URL('../src/airwaves/' + id + '.mp3', import.meta.url))
      assert.equal(audio.toString('ascii', 0, 3), 'ID3')
      assert.ok(audio.length > 2000)
    }
  }
})
test('tuning is read-only, and radio jobs match the signed offers on all three desks', () => {
  const c = createCompany(29)
  for (let i = 0; i < 25; i++) {
    const before = JSON.stringify(c)
    for (const preset of [1, 2, 4] as const) {
      const messages = transmissions(c, preset)
      const client = preset === 1 ? 'USA' : preset === 2 ? 'USSR' : 'Drevnik'
      const orders = messages.map((m) => m.order!).filter((m) => m.name !== 'Lifeline')
      assert.deepEqual(
        orders,
        offers(c).filter((m) => m.client === client),
      )
      assert.equal(messages.filter((m) => m.order?.name === 'Lifeline').length, preset === 1 ? 1 : 0)
      for (const m of messages) assert.ok(m.words && m.order?.map === m.map)
    }
    assert.ok(morning(c))
    assert.ok(transmissions(c, 0).length)
    assert.equal(transmissions(c, 3).length, 4)
    assert.equal(JSON.stringify(c), before)
    advance(c)
  }
})
test('relief messages yield to patrol reports only while a source is active', () => {
  const c = createCompany(29)
  assert.equal(transmissions(c, 3)[2].clip, '3-ore')
  assert.ok(!transmissions(c, 3)[1].words.includes('Vympel'))
  recruitSource(c, 1)
  assert.equal(transmissions(c, 3)[1].clip, '3-vympel')
  c.world.rivals[0].map = 1
  assert.equal(transmissions(c, 3)[1].clip, '3-both')
  for (let i = 0; i < 5; i++) advance(c)
  c.world.rivals[1].map = 1
  assert.ok(!transmissions(c, 3)[1].words.includes('Vympel'))
})
test('the morning comparison includes the deployment, persists after reload and rolls over on rest', () => {
  const c = createCompany(31)
  const job = offers(c)[0]
  const before = structuredClone(c.world.regions[job.map])
  fieldImpact(c, job, 'Secured', 0)
  advance(c)
  const saved = loadCompany(JSON.stringify(c))
  assert.equal(saved.world.previous![job.map].supply, before.supply)
  assert.equal(saved.world.previous![job.map].held, undefined)
  assert.ok(morning(saved).includes(places[job.map]))
  assert.ok(transmissions(saved, 0).some((v) => v.map === job.map && v.clip === '0-usa'))
  const previous = saved.world.regions[job.map].displaced
  advance(saved)
  assert.equal(saved.world.previous![job.map].displaced, previous)
  assert.equal(saved.world.previous![job.map].held, 'USA')
  assert.ok(!transmissions(saved, 0).some((v) => v.map === job.map && v.clip === '0-usa'))
})
test('a two-day agreement comes first while the other desks and Lifeline stay on the air', () => {
  const c = createCompany(1337)
  const job = offers(c).find((m) => m.stage === 1)!
  fieldImpact(c, job, 'Secured', 0)
  advance(c)
  const calls = [...transmissions(c, 1), ...transmissions(c, 2), ...transmissions(c, 4)]
  assert.equal(calls.length, 5)
  assert.deepEqual(
    new Set(calls.map((v) => v.order!.seed)),
    new Set([...offers(c), lifeline(c.day, c.seed)].map((m) => m.seed)),
  )
  assert.ok(!calls.some((v) => v.clip.endsWith('-waiting')))
  const second = calls.find((v) => v.order!.stage === 2)!
  assert.equal(second.order!.name, job.name)
  assert.match(second.detail, /Day 2\/2 · Due today/)
  assert.ok(morning(c).includes(job.name))
})

test('a district source and a listening watch report the same guided patrol on both radios', () => {
  const c = createCompany(86)
  const offer = offers(c).find((m) => m.stage === 1)!
  const desk = liaisonPreset(offer.client)
  const message = () => transmissions(c, desk).find((v) => v.order?.map === offer.map)!
  recruitSource(c, offer.map)
  const guided = offers(c).find((m) => m.map === offer.map)!
  assert.equal(guided.count, offer.count - 1)
  assert.equal(guided.patrol, offer.patrol)
  assert.equal(guided.pay, offer.pay)
  assert.ok(message().detail.includes(strengthLabel(guided) + ' hostiles'))
  assert.ok(strengthLabel(guided).includes('–'))
  const station = offer.client === 'Drevnik' ? 'Orna' : offer.client
  listen(c, stations[station].frequency, offers(c))
  assert.equal(sourceFor(c, guided), station)
  assert.deepEqual(message().order, guided)
  assert.ok(message().detail.includes(guided.count + ' hostiles'))
})
test('Orna covers the government job beside a follow-up, and a military watch still counts', () => {
  const c = createCompany(86)
  const job = offers(c).find((m) => m.stage === 1)!
  fieldImpact(c, job, 'Secured', 0)
  advance(c)
  const list = offers(c)
  assert.equal(list.length, 4)
  assert.equal(list[0].stage, 2)
  const local = localSpot(c, list)
  assert.equal(local.client, 'Drevnik')
  // No desk is empty any more, so the one watch of the day can go anywhere.
  const other = structuredClone(c)
  listen(other, stations.USA.frequency, list)
  assert.equal(onAir(other), 'USA')
  listen(c, stations.Orna.frequency, list)
  assert.equal(sourceFor(c, local), 'Orna')
  const loaded = loadCompany(JSON.stringify(c))
  assert.equal(
    sourceFor(
      loaded,
      offers(loaded).find((m) => m.map === local.map)!,
    ),
    'Orna',
  )
})
