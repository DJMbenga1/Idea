import { reception, type Station, type broadcast } from './shortwave'

const audio = import.meta.glob<string>('./shortwave/*.mp3', {
  eager: true,
  query: '?inline',
  import: 'default',
})

// Keep the tuner independent of field sound and its playback clock. Repeated
// retunes can finish decoding out of order, so each transmission owns a bus.
export class ReceiverAudio {
  private ctx = new AudioContext()
  private out = this.ctx.createGain()
  private hiss = this.ctx.createGain()
  private beat = this.ctx.createOscillator()
  private leak = this.ctx.createGain()
  private voice = this.ctx.createGain()
  private cache = new Map<string, Promise<AudioBuffer>>()
  private locked?: Station
  private playing: AudioScheduledSourceNode[] = []
  private repeat?: number
  private closed = false
  constructor() {
    const ctx = this.ctx
    this.out.gain.value = 0.52
    this.out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination)
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 1950
    filter.Q.value = 0.58
    this.hiss.gain.value = 0.02
    src.connect(filter).connect(this.hiss).connect(this.out)
    src.start()
    this.leak.gain.value = 0
    this.beat.connect(this.leak).connect(this.out)
    this.beat.start()
    void ctx.resume()
  }
  private decode(name: string) {
    let clip = this.cache.get(name)
    if (!clip) {
      const uri = audio['./shortwave/' + name + '.mp3']
      const bytes = Uint8Array.from(atob(uri.split(',')[1]), (ch) => ch.charCodeAt(0))
      clip = this.ctx.decodeAudioData(bytes.buffer)
      this.cache.set(name, clip)
    }
    return clip
  }
  private silence() {
    clearTimeout(this.repeat)
    this.voice.disconnect()
    for (const node of this.playing) node.stop()
    this.playing = []
  }
  volume(n: number) {
    this.out.gain.setTargetAtTime(n / 100, this.ctx.currentTime, 0.03)
  }
  tune(
    khz: number,
    key: ReturnType<typeof broadcast>['key'],
    notice: ReturnType<typeof broadcast>['notice'],
  ) {
    const { station, strength, offset } = reception(khz)
    const ctx = this.ctx,
      t = ctx.currentTime
    this.hiss.gain.setTargetAtTime(0.013 + 0.12 * (1 - strength), t, 0.035)
    this.leak.gain.setTargetAtTime(station ? 0 : 0.038 * strength, t, 0.03)
    this.beat.frequency.setTargetAtTime(240 + Math.min(12, Math.abs(offset)) * 135, t, 0.03)
    if (this.locked === station) return
    this.silence()
    this.locked = station
    if (!station) return
    const bus = (this.voice = ctx.createGain())
    bus.gain.value = 1.7
    bus.connect(this.out)
    const reels = [station + '-id', station + '-' + key]
    if (notice) reels.push('Orna-' + notice)
    void Promise.all(reels.map((name) => this.decode(name)))
      .then((clips) => {
        const air = () => {
          if (this.closed || this.voice !== bus || this.locked !== station) return
          this.playing = []
          let time = ctx.currentTime + 0.04
          // Each service has its own short interval signal.
          const notes =
            station === 'USA' ? [523, 659, 784] : station === 'Orna' ? [880, 880, 880] : [659, 494, 587]
          for (const note of notes) {
            const osc = ctx.createOscillator(),
              env = ctx.createGain()
            osc.frequency.value = note
            env.gain.setValueAtTime(0, time)
            env.gain.linearRampToValueAtTime(0.055, time + 0.012)
            env.gain.exponentialRampToValueAtTime(0.0001, time + 0.22)
            osc.connect(env).connect(bus)
            osc.start(time)
            osc.stop(time + 0.24)
            this.playing.push(osc)
            time += 0.27
          }
          for (const buffer of clips) {
            const src = ctx.createBufferSource()
            src.buffer = buffer
            src.connect(bus)
            src.start(time)
            this.playing.push(src)
            time += buffer.duration + 0.14
          }
          this.repeat = window.setTimeout(air, (time - ctx.currentTime + 10) * 1000)
        }
        air()
      })
      .catch(() => {
        /* The printed transcript is always available. */
      })
  }
  close() {
    this.closed = true
    this.silence()
    void this.ctx.close()
  }
}
