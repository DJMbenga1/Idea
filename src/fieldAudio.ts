// This bank is independent of the battlefield mixer, including during replays.
const signals = import.meta.glob<string>('./airwaves/*.mp3', {
  eager: true,
  query: '?inline',
  import: 'default',
})

export function receive(
  ctx: AudioContext,
  id: string,
  needle: SVGLineElement | null,
  done: (ok: boolean) => void,
  levelMeter?: HTMLElement | null,
) {
  const out = ctx.createGain()
  out.gain.value = 0.68
  const meter = ctx.createAnalyser()
  meter.fftSize = 256
  out.connect(meter).connect(ctx.destination)
  const bytes = new Float32Array(meter.fftSize)
  let frame = 0,
    peak = 0,
    stopped = false
  function read() {
    if (!needle && !levelMeter) return
    meter.getFloatTimeDomainData(bytes)
    const level = Math.sqrt(bytes.reduce((sum, n) => sum + n * n, 0) / bytes.length)
    peak = Math.max(peak * 0.87, Math.min(1, level * 6))
    levelMeter?.style.setProperty('--cut', Math.round(10 * (1 - peak)) * 10 + '%')
    if (needle) needle.style.transform = 'rotate(' + (-38 + peak * 76) + 'deg)'
    frame = requestAnimationFrame(read)
  }
  // Opening the squelch lets through a short burst of band-limited noise.
  const hiss = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.32), ctx.sampleRate)
  const data = hiss.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = hiss
  noise.loop = true
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 1770
  band.Q.value = 0.72
  const gain = ctx.createGain()
  noise.connect(band).connect(gain).connect(out)
  const t = ctx.currentTime
  gain.gain.setValueAtTime(0.001, t)
  gain.gain.linearRampToValueAtTime(0.19, t + 0.009)
  gain.gain.exponentialRampToValueAtTime(0.013, t + 0.23)
  noise.start()
  const voice = ctx.createBufferSource()
  const high = ctx.createBiquadFilter()
  high.type = 'highpass'
  high.frequency.value = 380
  const low = ctx.createBiquadFilter()
  low.frequency.value = 2900
  const drive = ctx.createWaveShaper()
  drive.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.4))
  function click(at: number) {
    const tick = ctx.createBufferSource()
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.004), ctx.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = 0.45 * (1 - (2 * i) / samples.length)
    tick.buffer = buffer
    tick.connect(out)
    tick.start(at)
  }
  let started = false
  function stop() {
    if (stopped) return
    stopped = true
    cancelAnimationFrame(frame)
    levelMeter?.style.removeProperty('--cut')
    if (needle) needle.style.transform = ''
    out.disconnect()
    noise.stop()
    if (started) voice.stop()
  }
  async function tune() {
    try {
      if (needle) await ctx.resume()
      if (stopped) return
      read()
      const path = signals['./airwaves/' + id + '.mp3']
      const binary = atob(path.split(',')[1])
      const buffer = await ctx.decodeAudioData(Uint8Array.from(binary, (c) => c.charCodeAt(0)).buffer)
      if (stopped) return
      voice.buffer = buffer
      voice.connect(high).connect(low).connect(drive).connect(out)
      const start = Math.max(ctx.currentTime, t + 0.23)
      const end = start + buffer.duration
      gain.gain.setValueAtTime(0.013, end)
      gain.gain.linearRampToValueAtTime(0.125, end + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, end + 0.19)
      noise.onended = () => {
        if (!stopped) {
          stop()
          done(true)
        }
      }
      noise.stop(end + 0.2)
      click(t)
      click(end + 0.19)
      voice.start(start)
      started = true
    } catch {
      if (!stopped) {
        stop()
        done(false)
      }
    }
  }
  void tune()
  return stop
}
