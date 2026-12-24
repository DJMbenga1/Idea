// Persistent campaign state is only written at settlement or at base.
// A replay draws on its original roster and cannot apply these changes twice.
import type { Company, Result } from './campaign'
import { account, supportLines, type Incident } from './reflections'
import { entry, memberById, personality, type File } from './career'
import { meet, options } from './companyLife'
import { shiftCharacter } from './growth'
import { identityOf, sharedValue } from './identity'
import { clamp, last, places, weapons, type Soldier } from './model'
import {
  canSteady,
  nameOf,
  sameReminder,
  weaponKey,
  weaponMemory,
  positive,
  strongest,
  source,
  type Pattern,
  type Trace,
  type Reflection,
} from './outlook'
import { affinity, reputation, signed, type Dimension } from './social'
import type { Unit } from './sim'

const crossed = (a: number, b: number) => (a < 35 && b >= 35) || (a < 65 && b >= 65)
export function settleOutlook(c: Company, field: Unit[], results: Result[], revision: number) {
  const mission = c.reports[0].record.plan.mission
  // Friends at base receive the news, never an eyewitness memory, guilt
  // from seeing the death or a deployment credit.
  const away = c.team.filter((s) => !field.some((u) => u.s.id === s.id))
  for (const v of field.filter((u) => u.dead)) {
    for (const s of away) {
      if (s.outlook)
        s.outlook.traces = s.outlook.traces.filter((t) => t.kind !== 'Safe hands' || t.peer !== v.s.id)
      if (
        affinity(s, v.s.id) < 55 &&
        v.s.partner !== s.id &&
        !(revision >= 46 && c.files[s.id].life?.regular?.peer === v.s.id)
      )
        continue
      const state = (s.outlook ??= { strain: 0, traces: [] })
      state.strain = clamp(state.strain + 16)
      const name = last(v.s)
      const trace: Trace = {
        kind: 'Grief',
        peer: v.s.id,
        name,
        day: c.day,
        operation: mission.name,
        map: mission.map,
        count: 1,
        strength: 40,
        detail: '',
      }
      trace.quote = account(s, personality(s), trace, 'news')
      trace.detail = 'Heard of the loss at base. “' + trace.quote + '”'
      state.traces.push(trace)
      state.traces.sort((a, b) => b.strength - a.strength)
      entry(c.files[s.id], c.day, 'Character', 'Grief · ' + name, mission.name + ' · ' + trace.detail)
    }
  }
  for (const u of field) {
    if (!u.reflection || u.reserve || !u.social) continue
    const s = memberById(c, u.s.id)!,
      f = c.files[s.id],
      t = f.tours.at(-1)!,
      row = results.find((r) => r.id === s.id)!
    const before = s.outlook?.strain ?? 0,
      raw = u.reflection
    const record: Reflection = (t.reflection = {
      before,
      after: before,
      peak: Math.round(raw.peak),
      pinned: Math.round(raw.pinned * 10) / 10,
      notes: [],
      events: raw.events.map((e) => ({ ...e })),
    })
    if (u.dead || u.lost) continue
    const state = (s.outlook ??= { strain: 0, traces: [] })
    const hurt = !!(u.injury || u.wounds.length),
      captive = !!c.captives?.some((p) => p.soldier === s)
    const fieldEvents = u.social.events
    const actualSupport =
      fieldEvents.find((e) => e.kind === 'Received aid') ??
      fieldEvents.find((e) => e.kind === 'Reassured')
    const support = u.evacuatedBy ?? actualSupport?.peer
    const helped = support != null && support !== s.id ? memberById(c, support) : undefined
    const marked = new Set<Trace>()
    const changed = new Set<Dimension>()
    const note = (message: string) => record.notes.push(message)
    function change(k: Dimension, amount: number, cause: string) {
      if (changed.has(k)) return
      const delta = shiftCharacter(s, f, c.day, k, amount, t.name + ' · ' + cause)
      if (delta) {
        changed.add(k)
        note(cause + ' · ' + k + ' ' + signed(delta) + '.')
      }
    }
    function mark(kind: Pattern, weight: number, detail: string, incident: Incident, peer?: Soldier) {
      const weapon = kind === 'Weapon doubt' ? weaponKey(u.s) : undefined
      const existing = weapon ? weaponMemory(s, weapon) : strongest(s, kind, peer?.id)
      const trace: Trace = existing ?? {
        kind,
        operation: t.name,
        map: t.map,
        day: t.day,
        ...(peer ? { peer: peer.id, name: last(peer) } : {}),
        ...(weapon ? { weapon, name: weapon } : {}),
        strength: 0,
        count: 0,
        detail: '',
      }
      if (marked.has(trace)) return trace
      if (!existing) state.traces.push(trace)
      marked.add(trace)
      trace.count++
      trace.strength = clamp(existing ? trace.strength + Math.round(weight * 0.52) : weight)
      if (existing) {
        trace.day = t.day
        trace.operation = t.name
        trace.map = t.map
      }
      if (peer) trace.name = last(peer)
      trace.quote = account(
        u.s,
        u.trait,
        trace,
        incident,
        incident === 'retaliation' && intended
          ? last(intended.s)
          : incident === 'mistake' && harmed
            ? last(harmed.s)
            : undefined,
      )
      trace.incident = incident
      trace.detail = detail + ' “' + trace.quote + '”'
      const line = nameOf(trace) + ' · ' + trace.detail
      note(line)
      if (!existing) entry(f, t.day, 'Character', nameOf(trace), t.name + ' · ' + trace.detail)
      return trace
    }
    const sensitive = u.social.values.Sensitivity,
      empathy = u.social.values.Empathy
    const coping = f.traits.coping
    const losses = field.filter(
      (v) =>
        v !== u &&
        v.dead &&
        !v.reserve &&
        (u.mind.witnessed.has(v.s.id) ||
          raw.saw.has(v.s.id) ||
          u.s.partner === v.s.id ||
          affinity(u.s, v.s.id) >= 55 ||
          (revision >= 46 && f.life?.regular?.peer === v.s.id)),
    )
    let burden = Math.min(
      14,
      raw.underFire * 0.7 + raw.pinned * 1.6 + Math.max(0, raw.peak - 38) * 0.105,
    )
    // This is a post-operation reckoning. Kill credit is never available
    // to the observer during the engagement.
    if (u.shots) burden += 2
    const intended = u.feud?.outcome === 'Fired' ? field.find((v) => v.s.id === u.feud!.peer) : undefined
    const harmed = field.find((v) => v !== u && v !== intended && v.friendlyHits.includes(s.id))
    const first = u.kills > 0 && u.s.kills === 0
    const conflicted =
      u.kills > 0 && sensitive + empathy > 120 && (raw.peak >= 25 || u.kills > 1 || raw.saw.size > 0)
    if (u.kills) burden += Math.min(8, Math.ceil(u.kills * (empathy >= 60 ? 4 : 2)))
    if (intended) {
      burden += 24
      mark('Second thoughts', 80, 'Fired deliberately at ' + last(intended.s) + '.', 'retaliation')
    } else if (harmed || first || conflicted) {
      burden += harmed ? 20 : first ? 10 : 7
      const reason = harmed
        ? 'Hit ' + last(harmed.s) + ' by mistake.'
        : first
          ? 'First confirmed kill with the company.'
          : 'A difficult engagement stayed with him.'
      const tr = mark(
        'Second thoughts',
        harmed ? 68 : empathy >= 55 ? 48 : 29,
        reason,
        harmed ? 'mistake' : first ? 'firstKill' : 'killing',
      )
      if (harmed || tr.count % 2 === 0) change('Initiative', -1, 'More reluctant to commit to a shot')
      if (harmed && s.history) {
        const prior = s.history.guilt
        s.history.guilt = clamp(prior + 15)
        note('Guilt ' + prior + ' → ' + s.history.guilt + ' after wounding ' + last(harmed.s) + '.')
      }
    }
    if (raw.saw.size) burden += Math.min(12, raw.saw.size * 5)
    if (hurt) burden += u.down ? 21 : 12
    if (captive) burden += 25
    if (u.breakdowns) burden += Math.min(25, 13 + u.breakdowns * 5)
    for (const v of losses) {
      const close =
        affinity(u.s, v.s.id) >= 50 ||
        u.s.partner === v.s.id ||
        (revision >= 46 && f.life?.regular?.peer === v.s.id)
      const direct = raw.saw.has(v.s.id)
      burden += (close ? 23 : 11) + (direct ? 5 : 0)
      mark(
        'Grief',
        (close ? 56 : 36) + (direct ? 10 : 0),
        direct
          ? 'Saw ' + last(v.s) + ' fall.'
          : u.mind.witnessed.has(v.s.id)
            ? 'Heard ' + last(v.s) + ' go down.'
            : 'Learned of the death on return.',
        direct ? 'sawLoss' : 'heardLoss',
        v.s,
      )
      if (empathy >= 55) change('Empathy', 2, 'Drawn to others after losing ' + last(v.s))
      else change('Sensitivity', 2, 'Loss of ' + last(v.s))
      change('Initiative', -1, 'More hesitant after the loss')
    }
    state.traces = state.traces.filter(
      (tr) => tr.kind !== 'Safe hands' || !field.some((v) => v.dead && v.s.id === tr.peer),
    )
    if (hurt || raw.pinned >= 3 || raw.peak >= 76) {
      const stopped = u.wounds.some((w) => w.blunt)
      const cause: [string, Incident] = raw.breached
        ? ['A round penetrated his plate.', 'breach']
        : stopped
          ? ['His vest stopped a round.', 'stopped']
          : hurt
            ? ['Wounded during the operation.', 'wound']
            : [
                raw.pinned >= 3
                  ? 'Pinned for ' + record.pinned + ' seconds.'
                  : 'Overwhelmed by incoming fire.',
                u.s.history?.ptsd ? 'trauma' : raw.pinned >= 3 ? 'pinned' : 'fire',
              ]
      const x = mark(
        'Under fire',
        Math.round(27 + (hurt ? 13 : 0) + sensitive * 0.15 + Math.min(13, raw.pinned)),
        ...cause,
      )
      if (x.count % 2 === 0) change('Initiative', -1, 'Repeated exposure to fire')
      if (x.count >= 2 && sensitive >= 55) change('Sensitivity', 1, 'Anticipating fire')
    }
    if (captive || u.breakdowns || (raw.alone && raw.peak >= 55)) {
      mark(
        'Isolation',
        captive ? 75 : 46,
        captive
          ? 'Taken prisoner.'
          : u.breakdowns
            ? 'Lost composure in contact.'
            : 'Under pressure without support in sight.',
        captive ? 'captive' : u.breakdowns ? 'panic' : 'alone',
      )
      if (u.social.values.Cooperation >= 50) change('Cooperation', 1, 'Wants to stay closer to the team')
      else change('Initiative', -1, 'Reluctant to move alone')
    }
    const assailants = field.filter((v) => v.feud?.outcome === 'Fired' && v.feud.peer === s.id)
    const breaks = new Set([
      ...assailants.map((v) => v.s.id),
      ...u.friendlyHits,
      ...fieldEvents.filter((e) => e.kind === 'Cover lost').map((e) => e.peer),
    ])
    for (const id of breaks) {
      const v = memberById(c, id)
      if (!v || v === s || !c.team.includes(v)) continue
      const hit = u.friendlyHits.includes(id)
      const attacked = assailants.some((v) => v.s.id === id)
      burden += attacked ? 24 : hit ? 14 : 5
      const x = mark(
        'Doubt',
        attacked ? 90 : hit ? 66 : 38,
        attacked
          ? 'Targeted by a teammate.'
          : hit
            ? 'Hit by friendly fire.'
            : 'Agreed cover was withdrawn.',
        attacked ? 'betrayal' : hit ? 'friendlyFire' : 'cover',
        v,
      )
      if (x.count % 2 === 0) change('Cooperation', -1, 'Repeated letdowns by ' + last(v))
    }
    if (helped && c.team.includes(helped)) {
      const treated = u.treatedBy === support || actualSupport?.kind === 'Received aid'
      const x = mark(
        'Safe hands',
        treated || u.evacuatedBy === support ? 58 : 32,
        u.evacuatedBy === support
          ? 'Brought to safety.'
          : treated
            ? 'Received first aid.'
            : 'Talked down under pressure.',
        u.evacuatedBy === support ? 'carried' : treated ? 'aid' : 'voice',
        helped,
      )
      if (x.count % 3 === 0) change('Empathy', 1, 'Repeated help from ' + last(helped))
    }
    const rallied = u.breakdowns > 0 && u.ralliedAt > 0 && u.panickedUntil <= 0
    if (
      !u.down &&
      (rallied || (!u.breakdowns && !hurt && raw.peak >= 48 && u.shots > 0 && u.stress < 30))
    ) {
      const x = mark(
        'Self-belief',
        34,
        rallied
          ? 'Rallied and returned to the fight.'
          : 'Recovered from heavy pressure without breaking.',
        rallied ? 'rally' : 'steady',
      )
      if (x.count % 2 === 0) {
        change('Sensitivity', -1, 'Learned to recover under fire')
        change('Initiative', 1, 'Confidence earned under pressure')
      }
    }
    if (revision >= 45) {
      if (u.jams) {
        const fault = raw.fault ?? (u.duds ? 'Misfire' : 'Feed jam')
        const repeated = !!weaponMemory(u.s) || u.jams > 1
        const model = weapons[u.s.gun].name
        const description = u.jams === 1 ? fault : u.jams + ' stoppages, last a ' + fault.toLowerCase()
        mark(
          'Weapon doubt',
          Math.min(65, 25 + 8 * u.jams + Math.round(sensitive * 0.1)),
          description + ' with ' + model + '.',
          repeated ? 'repeatFault' : fault === 'Misfire' ? 'misfire' : 'feed',
        )
        burden += Math.min(10, 3 * u.jams)
      }

      // Only compare this person's own deployments. A change of employer
      // elsewhere in the company is not a memory of fighting on both sides.
      const previous = f.tours.findLast((v) => v !== t && v.map === t.map)
      const won = t.outcome === 'Secured'
      const rescue = mission.rescue || mission.task === 'Evacuation'
      const protection = mission.task === 'Village defense' || mission.task === 'Convoy escort'
      const divided = previous && previous.client !== t.client
      const setback = !won && (raw.peak >= 40 || hurt || u.shots > 0)
      if (!captive && (divided || (won && losses.length) || (!won && rescue) || setback)) {
        const incident =
          !won && rescue ? 'unfinished' : won && losses.length ? 'cost' : divided ? 'divided' : 'setback'
        const reason =
          incident === 'unfinished'
            ? 'Could not complete the evacuation.'
            : incident === 'cost'
              ? 'Secured the contract but lost ' + last(losses[0].s) + '.'
              : incident === 'divided'
                ? 'Back in ' +
                  places[t.map] +
                  ' for ' +
                  t.client +
                  ' after serving ' +
                  previous!.client +
                  ' here.'
                : 'Came under pressure on an unsuccessful contract.'
        const x = mark(
          'War weariness',
          Math.round(21 + sensitive * 0.15 + (losses.length ? 12 : 0)),
          reason,
          incident,
        )
        burden += losses.length ? 5 : 3
        if (x.count % 3 === 0) change('Initiative', -1, 'Growing doubts about the war')
      }
      if (!captive && (u.evacuations || u.helped || (won && (protection || rescue)))) {
        const reason = u.evacuations
          ? 'Brought a casualty to safety.'
          : u.helped
            ? 'Treated a teammate.'
            : mission.task === 'Village defense'
              ? 'Held the village shelter.'
              : mission.task === 'Convoy escort'
                ? 'Got the convoy through.'
                : mission.task === 'Evacuation'
                  ? 'Covered the evacuation buses.'
                  : 'Helped bring the stranded crew home.'
        const x = mark('Purpose', Math.round(27 + empathy * 0.18), reason, 'purpose')
        if (x.count % 3 === 0) change('Cooperation', 1, 'Found a reason to look after others')
      }
    }
    // Corrective experiences require the same cue or the same person. A quiet
    // patrol can lower the burden but cannot by itself restore interpersonal trust.
    for (const tr of state.traces) {
      if (marked.has(tr)) continue
      if (tr.kind === 'Weapon doubt') {
        if (tr.weapon === weaponKey(u.s) && !u.jams && u.shots >= 3) {
          const before = tr.strength
          tr.strength -= 18
          note(
            nameOf(tr) +
              ' · ' +
              u.shots +
              ' rounds without a stoppage. “I’m starting to trust it again.” Strength ' +
              before +
              ' → ' +
              Math.max(0, tr.strength) +
              '.',
          )
        }
        continue
      }
      const recalled = record.events.some((e) => sameReminder(tr, e))
      const peer = tr.peer
      const repair =
        tr.kind === 'Doubt' &&
        fieldEvents.some(
          (e) =>
            e.peer === peer &&
            ['Cover held', 'Report confirmed', 'Received aid', 'Reassured'].includes(e.kind),
        )
      const faced =
        recalled && !positive(tr.kind) && tr.kind !== 'Doubt' && !u.down && !u.breakdowns && !hurt
      const relief = repair
        ? 18
        : faced
          ? helped
            ? 12
            : 7
          : positive(tr.kind)
            ? 1
            : tr.kind === 'Doubt'
              ? 0
              : 1
      if (repair || faced) {
        note(
          nameOf(tr) +
            ' · ' +
            (repair
              ? 'Trust rebuilt through reliable support.'
              : 'Met the reminder and came through safely.') +
            ' Strength ' +
            tr.strength +
            ' → ' +
            Math.max(0, tr.strength - relief) +
            '.',
        )
        if (repair && tr.strength <= relief) change('Cooperation', 1, 'Trust restored with ' + tr.name)
        if (faced && tr.strength <= relief) change('Initiative', 1, 'Regained confidence')
      }
      tr.strength -= relief
    }
    state.traces = state.traces.filter((x) => x.strength > 0).sort((a, b) => b.strength - a.strength)
    const susceptibility = clamp(1 + (sensitive - 50) * 0.005 + (11 - coping) * 0.025, 0.62, 1.45)
    const relief = (helped ? 4 : 0) + (rallied ? 4 : 0) + (burden < 1 && !u.down ? 2 : 0)
    state.strain = record.after = clamp(before + Math.round(burden * susceptibility) - relief)
    if (crossed(before, state.strain))
      entry(
        f,
        c.day,
        'Character',
        'Strain increased',
        t.name + ' · ' + before + ' → ' + state.strain + '. Consider time away from the line.',
      )
    if (record.notes.length || before !== state.strain || record.events.length) {
      const line =
        'Outlook · Strain ' +
        before +
        ' → ' +
        state.strain +
        (record.notes[0]
          ? ' · ' + record.notes[0]
          : record.events[0]
            ? ' · ' + record.events[0].detail
            : '')
      ;(row.notes ??= []).push(line)
    }
  }
}

