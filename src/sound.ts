import { clamp } from './model'
import type { Battle, Unit } from './sim'
import type { Camera } from './view'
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
  noise(x: number, y: number, cam: Camera, hz: number, strength: number, tail: number, delay = 0) {
    const c = this.ctx,
      t = c.currentTime + delay
    const d = Math.hypot(x - cam.x, y * 0.714 - cam.y)
    const src = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain(),
      pan = c.createStereoPanner()
    src.buffer = this.buffer
    filter.frequency.value = hz / (1 + d * 0.014)
    gain.gain.setValueAtTime(strength / (1 + d * 0.013), t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + tail)
    pan.pan.value = clamp((x - cam.x) * cam.zoom * 0.021, -1, 1)
    src.connect(filter).connect(gain).connect(pan).connect(this.bus)
    src.start(t, Math.random())
    src.stop(t + tail)
  }
  silence() {
    for (const voice of this.playing) voice.stop()
    this.playing.clear()
  }
  private voice(e: VoiceCue, cam: Camera) {
    const buffer = this.voices.get('./voices/' + e.line + '.mp3')
    if (!buffer || this.playing.size >= 2) return
    const c = this.ctx,
      src = c.createBufferSource(),
      pan = c.createStereoPanner(),
      gain = c.createGain()
    src.buffer = buffer
    src.playbackRate.value = 0.93 + ((e.id * 7) % 9) * 0.018
    const d = Math.hypot(e.x - cam.x, e.y * 0.714 - cam.y)
    gain.gain.value = 1.15 / (1 + d * 0.024)
    pan.pan.value = clamp((e.x - cam.x) * cam.zoom * 0.023, -0.85, 0.85)
    src.connect(gain).connect(pan).connect(this.bus)
    this.playing.add(src)
    src.onended = () => this.playing.delete(src)
    src.start()
  }
  private latch(x: number, y: number, cam: Camera, volume: number) {
    this.noise(x, y, cam, 3400, 0.32 * volume, 0.085)
    this.noise(x, y, cam, 530, 0.54 * volume, 0.24, 0.09)
  }
  play(b: Battle, cam: Camera, since: number, listener?: Unit) {
    const c = b.environment?.conditions
    if (b.revision >= 18 && b.environment && (c?.weather === 'Rain' || c?.front?.weather === 'Rain')) {
      const rain = b.environment.rain(listener ?? { x: cam.x, y: (cam.y * 7) / 5 })
      const sheltered = listener && b.environment.sheltered(listener)
      this.rain.gain.setTargetAtTime(rain * (sheltered ? 0.026 : 0.105), this.ctx.currentTime, 0.12)
    }
    // In Hearing, pan unknown sounds to the listener's estimate. Playing
    // the normal enemy and impact mix would reveal hidden positions.
    if (listener && !listener.down) {
      for (const cue of listener.mind.heard) {
        if (cue.time <= since) break
        const volume = cue.muffled ? 0.34 : 0.72
        if (cue.cue === 'Door opening') this.latch(cue.x, cue.y, cam, volume)
        else if (cue.cue === 'Footsteps') {
          for (const delay of [0, 0.26]) this.noise(cue.x, cue.y, cam, 780, volume * 0.48, 0.21, delay)
        } else {
          this.noise(cue.x, cue.y, cam, cue.muffled ? 650 : 2850, volume, 0.27)
          this.noise(cue.x, cue.y, cam, 400, volume, 0.52)
        }
      }
    }
    if (b.revision >= 18)
      for (let i = b.events.length - 1; i >= 0 && b.events[i].time > since; i--) {
        const event = b.events[i]
        if (event.terrain !== 'door') continue
        const u = b.units.find((u) => u.s.id === event.subject)
        if (u && (!listener || u.side === listener.side)) this.latch(u.x, u.y, cam, 1)
      }
    for (let i = b.voices.length - 1; i >= 0 && b.voices[i].time > since; i--)
      if (!listener || b.voices[i].side === listener.side) this.voice(b.voices[i], cam)
    for (const u of b.units)
      if (
        u.lastShot > since &&
        (!listener ||
          u.side === listener.side ||
          listener.mind.contacts.some((c) => c.visible && c.id === u.s.id))
      ) {
        this.noise(u.x, u.y, cam, [3160, 4090, 2930, 2140][u.s.gun], 0.85, 0.26)
        this.noise(u.x, u.y, cam, 490, 1.25, 0.51)
        this.noise(100 - u.x, u.y, cam, 930, 0.23, 0.93, 0.135)
      }
    if (listener) return
    for (let i = b.effects.length - 1; i >= 0; i--) {
      const e = b.effects[i]
      if (e.time <= since) break
      this.noise(e.x, e.y, cam, e.type === 'spark' ? 5300 : e.type === 'blood' ? 690 : 1680, 0.32, 0.29)
    }
  }
}
