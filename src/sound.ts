import { weaponFamily } from './model'
import { gasLife, smokeLife } from './ordnance'
import { rescueMarks } from './rescue'
import { releases } from './trauma'
import { altitude, inside, type Point } from './arena'
import { soundPath } from './acoustics'
import { reflections } from './echo'
import { landings } from './spent'
import { flybys } from './experience'
import { observable } from './field'
import { eyeHeight } from './body'
import { signals } from './signals'
import { gait } from './animation'
import { hz, type Battle, type Unit } from './sim'
import type { Camera } from './camera'
import type { VoiceCue } from './voice'
import { clipIds, decodeClip, seamless } from './samples'
import { Casualties, type CasualtyCue } from './casualty'

// Data URLs keep the same clips available from the standalone HTML file.
const clips = import.meta.glob<string>('./voices/*.mp3', {
  eager: true,
  query: '?inline',
  import: 'default',
})

// Recorded takes per gun at four microphone positions. `own` is behind the shooter,
// for the selected soldier's weapon. The CAR-15 covers both AR rifles and the RPK
// replays the AKM slightly lower.
type Gun = { id: string; own: number; near: number; mid: number; far: number; rate: number }
const rifles: Gun[] = [
  { id: 'akm', own: 3, near: 3, mid: 2, far: 2, rate: 1 },
  { id: 'car', own: 3, near: 3, mid: 2, far: 2, rate: 1 },
  { id: 'm14', own: 2, near: 3, mid: 2, far: 2, rate: 1 },
  { id: 'akm', own: 3, near: 3, mid: 2, far: 2, rate: 0.92 },
]
const pistols: Record<string, Gun> = {
  PM: { id: 'pm', own: 2, near: 2, mid: 1, far: 1, rate: 1 },
  M1911A1: { id: 'm1911', own: 2, near: 2, mid: 1, far: 1, rate: 1 },
}
const nearby = 20 // metres at which the middle-distance takes take over
const distant = 60 // and then the far ones
// Set by measurement so that voices stay as loud as they were before the recorded effects.
const LEVEL = 1.2
const VOICE = 0.5
const SIREN = 0.45
const WIND = 0.085
const RAIN = 0.17
type Ground = 'grass' | 'concrete' | 'wood' | 'mud'
type Play = {
  gain?: number
  delay?: number
  cutoff?: number
  rate?: number
  // Gunfire and blasts skip the compressor so their first crack stays whole.
  loud?: boolean
}

