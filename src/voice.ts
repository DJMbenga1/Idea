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
}
export type VoiceCue = {
  line: keyof typeof lines
  time: number
  id: number
  side: number
  x: number
  y: number
}

// The tape stores the original speaker position. Listening never influences AI.
export function speak(b: Battle, u: Unit, line: VoiceCue['line']) {
  if (b.revision < 13 || u.dead || u.reserve || (u.down && !u.human.surrendered)) return
  if (line !== 'surrender' && b.time - u.spokeAt < 1.8) return
  u.spokeAt = b.time
  b.voices.push({ line, time: b.time, id: u.s.id, side: u.side, x: u.x, y: u.y })
}
