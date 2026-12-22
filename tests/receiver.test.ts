import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { advance, createCompany, loadCompany, offers } from '../src/campaign'
import { transmissions, morning, transcripts, clipId } from '../src/broadcast'
import { fieldImpact, recruitSource } from '../src/world'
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
test('tuning is read-only, and radio jobs match the signed offers on both sides', () => {
  const c = createCompany(29)
  for (let i = 0; i < 25; i++) {
    const before = JSON.stringify(c)
    for (const preset of [1, 2] as const) {
      const messages = transmissions(c, preset)
      const client = preset === 1 ? 'USA' : 'USSR'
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
test('a two-day agreement keeps the other liaison and Lifeline off the air', () => {
  const c = createCompany(1337)
  const job = offers(c).find((m) => m.stage === 1)!
  fieldImpact(c, job, 'Secured', 0)
  advance(c)
  const calls = [...transmissions(c, 1), ...transmissions(c, 2)]
  assert.equal(calls.length, 2)
  assert.deepEqual(
    calls.filter((v) => v.order).map((v) => v.order),
    offers(c),
  )
  assert.equal(calls.filter((v) => v.clip.endsWith('-waiting')).length, 1)
  assert.ok(morning(c).includes(job.name))
})
