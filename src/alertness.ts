import { distance, sight } from './arena'
import { eyeHeight } from './body'
import { last, type Soldier } from './model'
import type { Contact } from './perception'
import { note } from './psychology'
import type { Battle, Unit } from './sim'

export function sleepDelay(s: Soldier) {
  const debt = s.sleep?.debt ?? 0
  return debt >= 2 ? (4 + 3 * debt) / 100 : 0
}
export function morningResponse(b: Battle, u: Unit, c: Contact, delay: number) {
  const state = u.reflection,
    sleep = u.s.sleep
  if (b.revision < 27 || !state || !sleep || u.down || u.reserve || !c.visible) return delay
  const prior = state.events.filter((e) => e.kind === 'Sleep loss' || e.kind === 'Watch partner')
  // A second lapse requires a new encounter well after the first one.
  if (prior.length && (sleep.debt < 5 || prior.length >= 2 || b.time - prior[0].time < 25)) return delay
  const cost = sleepDelay(u.s) * (c.cued ? 0.5 : 1)
  const helper =
    sleep.cover == null || c.id == null || prior.length
      ? undefined
      : b.units.find(
          (v) =>
            v.s.id === sleep.cover &&
            v.side === u.side &&
            u !== v &&
            !v.down &&
            !v.reserve &&
            !v.pinned &&
            v.stunnedUntil <= b.time &&
            v.panickedUntil <= b.time &&
            Math.abs((v.lift ?? 0) - (u.lift ?? 0)) <= 0.6 &&
            distance(u, v) <= 9 &&
            v.mind.contacts.some((other) => other.visible && other.id === c.id) &&
            sight(b.boxes, b.terrain, u, v, eyeHeight(u, b.time), eyeHeight(v, b.time)),
        )
  // Neither soldier acquires information from this check. Both must have
  // already seen the same contact for the partner to prompt a response.
  const next = Math.max(0.15, delay + cost - (helper ? 0.1 : 0))
  if (!helper && !cost) return delay
  const kind = helper ? 'Watch partner' : 'Sleep loss'
  const detail =
    sleep.debt +
    ' h owed. ' +
    (cost
      ? 'Recognition delay +' +
        cost.toFixed(3) +
        ' s. ' +
        (c.cued ? 'Prior warning halved the delay. ' : '')
      : '') +
    (helper ? last(helper.s) + ' saw the same contact and called out. ' : '') +
    'Response ' +
    delay.toFixed(3) +
    ' → ' +
    next.toFixed(3) +
    ' s.'
  state.events.push({
    kind,
    origin: sleep.day,
    time: b.time,
    detail,
    ...(helper ? { peer: helper.s.id } : {}),
  })
  note(b, u, 'Judgment', kind, detail)
  return next
}
