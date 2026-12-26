import { hearCount, hearAnswer } from './aftermath'
import { soundPath } from './acoustics'
import { distance } from './arena'
import { alarm, reactToSquad } from './human'
import { last, clamp, lifelike } from './model'
import { hearCue, note, reaction } from './perception'
import { strain } from './psychology'
import { lines, type VoiceCue } from './voice'
import type { Battle, Unit } from './sim'

const shoutReach = 34

function audible(b: Battle, listener: Unit, cue: VoiceCue) {
  const from = { x: cue.x, y: cue.y, lift: listener.lift }
  const d = distance(listener, from)
  if (d > shoutReach) return
  if (!b.environment) return d <= 22 ? { d, muffled: false, rain: false, length: d } : undefined
  const path = soundPath(b.environment, listener, from)
  const masked = listener.stress * 0.08 + listener.fatigue * 0.03
  const reach = shoutReach + listener.s.stats.Awareness * 0.45 - masked
  if (path.quietCost > reach) return
  return { d, muffled: path.muffled, rain: path.rain, length: path.length }
}

function glance(b: Battle, u: Unit, cue: VoiceCue, ally: boolean) {
  const brief = lifelike(b) && ally && cue.line !== 'contact' && cue.line !== 'grenade'
  u.mind.heardVoice = {
    line: cue.line,
    x: cue.x,
    y: cue.y,
    at: cue.time,
    until: cue.time + (brief ? 0.85 : ally ? 1.8 : 2.4),
    ally,
    from: cue.id,
    ...(ally && cue.toward ? { toward: cue.toward } : {}),
  }
  u.nextThink = Math.min(u.nextThink, cue.time + reaction(u) * 0.45)
}

function teammate(b: Battle, u: Unit, speaker: Unit | undefined, cue: VoiceCue) {
  const name = speaker ? last(speaker.s) : 'A teammate'
  if (cue.line === 'medic' || cue.line === 'hurt' || cue.line === 'cry') {
    alarm(u, cue.line === 'cry' ? 11 : 7)
    if (speaker && !speaker.dead) u.nextAid = Math.min(u.nextAid, b.time)
    // He knows the voice and roughly where it came from.
    if (lifelike(b) && speaker && cue.line !== 'cry')
      u.mind.heardDown.set(speaker.s.id, { x: cue.x, y: cue.y, at: b.time })
    note(
      b,
      u,
      'Sound',
      'Heard ' + name + ' hit',
      lines[cue.line] + ' Turned toward the shout. Aid is more urgent if a kit is free.',
    )
    return
  }
  if (cue.line === 'panic') {
    alarm(u, 9)
    if (speaker) reactToSquad(b, u, speaker, 'Panic')
    note(b, u, 'Sound', 'Heard panic', name + ' shouted to get down. Checking that direction.')
    return
  }
  if (cue.line === 'drag') {
    note(b, u, 'Sound', 'Cover the pull', name + ' is dragging a casualty and asked for cover.')
    return
  }
  if (cue.line === 'loss') {
    alarm(u, 8)
    if (speaker) reactToSquad(b, u, speaker, 'Loss')
    note(b, u, 'Sound', 'Heard a loss', name + ' cried out over a fallen man.')
    return
  }
  if (cue.line === 'surrender') {
    note(
      b,
      u,
      'Sound',
      'Heard a surrender',
      'Someone nearby called that they give up. Check before firing.',
    )
    return
  }
  if (cue.line === 'aid' || cue.line === 'safe') {
    u.stress = clamp(u.stress - 3)
    note(b, u, 'Sound', 'Heard help', name + ' is working on a casualty.')
    return
  }
  if (cue.line === 'contact') {
    note(b, u, 'Sound', 'Contact call', name + ' shouted a contact. Searching that bearing.')
    return
  }
  if (cue.line === 'reloading') {
    note(b, u, 'Sound', 'Reloading call', name + ' is changing magazines. Watch his lane.')
    return
  }
  if (cue.line === 'covering') {
    note(b, u, 'Sound', 'Covering call', name + ' is covering. A short bound is more acceptable.')
    return
  }
  if (cue.line === 'grenade') {
    alarm(u, 9)
    note(b, u, 'Sound', 'Grenade call', name + ' shouted a warning.')
    return
  }
  if (cue.line === 'command' || cue.line === 'flank' || cue.line === 'back') {
    u.stress = clamp(u.stress - 2)
    note(b, u, 'Sound', 'Heard an order', name + ' · ' + lines[cue.line])
    return
  }
  if (cue.line === 'check') {
    if (speaker) hearCount(b, u, speaker)
    return
  }
  if (cue.line === 'fine' || cue.line === 'wounded') {
    if (speaker) hearAnswer(b, u, speaker, cue.line)
    return
  }
  if (cue.line === 'moving') {
    note(b, u, 'Sound', 'Moving call', name + ' is moving. Hold the lane if you can see it.')
  }
}

