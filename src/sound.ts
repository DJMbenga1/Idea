import { weaponFamily } from './model'
import { warningTone } from './siren'
import { rescueMarks } from './rescue'
import { releases } from './trauma'
import { altitude, type Point } from './arena'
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

// Data URLs keep the same clips available from the standalone HTML file.
const clips = import.meta.glob<string>('./voices/*.mp3', {
  eager: true,
  query: '?inline',
  import: 'default',
})

// Playback effects never consume the simulation's seeded RNG.
export class BattleAudio {
  ctx = new AudioContext()
  buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 3, this.ctx.sampleRate)
  bus = this.ctx.createGain()
  rain = this.ctx.createGain()
  voices = new Map<string, AudioBuffer>()
  playing = new Set<AudioBufferSourceNode>()
  private effects = new Set<AudioBufferSourceNode>()
  private steps = new WeakMap<Unit, number>()
  private focus?: Unit
  private ear = { x: 0, y: 0, z: 0 }
  constructor() {
    const c = this.ctx,
      data = this.buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const wind = c.createBufferSource(),
      low = c.createBiquadFilter(),
      gain = c.createGain()
    wind.buffer = this.buffer
    wind.loop = true
    low.frequency.value = 380
    gain.gain.value = 0.1
    const wave = c.createOscillator(),
      mod = c.createGain()
    wave.frequency.value = 0.115
    mod.gain.value = 143
    wave.connect(mod).connect(low.frequency)
    wind.connect(low).connect(gain).connect(this.bus)
    this.bus.gain.value = 0.57
    this.bus.connect(c.createDynamicsCompressor()).connect(c.destination)
    for (const [path, src] of Object.entries(clips)) {
      void this.loadVoice(path, src)
    }
    wave.start()
    wind.start()
    const rain = c.createBufferSource(),
      hiss = c.createBiquadFilter()
    rain.buffer = this.buffer
    rain.loop = true
    hiss.type = 'bandpass'
    hiss.frequency.value = 2400
    hiss.Q.value = 0.55
    this.rain.gain.value = 0
    rain.connect(hiss).connect(this.rain).connect(this.bus)
    rain.start(0, 0.8)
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
  private source(p: Point, z: number) {
    const pan = this.ctx.createPanner()
    pan.panningModel = 'HRTF'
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
  private noise(
    p: Point,
    z: number,
    frequency: number,
    strength: number,
    tail: number,
    delay = 0,
    ring = 0,
  ) {
    if (this.effects.size >= 48) return
    const c = this.ctx,
      t = c.currentTime + delay
    const d = Math.hypot(p.x - this.ear.x, p.y - this.ear.y, z - this.ear.z)
    const src = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain()
    src.buffer = this.buffer
    if (ring) {
      filter.type = 'bandpass'
      filter.Q.value = ring
    }
    filter.frequency.value = frequency / (1 + d * 0.025)
    gain.gain.setValueAtTime(strength, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + tail)
    src.connect(filter).connect(gain).connect(this.source(p, z)).connect(this.bus)
    this.effects.add(src)
    src.onended = () => this.effects.delete(src)
    src.start(t, Math.random())
    src.stop(t + tail)
  }
  silence() {
    for (const sources of [this.playing, this.effects]) {
      for (const src of sources) src.stop()
      sources.clear()
    }
    this.steps = new WeakMap()
  }
  private voice(e: VoiceCue, z: number) {
    const buffer = this.voices.get('./voices/' + e.line + '.mp3')
    if (!buffer || this.playing.size >= 2) return
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = 0.93 + ((e.id * 7) % 9) * 0.018
    src.connect(this.source(e, z)).connect(this.bus)
    this.playing.add(src)
    src.onended = () => this.playing.delete(src)
    src.start()
  }
  private latch(p: Point, z: number, volume: number) {
    this.noise(p, z, 3400, 0.32 * volume, 0.085)
    this.noise(p, z, 530, 0.54 * volume, 0.24, 0.09)
  }
  play(b: Battle, since: number, observer?: Unit, hearing = false, gore = false) {
    const env = b.environment
    const listener = this.focus
    const order = b.plan.mission.blackout
    if (env && order && since < order.siren && b.time >= order.siren) {
      const src = warningTone(this.ctx)
      src.connect(this.bus)
      this.effects.add(src)
      src.onended = () => this.effects.delete(src)
      src.start()
    }
    const c = env?.conditions
    if (b.revision >= 18 && env && (c?.weather === 'Rain' || c?.front?.weather === 'Rain')) {
      const rain = env.rain(listener ?? this.ear)
      const sheltered = listener && env.sheltered(listener)
      this.rain.gain.setTargetAtTime(rain * (sheltered ? 0.026 : 0.105), this.ctx.currentTime, 0.12)
    }
    if (listener) {
      // A short squelch belongs to the selected handset, at delivery.
      const call = signals(listener).at(-1)
      if (call && !call.local && call.at > since && !listener.down) {
        this.noise(this.ear, this.ear.z, 2100, 0.072, 0.083)
        this.noise(this.ear, this.ear.z, 970, 0.058, 0.038, 0.08)
      }
      const passes = flybys(listener)
      for (let i = passes.length - 1; i >= 0 && passes[i].time > since; i--) {
        const p = passes[i]
        const gain = 0.16 + p.strength * 0.6
        // The transient comes from the crossing itself. No hidden weapon
        // location is needed even when the listener is inside smoke.
        this.noise(p, p.z, p.fast ? 7800 : 2100, gain, p.fast ? 0.038 : 0.13)
        this.noise(p, p.z, 1180, gain * 0.44, 0.15, 0.014)
      }
    }
    // A heard-only contact has no reliable floor or emitter. Place it at
    // the listener's best estimate, never at the hidden unit's coordinates.
    if (hearing && observer && !observer.down) {
      for (const cue of observer.mind.heard) {
        if (cue.time <= since) break
        const z = altitude(b.terrain, cue) + 1
        const volume = cue.muffled ? 0.34 : 0.72
        if (cue.cue === 'Door opening') this.latch(cue, z, volume)
        else if (cue.cue === 'Footsteps') {
          for (const delay of [0, 0.26]) this.noise(cue, z, 780, volume * 0.48, 0.21, delay)
        } else {
          this.noise(cue, z, cue.muffled ? 650 : 2850, volume, 0.27)
          this.noise(cue, z, 400, volume, 0.52)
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
      if (m.stage === 'Pressure') {
        this.noise(u, z, 3700, 0.12 * gain, 0.22)
        this.noise(u, z, 2100, 0.19 * gain, 0.32, 0.085)
      } else if (m.stage === 'Lift' || m.stage === 'Dressing secured') {
        this.noise(u, z, 720, 0.26 * gain, 0.36)
        this.noise(u, z, 2600, 0.11 * gain, 0.09, 0.09)
      }
    }
    for (let i = b.events.length - 1; i >= 0 && b.events[i].time > since; i--) {
      const e = b.events[i]
      if (e.terrain !== 'door') continue
      const u = b.units.find((v) => v.s.id === e.subject)
      if (u && (!observer || observer.side === u.side))
        this.latch(u, altitude(b.terrain, u) + 1, muffled(u) ? 0.3 : 1)
    }
    for (let i = b.voices.length - 1; i >= 0 && b.voices[i].time > since; i--) {
      const e = b.voices[i]
      if (observer && observer.side !== e.side) continue
      const u = b.units.find((v) => v.s.id === e.id)
      this.voice(e, altitude(b.terrain, u ?? e) + (u ? eyeHeight(u, b.time) : 1.5))
    }
    for (const u of b.units) {
      if (!observable(u, observer)) continue
      const foot = Math.floor(gait(u).phase * 2)
      if (
        u.moving &&
        u.stance !== 'Prone' &&
        !u.down &&
        this.steps.has(u) &&
        this.steps.get(u) !== foot &&
        Math.hypot(u.x - this.ear.x, u.y - this.ear.y) < 14
      ) {
        const z = altitude(b.terrain, u)
        const weight = (u.stance === 'Crouching' ? 0.53 : 1) * (muffled(u) ? 0.24 : 1)
        if (u.drag?.linked && observable(u.drag.patient, observer))
          this.noise(
            u.drag.patient,
            altitude(b.terrain, u.drag.patient) + 0.1,
            u.lift ? 500 : 970,
            weight * 0.42,
            0.38,
            0.04,
          )
        this.noise(u, z, 380, 0.35 * weight, 0.17)
        this.noise(u, z, u.lift ? 1650 : 2600, 0.066 * weight, 0.12, 0.016)
      }
      this.steps.set(u, foot)
      for (let i = u.shotLog.length - 1; i >= 0 && u.shotLog[i].tick / hz > since; i--) {
        const p = u.shotLog[i].muzzle
        const blocked = muffled(u)
        const delay = Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z) / 343
        this.noise(
          p,
          p.z,
          blocked ? 750 : [3160, 4090, 2930, 2140][weaponFamily(u.s.gun)],
          blocked ? 0.35 : 0.85,
          0.26,
          delay,
        )
        this.noise(p, p.z, 490, blocked ? 0.72 : 1.25, 0.51, delay)
        if (env && listener && !blocked)
          for (const echo of reflections(env, p, listener, this.ear.z))
            this.noise(
              echo,
              echo.z,
              echo.bounces === 1 ? 1560 : 860,
              echo.gain,
              0.52,
              delay + echo.delay,
            )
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
        this.noise(u, z, 3400, 0.28, 0.082)
        this.noise(u, z, 1850, 0.2, 0.11, 0.06)
      }
    }
    if (listener) {
      for (const p of landings(b, since, this.ear, observer)) {
        const gain = (p.bounce ? 0.38 : 1) * (p.hard ? 1 : 0.32)
        const delay = Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z) / 343
        this.noise(p, p.z, p.magazine ? 780 : 2260, gain * (p.magazine ? 0.31 : 0.096), 0.082, delay)
        if (p.hard && !p.magazine)
          this.noise(p, p.z, 4760 + Math.sin(p.angle) * 370, 0.27 * gain, 0.18, delay, 22)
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
        this.noise({ x, y }, z, metal ? 1600 : 265, strength * (metal ? 0.19 : 0.54), 0.21, delay)
        this.noise(
          { x, y },
          z,
          metal ? 3340 : 970,
          strength * 0.17,
          0.12,
          delay + (metal ? 0.074 : 0.013),
        )
      }
    if (observer) return
    for (let i = b.effects.length - 1; i >= 0; i--) {
      const e = b.effects[i]
      if (e.time <= since) break
      this.noise(
        e,
        e.z,
        e.type === 'spark' || e.type === 'armor' ? 5300 : e.type === 'blood' ? 690 : 1680,
        0.32,
        0.29,
      )
    }
  }
}
