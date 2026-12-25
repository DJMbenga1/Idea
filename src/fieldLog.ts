// Prepares battle events for the field log. The recorded events stay untouched,
// because saves, reviews and replays read the original text.
import type { Event } from './sim'
import { capital } from './unitText'

// `event` is the first recorded event of the row, for opening its replay.
export type LogRow = Pick<Event, 'time' | 'text' | 'tone'> & { count: number; event: Event }

const routine =
  / · (Felt the wound · .*|Opened door|Ground floor|Upstairs|Pressure applied|Applying dressing|Used .*’s dressing)$/
const repeatWindow = 3

// Care for a wound, or a burn told on its own.
const bodily = / · (.* (dressed|splinted|tourniquet applied)|(Plate flash burn|Flash burn · .*))$/

// How a man was hurt stops mattering once he is dead.
function forgetWounds(text: string) {
  return text
    .replace(/, (limbs lost|lost (left|right) .*)$/, '')
    .split(' · ')
    .filter(
      (part) =>
        !/^(lost )?((left|right) )?(arm|leg|head|torso|abdomen|chest)( hit)?$|flash burn$/i.test(part),
    )
    .join(' · ')
}

// One recorded event quoted on its own, such as the title of its replay.
export const eventText = ({ text }: Pick<Event, 'text'>) => {
  const said = text.replace(/ · Not yet felt$/, '')
  return (/ killed( ·|$)/.test(said) ? forgetWounds(said) : said).split(' · ').map(capital).join(' · ')
}

// Oldest first. Repeats within a few seconds share the row of the first one.
export function fieldLog(events: readonly Event[]) {
  const killed = new Set(events.filter((e) => / killed( ·|$)/.test(e.text)).map((e) => e.subject))
  const rows: LogRow[] = []
  const recent = new Map<string, { row: LogRow; time: number }>()
  for (const e of events) {
    if (routine.test(e.text)) continue
    const known = e.subject != null && killed.has(e.subject)
    if (known && bodily.test(e.text) && !/ (killed|down|hit) · /.test(e.text)) continue
    const said = e.text.replace(/ · Not yet felt$/, '')
    const kept = known ? forgetWounds(said) : said
    // Nothing but the name is left of a line that only told where he was hit.
    if (kept !== said && / hit$/.test(said) && !/ (killed|down)$/.test(kept)) continue
    const text = kept.split(' · ').map(capital).join(' · ')
    const previous = recent.get(text)
    if (previous && e.time - previous.time <= repeatWindow) {
      previous.row.count++
      previous.time = e.time
      continue
    }
    const row = { time: e.time, text, tone: e.tone, count: 1, event: e }
    rows.push(row)
    recent.set(text, { row, time: e.time })
  }
  return rows
}