function enemyShout(
  b: Battle,
  u: Unit,
  cue: VoiceCue,
  heard: { length: number; muffled: boolean; rain: boolean },
) {
  const label =
    cue.line === 'surrender'
      ? 'Surrender shout'
      : cue.line === 'panic' || cue.line === 'cry' || cue.line === 'hurt'
        ? 'Enemy shout'
        : 'Shout'
  hearCue(b, u, { x: cue.x, y: cue.y, lift: u.lift }, label, heard.length, heard.muffled, heard.rain)
  note(b, u, 'Sound', label, 'A shout from an unseen speaker. No identity from the voice alone.')
}

// Voices already on the tape become local hearing. A missed or muffled shout
// can still turn a head without granting identity or a live position later.
export function hearVoices(b: Battle, u: Unit) {
  if (b.revision < 63 || u.down || u.reserve) return
  const m = u.mind
  if (m.voiceHeard > b.voices.length) m.voiceHeard = 0
  for (let i = m.voiceHeard; i < b.voices.length; i++) {
    const cue = b.voices[i]
    if (cue.id === u.s.id) continue
    const delay = 0.06 + distance(u, cue) * 0.012
    if (b.time < cue.time + delay) break
    const heard = audible(b, u, cue)
    if (!heard) continue
    const speaker = b.units.find((v) => v.s.id === cue.id)
    const ally = !!speaker && speaker.side === u.side
    if (ally && cue.line !== 'hurt' && cue.line !== 'medic') u.mind.companyAt = b.time
    const miss =
      strain(u) * 0.22 +
      (heard.muffled ? 0.18 : 0) +
      (heard.rain ? 0.08 : 0) +
      Math.max(0, heard.d - 16) * 0.012
    const roll =
      ((Math.imul(b.plan.mission.seed ^ cue.id, 0x9e3779b1) ^ Math.imul(u.s.id + i + 1, 0x85ebca6b)) >>>
        0) /
      4294967296
    glance(b, u, cue, ally)
    if (roll < miss) {
      note(
        b,
        u,
        'Sound',
        'Heard a shout',
        'A voice carried from the ' +
          (cue.x >= u.x ? 'east' : 'west') +
          ', but the words were lost. Looking that way.',
      )
      if (!ally) enemyShout(b, u, cue, heard)
      continue
    }
    if (ally) teammate(b, u, speaker, cue)
    else enemyShout(b, u, cue, heard)
  }
  while (m.voiceHeard < b.voices.length && b.time >= b.voices[m.voiceHeard].time + 0.06) {
    const cue = b.voices[m.voiceHeard]
    if (b.time < cue.time + 0.06 + distance(u, cue) * 0.012) break
    m.voiceHeard++
  }
}

export function heardLook(u: Unit, now: number) {
  const heard = u.mind.heardVoice
  if (!heard || now >= heard.until) return
  // An enemy shout only supplies the listener's own sound estimate.
  if (!heard.ally) {
    const sound = u.mind.heard[0]
    if (sound && now - sound.time < 3.2) return { x: sound.x, y: sound.y }
    return
  }
  // First at the man who shouted, then where he is pointing.
  if (heard.toward && now > heard.at + 0.4) return heard.toward
  u.mind.headOnly = u.mind.lifelike
  return { x: heard.x, y: heard.y }
}
