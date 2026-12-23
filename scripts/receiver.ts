// Regenerate the optional offline radio voice bank with an FFmpeg build
// that includes CMU Flite. Run from the repository root with node --import tsx.
import { mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { transcripts, clipId } from '../src/broadcast'
import { fieldLines, fieldClip, type Cue } from '../src/fieldNet'

mkdirSync('src/airwaves', { recursive: true })
function record(id: string, voice: string, caption: string) {
  const text = caption
    .replaceAll('Vardania', 'Var day nia')
    .replaceAll('Volna', 'Vol nah')
    .replaceAll('Vympel', 'Vim pell')
  // The handset's band pass is baked into the clip. Live tuning noise
  // and squelch are mixed separately so switching stations cuts the call.
  const filter =
    'silenceremove=start_periods=1:start_threshold=-43dB:start_silence=0.04,highpass=f=330,lowpass=f=3100,acompressor=threshold=0.05:ratio=4:attack=5:release=60,loudnorm=I=-17:TP=-3:LRA=6'
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'flite=voice=' + voice + ':text=' + text.replaceAll(',', '\\,'),
    '-af',
    filter,
    '-ar',
    '16000',
    '-ac',
    '1',
    '-b:a',
    '32k',
    'src/airwaves/' + id + '.mp3',
  ])
}
if (!process.argv.includes('--field')) {
  for (const [preset, station] of transcripts.entries()) {
    const voice = ['slt', 'rms', 'awb', 'kal16', 'slt'][preset]
    for (const [key, caption] of Object.entries(station)) record(clipId(preset, key), voice, caption)
  }
}
for (const key of Object.keys(fieldLines) as Cue[]) {
  const voice =
    key === 'Cedar' || key === 'SuccessUS'
      ? 'rms'
      : key === 'Volna' || key === 'SuccessSU'
        ? 'awb'
        : [
              'Linden',
              'SuccessVA',
              'Defeated',
              'Withdrawn',
              'Expired',
              'Partial',
              'Breach',
              'Evacuated',
            ].includes(key)
          ? 'slt'
          : 'kal16'
  record(fieldClip(key), voice, fieldLines[key][1])
}
