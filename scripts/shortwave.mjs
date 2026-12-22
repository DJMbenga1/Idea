// Optional asset build. The clips are bundled so playing offline needs no
// speech service, additional packages or installed system voices.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const dir = 'src/shortwave'
const lines = JSON.parse(readFileSync(dir + '/bulletins.json', 'utf8'))
const voices = { USA: 'rms', Orna: 'slt', USSR: 'awb' }
for (const [station, script] of Object.entries(lines)) {
  for (const [key, line] of Object.entries(script)) {
    execFileSync(
      'ffmpeg',
      [
        '-nostdin',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'lavfi',
        '-i',
        'flite=voice=' + voices[station] + ":text='" + line + "'",
        '-af',
        'highpass=f=240,lowpass=f=3300,acompressor=threshold=0.075:ratio=3:attack=4:release=90:makeup=1.6',
        '-ar',
        '16000',
        '-b:a',
        '32k',
        '-map_metadata',
        '-1',
        dir + '/' + station + '-' + key + '.mp3',
      ],
      { stdio: 'inherit' },
    )
  }
}