export function hasBurden(s: Soldier) {
  const h = s.history
  return !!(
    s.outlook?.strain ||
    s.outlook?.traces.some((t) => !positive(t.kind)) ||
    h?.trauma ||
    h?.guilt ||
    Object.keys(h?.resentment ?? {}).length
  )
}
export function reliefFor(s: Soldier, f: File, busy: boolean) {
  return (s.restDay ? 14 : busy ? 2 : 6) + Math.floor(f.traits.coping / 6)
}
export function unwind(s: Soldier, f: File, day: number, busy: boolean, counsel = false) {
  const state = s.outlook
  const before = state?.strain ?? 0
  if (state) {
    state.strain = Math.max(0, before - (counsel ? 14 : reliefFor(s, f, busy)))
    for (const tr of state.traces) {
      if (positive(tr.kind) || (tr.kind === 'Doubt' && !counsel)) continue
      tr.strength -= counsel ? 12 : s.restDay ? 5 : busy ? 0 : 1
    }
    state.traces = state.traces.filter((t) => t.strength > 0)
  }
  const delta = 'Strain ' + before + ' → ' + (state?.strain ?? 0) + '.'
  if (!counsel && s.restDay)
    entry(f, day, 'Character', 'Protected rest', delta + ' Stood down from training and deployment.')
  return delta
}
export function rest(c: Company, id: number) {
  const s = c.team.find((v) => v.id === id)
  if (c.battle || c.funds < 0 || !s) return
  if (s.restDay) delete s.restDay
  else s.restDay = true
}
export function listener(c: Company, s: Soldier, v: Soldier, topic?: Trace) {
  const blocked = options(c, s, v).blocked
  const issue = strongest(s, 'Doubt', v.id)
  const trust = reputation(s, v.id)
  const reason =
    blocked ||
    (!s.outlook?.strain && !s.outlook?.traces.some((t) => !positive(t.kind))
      ? 'No concern to discuss.'
      : '')
  const empathy = v.character!.Empathy
  const bond = affinity(s, v.id)
  const attended = s.outlook?.traces.some((t) => t.kind === 'Safe hands' && t.peer === v.id)
  const ready = trust >= 40 && (v.outlook?.strain ?? 0) < 65 && (s.history?.resentment[v.id] ?? 0) < 25
  const self = identityOf(s, c.seed)
  const other = identityOf(v, c.seed)
  const manner =
    (other.facets.Warmth >= 64 ? 2 : 0) +
    (sharedValue(self, other) ? 1 : 0) -
    (self.values.includes('Privacy') && other.facets.Curiosity >= 64 ? 2 : 0)
  const relief = ready
    ? Math.round(
        clamp(
          2 + empathy * 0.07 + bond * 0.045 + (trust - 50) * 0.07 + (attended ? 4 : 0) + manner,
          3,
          16,
        ),
      )
    : 0
  const choice =
    topic && !positive(topic.kind)
      ? s.outlook?.traces.find((t) => sameReminder(t, topic) && t.day === topic.day)
      : undefined
  const concern = choice ?? issue ?? s.outlook?.traces.find((t) => !positive(t.kind))
  return { reason, relief, concern, ready }
}
export function talk(c: Company, id: number, peer: number, day: number, topic?: Trace) {
  const s = c.team.find((t) => t.id === id),
    v = c.team.find((t) => t.id === peer)
  if (!s || !v || s === v || day !== c.day) return
  const { reason, ready, concern, relief } = listener(c, s, v, topic)
  if (reason || !s.outlook) return
  const prior = s.outlook.strain
  const subject = concern ? source(concern) : 'Recent deployments'
  if (ready) {
    s.outlook.strain = Math.max(0, prior - relief)
    if (concern && (concern.kind !== 'Doubt' || v.id === concern.peer)) {
      if (canSteady(concern.kind)) concern.listener = v.id
      concern.strength -= Math.ceil(relief * 0.65)
      s.outlook.traces = s.outlook.traces.filter((t) => t.strength > 0)
    }
  }
  const detail = ready
    ? 'Strain ' +
      prior +
      ' → ' +
      s.outlook.strain +
      '.' +
      (concern ? ' ' + nameOf(concern) + ' · ' + Math.max(0, concern.strength) + '/100.' : '')
    : 'He chose to wait. Try another listener or give them time.'
  const support =
    ready && concern?.listener === v.id && concern.strength > 0
      ? ' Seeing ' + last(v) + ' close by can steady him when this comes back.'
      : ''
  return meet(
    c,
    s,
    v,
    {
      title: ready ? 'Talking it through at base' : 'Not ready to talk',
      context: subject + ' · ' + detail + support,
      lines: supportLines(s, v, ready, concern),
      one: ready ? { bond: 3, trust: 2, guilt: -4, morale: 2 } : {},
      two: ready ? { bond: 2, trust: 1 } : {},
    },
    true,
  )
}
