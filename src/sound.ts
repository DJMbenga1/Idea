import { clamp } from './model'
import type { Battle } from './sim'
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
  play(b: Battle, cam: Camera, since: number) {
    for (let i = b.voices.length - 1; i >= 0 && b.voices[i].time > since; i--)
      this.voice(b.voices[i], cam)
    for (const u of b.units)
      if (u.lastShot > since) {
        this.noise(u.x, u.y, cam, [3160, 4090, 2930, 2140][u.s.gun], 0.85, 0.26)
        this.noise(u.x, u.y, cam, 490, 1.25, 0.51)
        this.noise(100 - u.x, u.y, cam, 930, 0.23, 0.93, 0.135)
      }
    for (let i = b.effects.length - 1; i >= 0; i--) {
      const e = b.effects[i]
      if (e.time <= since) break
      this.noise(e.x, e.y, cam, e.type === 'spark' ? 5300 : e.type === 'blood' ? 690 : 1680, 0.32, 0.29)
    }
  }
}
