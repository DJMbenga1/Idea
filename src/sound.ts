import { altitude, type Point } from './arena'
import { eyeHeight } from './body'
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
  voices = new Map<string, AudioBuffer>()
  playing = new Set<AudioBufferSourceNode>()
  private effects = new Set<AudioBufferSourceNode>()
  private steps = new WeakMap<Unit, number>()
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
  private noise(p: Point, z: number, frequency: number, strength: number, tail: number, delay = 0) {
    if (this.effects.size >= 48) return
    const c = this.ctx,
      t = c.currentTime + delay
    const d = Math.hypot(p.x - this.ear.x, p.y - this.ear.y, z - this.ear.z)
    const src = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain()
    src.buffer = this.buffer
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
  play(b: Battle, since: number) {
    for (let i = b.voices.length - 1; i >= 0 && b.voices[i].time > since; i--) {
      const e = b.voices[i]
      const u = b.units.find((v) => v.s.id === e.id)
      this.voice(e, altitude(b.terrain, u ?? e) + (u ? eyeHeight(u, b.time) : 1.5))
    }
    for (const u of b.units) {
      if (u.reserve || u.evacuatedAt != null) continue
      const foot = Math.floor(gait(u).phase * 2)
      if (
        u.moving &&
        !u.down &&
        this.steps.has(u) &&
        this.steps.get(u) !== foot &&
        Math.hypot(u.x - this.ear.x, u.y - this.ear.y) < 14
      ) {
        const z = altitude(b.terrain, u)
        this.noise(u, z, 380, 0.35, 0.17)
        this.noise(u, z, u.lift ? 1650 : 2600, 0.066, 0.12, 0.016)
      }
      this.steps.set(u, foot)
      for (let i = u.shotLog.length - 1; i >= 0 && u.shotLog[i].tick / hz > since; i--) {
        const p = u.shotLog[i].muzzle
        this.noise(p, p.z, [3160, 4090, 2930, 2140][u.s.gun], 0.85, 0.26)
        this.noise(p, p.z, 490, 1.25, 0.51)
        this.noise({ x: 100 - p.x, y: p.y }, p.z, 930, 0.23, 0.93, 0.135)
      }
    }
    for (let i = b.weaponEvents.length - 1; i >= 0 && b.weaponEvents[i].tick / hz > since; i--) {
      const e = b.weaponEvents[i]
      const u = b.units.find((v) => v.s.id === e.soldier)
      if (u && (e.kind === 'Inserted' || e.kind === 'Ready' || e.kind === 'Cleared')) {
        const z = altitude(b.terrain, u) + eyeHeight(u, b.time) - 0.32
        this.noise(u, z, 3400, 0.28, 0.082)
        this.noise(u, z, 1850, 0.2, 0.11, 0.06)
      }
    }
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
