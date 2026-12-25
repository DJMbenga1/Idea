import { stations } from './liaison'
import type { World } from './world'
import { policyText } from './world'

const desks = ['HQ', 'Radio Drevnik', ...Object.values(stations).map((s) => s.call)]

// Saved dispatches keep their full wording. The map already shows sources,
// refugees and the standing policy, so the wire prints only what changed.
export function wireEntries(w: World) {
  const policy = w.dispatches.findIndex((e) => e.map == null && e.text === policyText(w))
  const list: { day: number; map?: number; from?: string; text: string; count: number }[] = []
  w.dispatches.forEach(({ day, map, from, text }, i) => {
    if (i === policy) return
    const entry = {
      day,
      map,
      // Desk call signs repeat on every line. Name only local voices.
      from: from && !desks.some((desk) => from.startsWith(desk)) ? from : undefined,
      text: text
        .split(' · ')
        .filter((part) => !/^(Trust|Supply) 0$|^Displaced [+−-]?\d+$|^Sources active for /.test(part))
        .join(' · '),
      count: 1,
    }
    const last = list.at(-1)
    if (last?.day === day && last.map === map && last.from === entry.from && last.text === entry.text)
      last.count++
    else list.push(entry)
  })
  return list
}