// Playback effects never consume the simulation's seeded RNG.
export class BattleAudio {
  // Master level for the bus. The playback screen restores it after a battle.
  readonly level = LEVEL
  ctx = new AudioContext()
  bus = this.ctx.createGain()
  // Everything quieter than gunfire passes through a compressor on the way to the bus.
  private soft = this.ctx.createGain()
  private fires = new Map<Point, AudioBufferSourceNode>()
  rain = this.ctx.createGain()
  voices = new Map<string, AudioBuffer>()
  playing = new Set<AudioBufferSourceNode>()
  private samples = new Map<string, AudioBuffer>()
  private taken = 0
  private effects = new Set<AudioBufferSourceNode>()
  private steps = new WeakMap<Unit, number>()
  private focus?: Unit
  private casualties = new Casualties()
  // Cries and injuries sit outside the effect cap, so gunfire cannot cut a scream short.
  private wounded = new Map<AudioBufferSourceNode, CasualtyCue>()
  private ear = { x: 0, y: 0, z: 0 }
  constructor() {
    const c = this.ctx
    const compressor = c.createDynamicsCompressor()
    compressor.threshold.value = -14
    compressor.knee.value = 8
    compressor.ratio.value = 4
    // Peaks above 0.7 are rounded off instead of squashing the whole mix.
    const trim = c.createGain(),
      clip = c.createWaveShaper()
    trim.gain.value = 0.5
    clip.curve = Float32Array.from({ length: 2049 }, (_, n) => {
      const v = (n - 1024) / 512,
        over = Math.abs(v) - 0.7
      return over <= 0 ? v : Math.sign(v) * (0.7 + 0.26 * Math.tanh(over / 0.3))
    })
    clip.oversample = '2x'
    this.bus.gain.value = this.level
    this.bus.connect(trim).connect(clip).connect(c.destination)
    this.soft.connect(compressor).connect(this.bus)
    this.rain.gain.value = 0
    this.rain.connect(this.soft)
    for (const [path, src] of Object.entries(clips)) {
      void this.loadVoice(path, src)
    }
    for (const id of clipIds) void this.loadSample(id)
  }
  private async loadSample(id: string) {
    try {
      const buffer = await decodeClip(this.ctx, id)
      if (id === 'wind' || id === 'rain') this.bed(seamless(this.ctx, buffer), id)
      else this.samples.set(id, buffer)
    } catch {
      // A missing decoder costs one effect. Captions and play continue.
    }
  }
  private bed(buffer: AudioBuffer, id: 'wind' | 'rain') {
    if (this.ctx.state === 'closed') return
    const src = this.ctx.createBufferSource(),
      gain = this.ctx.createGain()
    src.buffer = buffer
    src.loop = true
    gain.gain.value = id === 'wind' ? WIND : 1
    src.connect(gain).connect(id === 'wind' ? this.soft : this.rain)
    src.start()
  }
  private async loadVoice(path: string, src: string) {
    try {
      const bytes = src.startsWith('data:')
        ? Uint8Array.from(atob(src.split(',')[1]), (ch) => ch.charCodeAt(0)).buffer
        : await (await fetch(src)).arrayBuffer()
      this.voices.set(path, await this.ctx.decodeAudioData(bytes))
    } catch {
      // Keep captions and other sounds available if the browser lacks an MP3 decoder.
    }
  }
  // Convert east/south/height to Web Audio's right/up/back axes. The
  // listener follows the selected soldier (including changes of floor).
  listen(b: Battle, cam: Camera, focus?: Unit) {
    this.focus = focus
    const listener = this.ctx.listener
    const x = focus?.x ?? cam.x,
      y = focus?.y ?? cam.y * 1.4
    const z =
      altitude(b.terrain, focus ?? { x, y }) +
      (focus ? (focus.down ? 0.26 : eyeHeight(focus, b.time)) : 1 + 9 / cam.zoom)
    this.ear = { x, y, z }
    if (listener.positionX) {
      listener.positionX.value = x
      listener.positionY.value = z
      listener.positionZ.value = y
    } else listener.setPosition(x, z, y)
    // Keep the ear at the subject, and screen right in the right ear.
    const sx = cam.orbit?.sx ?? 0,
      sy = cam.orbit?.sy ?? 1
    if (listener.forwardX) {
      listener.forwardX.value = -sx
      listener.forwardZ.value = -sy
    } else listener.setOrientation(-sx, 0, -sy, 0, 1, 0)
  }
  private source(p: Point, z: number, sharp = false) {
    const pan = this.ctx.createPanner()
    // Head filtering blurs a transient, so gunfire is panned plainly.
    pan.panningModel = sharp ? 'equalpower' : 'HRTF'
    pan.distanceModel = 'inverse'
    pan.refDistance = 5
    pan.rolloffFactor = 0.27
    if (pan.positionX) {
      pan.positionX.value = p.x
      pan.positionY.value = z
      pan.positionZ.value = p.y
    } else pan.setPosition(p.x, z, p.y)
    return pan
  }
  private pick(ids: string[]) {
    return ids[this.taken++ % ids.length]
  }
  private sample(
    id: string,
    p: Point,
    z: number,
    { gain = 1, delay = 0, cutoff, rate = 1, loud = false }: Play = {},
  ) {
    const buffer = this.samples.get(id)
    if (!buffer) return
    // Heavy fire replaces the oldest tail instead of dropping the newest shot.
    if (this.effects.size >= 64) {
      const oldest = this.effects.values().next().value!
      this.effects.delete(oldest)
      oldest.stop()
    }
    const src = this.ctx.createBufferSource(),
      level = this.ctx.createGain()
    src.buffer = buffer
    src.playbackRate.value = rate * (0.98 + Math.random() * 0.04)
    level.gain.value = gain
    let out: AudioNode = src.connect(level)
    if (cutoff) {
      const low = this.ctx.createBiquadFilter()
      low.frequency.value = cutoff
      out = out.connect(low)
    }
    out.connect(this.source(p, z, loud)).connect(loud ? this.bus : this.soft)
    this.effects.add(src)
    src.onended = () => this.effects.delete(src)
    src.start(this.ctx.currentTime + delay)
  }
  // Boards indoors, hard standing on paved ground, mud in the rain.
  private ground(b: Battle, p: Point): Ground {
    const env = b.environment
    if (env?.homes.some((h) => inside(h, p))) return 'wood'
    if (
      b.map === 3 &&
      ((p.x >= 20 && p.x <= 80 && p.y >= 25 && p.y <= 45) ||
        (p.x >= 40 && p.x <= 60 && p.y >= 20 && p.y <= 50))
    )
      return 'concrete'
    return env && env.rain(p) > 0.2 ? 'mud' : 'grass'
  }
  private step(ground: Ground, p: Point, z: number, options: Play) {
    const n = ground === 'mud' ? 3 : 4
    this.sample('step-' + ground + '-' + (1 + (this.taken++ % n)), p, z, options)
  }
  silence() {
    for (const sources of [this.playing, this.effects]) {
      for (const src of sources) src.stop()
      sources.clear()
    }
    this.steps = new WeakMap()
    for (const src of this.wounded.keys()) src.stop()
    this.wounded.clear()
    this.casualties.clear()
    for (const src of this.fires.values()) src.stop()
    this.fires.clear()
    this.soft.gain.cancelScheduledValues(this.ctx.currentTime)
    this.soft.gain.value = 1
  }
  private shot(gun: Gun, position: 'own' | 'near' | 'mid' | 'far') {
    return this.pick(
      Array.from({ length: gun[position] }, (_, n) => gun.id + '-' + position + '-' + (n + 1)),
    )
  }
  private ordnance(b: Battle, since: number) {
    if (!b.ordnance) return
    for (const blast of b.ordnance.blasts) {
      if (blast.time <= since) continue
      const z = altitude(b.terrain, blast) + 0.3
      const range = Math.hypot(blast.x - this.ear.x, blast.y - this.ear.y)
      const delay = range / 343
      this.sample(range > distant ? 'frag-far' : this.pick(['frag-1', 'frag-2', 'frag-3']), blast, z, {
        // A stun grenade is a crack. A concussion grenade has no fragments.
        gain: blast.kind === 'stun' ? 0.95 : blast.kind ? 1.2 : 1.4,
        delay,
        loud: true,
      })
      // A close blast deadens everything quieter for a moment.
      if (range < 25) {
        const at = this.ctx.currentTime + delay
        this.soft.gain.setTargetAtTime(0.25, at, 0.02)
        this.soft.gain.setTargetAtTime(1, at + 0.5, 0.8)
      }
    }
    for (const cloud of b.ordnance.smoke)
      if (cloud.until - smokeLife > since)
        this.sample('smoke', cloud, altitude(b.terrain, cloud) + 0.2, { gain: 0.5 })
    for (const cloud of b.ordnance.gas)
      if (cloud.until - gasLife > since)
        this.sample('smoke', cloud, altitude(b.terrain, cloud) + 0.2, { gain: 0.6 })
    for (const [fire, src] of this.fires)
      if (!b.ordnance.fires.some((f) => f === fire)) {
        src.stop()
        this.fires.delete(fire)
      }
    const buffer = this.samples.get('fire')
    if (!buffer) return
    for (const fire of b.ordnance.fires) {
      if (this.fires.has(fire)) continue
      const src = this.ctx.createBufferSource(),
        level = this.ctx.createGain()
      src.buffer = buffer
      src.loop = true
      level.gain.value = 0.5
      src
        .connect(level)
        .connect(this.source(fire, altitude(b.terrain, fire) + 0.5))
        .connect(this.soft)
      src.start()
      this.fires.set(fire, src)
    }
  }
  private casualty(b: Battle, cue: CasualtyCue, muffled: boolean) {
    const buffer = this.samples.get(cue.clip)
    if (!buffer) return
    const u = cue.unit
    // A new cry from the same man replaces his last one.
    if (cue.vocal) this.hush((c) => c.unit === u)
    const src = this.ctx.createBufferSource(),
      level = this.ctx.createGain()
    src.buffer = buffer
    // Each man keeps his own pitch.
    src.playbackRate.value = cue.vocal ? 0.96 + ((u.s.id * 7) % 9) * 0.01 : 0.97 + Math.random() * 0.06
    level.gain.value = cue.gain * (muffled ? 0.5 : 1)
    let out: AudioNode = src.connect(level)
    if (muffled) {
      const low = this.ctx.createBiquadFilter()
      low.frequency.value = 900
      out = out.connect(low)
    }
    out.connect(this.source(u, altitude(b.terrain, u) + (u.down ? 0.3 : 1.4))).connect(this.soft)
    this.wounded.set(src, cue)
    src.onended = () => this.wounded.delete(src)
    src.start(this.ctx.currentTime + cue.delay)
  }
  private hush(which: (cue: CasualtyCue) => boolean) {
    for (const [src, cue] of this.wounded)
      if (cue.vocal && which(cue)) {
        src.stop()
        this.wounded.delete(src)
      }
  }
  private voice(e: VoiceCue, z: number) {
    const buffer = this.voices.get('./voices/' + e.line + '.mp3')
    if (!buffer || this.playing.size >= 2) return
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = 0.93 + ((e.id * 7) % 9) * 0.018
    const level = this.ctx.createGain()
    level.gain.value = VOICE
    src.connect(level).connect(this.source(e, z)).connect(this.soft)
    this.playing.add(src)
    src.onended = () => this.playing.delete(src)
    src.start()
  }
  play(b: Battle, since: number, observer?: Unit, hearing = false, gore = false) {
    const env = b.environment
    const listener = this.focus
    const order = b.plan.mission.blackout
    if (env && order && since < order.siren && b.time >= order.siren) {
      const src = this.ctx.createBufferSource()
      src.buffer = this.samples.get('siren') ?? null
      const level = this.ctx.createGain()
      level.gain.value = SIREN
      src.connect(level).connect(this.soft)
      this.effects.add(src)
      src.onended = () => this.effects.delete(src)
      src.start()
    }
    const c = env?.conditions
    if (b.revision >= 18 && env && (c?.weather === 'Rain' || c?.front?.weather === 'Rain')) {
      const rain = env.rain(listener ?? this.ear)
      const sheltered = listener && env.sheltered(listener)
      this.rain.gain.setTargetAtTime(rain * (sheltered ? 0.05 : RAIN), this.ctx.currentTime, 0.12)
    }
    if (listener) {
      // A short squelch belongs to the selected handset, at delivery.
      const call = signals(listener).at(-1)
      if (call && !call.local && call.at > since && !listener.down) {
        this.sample('key-on', this.ear, this.ear.z, { gain: 0.16 })
      }
      const passes = flybys(listener)
      for (let i = passes.length - 1; i >= 0 && passes[i].time > since; i--) {
        const p = passes[i]
        const gain = 0.3 + p.strength * 0.6
        // The transient comes from the crossing itself. No hidden weapon
        // location is needed even when the listener is inside smoke.
        this.sample(p.fast ? this.pick(['crack-1', 'crack-2']) : 'zip', p, p.z, { gain })
      }
    }
    // A heard-only contact has no reliable floor or emitter. Place it at
    // the listener's best estimate, never at the hidden unit's coordinates.
    if (hearing && observer && !observer.down) {
      for (const cue of observer.mind.heard) {
        if (cue.time <= since) break
        const z = altitude(b.terrain, cue) + 1
        const volume = cue.muffled ? 0.34 : 0.72
        const cutoff = cue.muffled ? 750 : undefined
        if (cue.cue === 'Door opening') this.sample('door-open', cue, z, { gain: volume, cutoff })
        else if (cue.cue === 'Footsteps') {
          const ground = this.ground(b, cue)
          for (const delay of [0, 0.34]) this.step(ground, cue, z, { gain: volume * 0.6, delay, cutoff })
        } else {
          // One distant report for every unseen weapon, so the sound cannot identify it.
          this.sample('akm-far-1', cue, z, { gain: volume, cutoff, loud: true })
        }
      }
    }
    const muffled = (u: Unit) => env && listener && u !== listener && soundPath(env, listener, u).muffled
    // Canvas, torn dressing packets and buckle clicks originate at the
    // responder. Follow the same visibility and occlusion rules as boots.
    const marks = rescueMarks(b)
    for (let i = marks.length - 1; i >= 0 && marks[i].time > since; i--) {
      const m = marks[i]
      const u = b.units.find((v) => v.s.id === m.helper)
      if (!u || !observable(u, observer) || Math.hypot(u.x - this.ear.x, u.y - this.ear.y) > 14) continue
      const z = altitude(b.terrain, u) + 0.52
      const gain = muffled(u) ? 0.25 : 1
      if (m.stage === 'Pressure') this.sample('kit', u, z, { gain: 0.6 * gain })
      else if (m.stage === 'Lift' || m.stage === 'Dressing secured')
        this.sample(this.pick(['cloth-1', 'cloth-3', 'cloth-4']), u, z, { gain: 0.8 * gain })
    }
    for (let i = b.events.length - 1; i >= 0 && b.events[i].time > since; i--) {
      const e = b.events[i]
      if (e.terrain !== 'door') continue
      const u = b.units.find((v) => v.s.id === e.subject)
      if (u && (!observer || observer.side === u.side))
        this.sample('door-open', u, altitude(b.terrain, u) + 1, { gain: muffled(u) ? 0.3 : 0.9 })
    }
    this.ordnance(b, since)
    this.hush((c) => c.unit.dead || c.unit.conscious < 1)
    const cues = this.casualties.cues(b, since, observer, gore)
    for (const cue of cues) this.casualty(b, cue, !!muffled(cue.unit))
    const crying = new Set(cues.filter((c) => c.vocal).map((c) => c.unit.s.id))
    for (let i = b.voices.length - 1; i >= 0 && b.voices[i].time > since; i--) {
      const e = b.voices[i]
      if (observer && observer.side !== e.side) continue
      // The recorded cry stands in for the spoken one. Calls for a medic still play.
      if ((e.line === 'hurt' || e.line === 'cry') && crying.has(e.id)) continue
      const u = b.units.find((v) => v.s.id === e.id)
      this.voice(e, altitude(b.terrain, u ?? e) + (u ? eyeHeight(u, b.time) : 1.5))
    }
    for (const u of b.units) {
      if (!observable(u, observer)) continue
      const foot = Math.floor(gait(u).phase * 2)
      if (
        u.moving &&
        !u.down &&
        this.steps.has(u) &&
        this.steps.get(u) !== foot &&
        Math.hypot(u.x - this.ear.x, u.y - this.ear.y) < 14
      ) {
        const z = altitude(b.terrain, u)
        const weight = muffled(u) ? 0.24 : 1
        if (u.stance === 'Prone') {
          // Playback only. Crawling still gives opponents no footstep cue.
          this.sample(this.pick(['cloth-1', 'cloth-3', 'cloth-4']), u, z, { gain: 0.25 * weight })
        } else {
          if (u.drag?.linked && observable(u.drag.patient, observer))
            this.sample('cloth-3', u.drag.patient, altitude(b.terrain, u.drag.patient) + 0.1, {
              gain: (u.lift ? 0.35 : 0.65) * weight,
              delay: 0.04,
              rate: 0.8,
            })
          const stance = u.stance === 'Crouching' ? 0.22 : 0.4
          this.step(this.ground(b, u), u, z, {
            gain: stance * weight,
            cutoff: muffled(u) ? 900 : undefined,
          })
        }
      }
      this.steps.set(u, foot)
      for (let i = u.shotLog.length - 1; i >= 0 && u.shotLog[i].tick / hz > since; i--) {
        const p = u.shotLog[i].muzzle
        const blocked = muffled(u)
        const range = Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z)
        const delay = range / 343
        const shot = u.shotLog[i]
        const gun =
          shot.feed?.inserted === 'sidearm'
            ? (pistols[shot.feed.round.source] ?? pistols.PM)
            : rifles[weaponFamily(u.s.gun)]
        const position =
          u === listener ? 'own' : range < nearby ? 'near' : range < distant ? 'mid' : 'far'
        this.sample(this.shot(gun, position), p, p.z, {
          gain: blocked ? 0.6 : 1.1,
          cutoff: blocked ? 750 : undefined,
          rate: gun.rate,
          delay,
          loud: true,
        })
        if (env && listener && !blocked)
          for (const echo of reflections(env, p, listener, this.ear.z))
            this.sample(this.shot(gun, 'far'), echo, echo.z, {
              gain: echo.gain * 1.6,
              cutoff: echo.bounces === 1 ? 2400 : 1200,
              rate: gun.rate,
              delay: delay + echo.delay,
              loud: true,
            })
      }
    }
    for (let i = b.weaponEvents.length - 1; i >= 0 && b.weaponEvents[i].tick / hz > since; i--) {
      const e = b.weaponEvents[i]
      const u = b.units.find((v) => v.s.id === e.soldier)
      if (
        u &&
        observable(u, observer) &&
        (e.kind === 'Inserted' || e.kind === 'Ready' || e.kind === 'Cleared')
      ) {
        const z = altitude(b.terrain, u) + eyeHeight(u, b.time) - 0.32
        // AKM and RPK share one action. CAR-15 and M14 families use the AR takes.
        const action = [0, 3].includes(weaponFamily(u.s.gun)) ? 'ak' : 'ar'
        if (e.kind === 'Inserted') this.sample(action + '-in', u, z, { gain: 0.8 })
        else this.sample(action + '-rack', u, z, { gain: 0.8 })
      }
    }
    // The old magazine leaves the rifle before it lands.
    for (let i = b.weaponEvents.length - 1; i >= 0 && b.weaponEvents[i].tick / hz > since; i--) {
      const e = b.weaponEvents[i]
      const u = b.units.find((v) => v.s.id === e.soldier)
      if (u && observable(u, observer) && (e.kind === 'Stowed' || e.kind === 'Dropped'))
        this.sample(
          [0, 3].includes(weaponFamily(u.s.gun)) ? 'ak-out' : 'ar-out',
          u,
          altitude(b.terrain, u) + eyeHeight(u, b.time) - 0.32,
          { gain: 0.8 },
        )
    }
    if (listener) {
      for (const p of landings(b, since, this.ear, observer)) {
        const gain = (p.bounce ? 0.38 : 1) * (p.hard ? 1 : 0.32)
        const delay = Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z) / 343
        if (p.magazine) this.sample('magazine', p, p.z, { gain: 0.7 * gain, delay })
        else
          this.sample(this.pick(['brass-1', 'brass-2']), p, p.z, {
            gain: 0.8 * gain,
            cutoff: p.hard ? undefined : 2500,
            delay,
          })
      }
    }
    if (gore)
      for (const p of releases(b)) {
        const hit = p.contact
        if (!hit || hit.time <= since || hit.time > b.time || (observer && p.side !== observer.side))
          continue
        const [x, y, z] = hit.point
        const delay = Math.hypot(x - this.ear.x, y - this.ear.y, z - this.ear.z) / 343
        const strength = Math.min(1, hit.speed / 4)
        const metal = p.kind === 'helmet'
        this.sample(metal ? 'hit-helmet' : 'hit-body', { x, y }, z, {
          gain: strength * (metal ? 0.45 : 0.7),
          delay,
        })
      }
    if (observer) return
    for (let i = b.effects.length - 1; i >= 0; i--) {
      const e = b.effects[i]
      if (e.time <= since) break
      const id =
        e.type === 'spark'
          ? this.pick(['ricochet-1', 'ricochet-2', 'ricochet-3'])
          : e.type === 'armor'
            ? 'hit-helmet'
            : e.type === 'blood'
              ? 'hit-body'
              : 'hit-wall'
      this.sample(id, e, e.z, { gain: 0.7 })
    }
  }
}
