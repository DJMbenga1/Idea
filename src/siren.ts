// A motor winds up, holds one note and coasts down. The two rows of
// shutters on the rotor sound together, with a slower sweep past the ear.
export function warningTone(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 3.6, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let phase = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate
    const speed = (1 - Math.exp(-3.1 * t)) * Math.exp(-Math.max(0, t - 2.1) * 0.72)
    phase += (2 * Math.PI * 440 * speed) / ctx.sampleRate
    const envelope = Math.min(1, (3.6 - t) * 2) * speed ** 1.5 * (0.076 - 0.022 * Math.cos(5 * t))
    data[i] = envelope * (Math.sin(phase) + 0.64 * Math.sin(phase * 1.2) + 0.24 * Math.sin(phase * 2))
  }
  const source = ctx.createBufferSource()
  source.buffer = buffer
  return source
}
