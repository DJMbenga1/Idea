import type { Point } from './arena'
import { lifelike } from './model'
import type { Battle, Unit } from './sim'

export const lines = {
  hurt: "Ah! I'm hit!",
  cry: 'Aaaagh! Oh, God!',
  medic: 'Medic! I need a medic!',
  panic: 'No! No! Get down!',
  aid: "Stay with me. I've got you.",
  drag: "Cover me! I'm pulling him out!",
  loss: 'No! Get up! Please!',
  safe: "He's clear. Take him!",
  surrender: "Don't shoot! I give up!",
  contact: 'Contact!',
  reloading: 'Reloading!',
  covering: 'Covering!',
  moving: 'Moving!',
  grenade: 'Grenade!',
  command: "On me! I've got the squad!",
  flank: 'Go round the side!',
  back: 'Fall back! Fall back!',
  check: 'Anyone hit? Sound off!',
  fine: "I'm all right.",
  wounded: "I'm hit, but I'm still here.",
}
export type VoiceCue = {
  line: keyof typeof lines
  time: number
  id: number
  side: number
  x: number
  y: number
  // A rough direction the shout pointed out.
  toward?: Point
}

// The tape stores the original speaker position. From v0.38.0 nearby soldiers
// hear the shout on their next scan. Hearing never copies a hidden identity.
export function speak(b: Battle, u: Unit, line: VoiceCue['line'], toward?: Point) {
  const calling = lifelike(b) && u.conscious > 12 && (line === 'medic' || line === 'hurt')
  if (b.revision < 13 || u.dead || u.reserve || (u.down && !u.human.surrendered && !calling)) return
  if (line !== 'surrender' && line !== 'grenade' && b.time - u.spokeAt < 1.8) return
  // Pointing out a contact is one word. It never swallows a more useful call.
  if (!toward) u.spokeAt = b.time
  b.voices.push({
    line,
    time: b.time,
    id: u.s.id,
    side: u.side,
    x: u.x,
    y: u.y,
    ...(toward ? { toward } : {}),
  })
  if (b.revision < 63) return
  for (const v of b.units) {
    if (v === u || v.down || v.reserve) continue
    const dx = v.x - u.x,
      dy = v.y - u.y
    if (dx * dx + dy * dy > 36 * 36) continue
    v.nextThink = Math.min(v.nextThink, b.time + 0.08)
  }
}
