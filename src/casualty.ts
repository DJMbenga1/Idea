// Which cries and injury sounds a playback listener hears. This only reads the battle,
// so the simulation, its seeded RNG and AI hearing are unaffected.
import type { Wound } from './care'
import { injuryEffect } from './trauma'
import { observable } from './field'
import type { Battle, Unit } from './sim'

export type CasualtyCue = {
  unit: Unit
  clip: string
  gain: number
  delay: number
  // A voice stops if its owner dies or passes out. Impacts always play out.
  vocal: boolean
}

export const takes = { agony: 8, scream: 9, yelp: 7, moan: 4, flesh: 3, bone: 2, sever: 2, fall: 2 }
const agonyVoices = 2 // long screams at once
const voices = 4 // cries of any kind at once

export function major(w: Wound) {
  return !w.blunt && (!!w.severed || !!injuryEffect(w) || w.severity >= 0.6 || w.bleed >= 1)
}
const awake = (u: Unit) => !u.dead && u.conscious >= 1

type Voice = { until: number; kind: 'agony' | 'minor' | 'moan'; next?: number; count: number }

export class Casualties {
  private state = new WeakMap<Unit, Voice>()

  private clip(kind: keyof typeof takes, u: Unit, n: number) {
    return kind + '-' + (1 + ((u.s.id * 3 + n) % takes[kind]))
  }
  private voice(u: Unit, time: number) {
    let v = this.state.get(u)
    // A rewound tape starts afresh.
    if (!v || v.until > time + 8) this.state.set(u, (v = { until: 0, kind: 'minor', count: 0 }))
    return v
  }
  private active(b: Battle, kind?: Voice['kind']) {
    return b.units.filter((u) => {
      const v = this.state.get(u)
      return v && v.until > b.time && awake(u) && (!kind || v.kind === kind)
    }).length
  }
  clear() {
    this.state = new WeakMap()
  }
  cues(b: Battle, since: number, observer?: Unit, gore = false): CasualtyCue[] {
    const out: CasualtyCue[] = []
    const fresh = (time: number) => time > since && time <= b.time
    for (const u of b.units) {
      // Own side is heard like its radio calls. Enemies only while in sight.
      if (u.reserve || u.evacuatedAt != null || (observer && !observable(u, observer))) continue
      const hits = u.wounds.filter((w) => fresh(w.time))
      const fell = u.down && u.fell != null && fresh(u.fell)
      const add = (clip: string, gain: number, delay = 0, vocal = false) =>
        out.push({ unit: u, clip, gain, delay, vocal })
      const v = this.voice(u, b.time)
      const n = u.wounds.length + v.count
      if (gore)
        for (const w of hits) {
          if (w.blunt) continue
          const effect = injuryEffect(w)
          if (effect === 'Amputation') {
            add(this.clip('sever', u, n), 0.75)
            add('spatter', 0.55, 0.16)
          } else if (effect === 'Open skull') {
            add('skull', 0.75)
            add('spatter', 0.5, 0.1)
          } else {
            add(this.clip('flesh', u, n), 0.65)
            if (effect === 'Evisceration' || effect === 'Open chest') add('spatter', 0.5, 0.1)
            else if (w.limb && w.severity >= 0.6) add(this.clip('bone', u, n), 0.6, 0.03)
          }
        }
      if (fell) add(this.clip('fall', u, n), 0.45, 0.45)
      if (!awake(u)) continue
      // A wound he has not noticed yet draws no cry until it starts to hurt.
      const felt = u.wounds.filter((w) => w.noticed !== false && fresh(w.feltAt ?? w.time))
      if (felt.length) {
        const bad = felt.some(major)
        const busy = v.until > b.time
        // A worse wound interrupts a smaller cry. Otherwise let the man finish.
        if (busy && (v.kind === 'agony' || (v.kind === 'minor' && !bad))) continue
        if (this.active(b) >= voices && !bad) continue
        v.count++
        v.next = undefined
        if (bad && this.active(b, 'agony') < agonyVoices) {
          v.kind = 'agony'
          v.until = b.time + 6
          add(this.clip('agony', u, v.count), 0.75, 0.12, true)
        } else {
          const light = !bad && felt.every((w) => w.blunt || w.severity < 0.3)
          v.kind = 'minor'
          v.until = b.time + 2
          add(this.clip(light ? 'yelp' : 'scream', u, v.count), light ? 0.5 : 0.55, 0.08, true)
        }
        continue
      }
      // The wounded on the ground keep making noise until they are treated or pass out.
      if (!u.down || !u.wounds.some((w) => !w.blunt)) continue
      v.next ??= Math.max(v.until, b.time) + 3 + (u.s.id % 4)
      if (b.time < v.next || v.until > b.time || this.active(b, 'moan') >= 2) continue
      v.count++
      v.kind = 'moan'
      v.until = b.time + 3
      v.next = b.time + 9 + ((u.s.id + v.count) % 6)
      const chest = u.wounds.some((w) => !w.blunt && w.part === 'torso')
      if (chest && v.count % 3 === 0) add('choke', 0.3, 0, true)
      else add(this.clip('moan', u, v.count), 0.4, 0, true)
    }
    return out
  }
}
