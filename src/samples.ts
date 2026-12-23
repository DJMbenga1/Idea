// Recorded and synthesized battle effects. Data URLs keep them in the standalone HTML file.
// Sources are listed in ./sfx/CREDITS.md.
const clips = import.meta.glob<string>('./sfx/*.mp3', {
  eager: true,
  query: '?inline',
  import: 'default',
})

export async function decodeClip(ctx: BaseAudioContext, id: string) {
  const src = clips['./sfx/' + id + '.mp3']
  const bytes = src.startsWith('data:')
    ? Uint8Array.from(atob(src.split(',')[1]), (ch) => ch.charCodeAt(0)).buffer
    : await (await fetch(src)).arrayBuffer()
  return ctx.decodeAudioData(bytes)
}
export const clipIds = Object.keys(clips).map((path) => path.slice('./sfx/'.length, -'.mp3'.length))

// Overlap the end of a bed onto its start so that it repeats without a gap or click.
export function seamless(ctx: BaseAudioContext, source: AudioBuffer, overlap = 1) {
  const n = Math.floor(overlap * source.sampleRate)
  const out = ctx.createBuffer(1, source.length - n, source.sampleRate)
  const from = source.getChannelData(0),
    to = out.getChannelData(0)
  to.set(from.subarray(0, out.length))
  for (let i = 0; i < n; i++) {
    const t = ((i / n) * Math.PI) / 2
    to[i] = from[i] * Math.sin(t) + from[out.length + i] * Math.cos(t)
  }
  return out
}
