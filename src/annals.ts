// The company's memory. Everything that passes between two men worth telling
// is written here once, with whatever led to it, so a fight in May can be
// followed back to a card game in March.
import type { Company } from './campaign'
import { memberById } from './career'
import { last, type Soldier } from './model'

export const kinds = {
  Company: 'The company',
  Field: 'In the field',
  Death: 'The dead',
  Talk: 'Talk',
  Quarrel: 'Quarrels',
  Fight: 'Fights',
  Trouble: 'Theft and money',
  Secret: 'Secrets',
  Cards: 'Cards',
  Prank: 'Pranks',
  Name: 'Nicknames',
  Peace: 'Peace',
  Home: 'News from home',
  Work: 'Things made',
  Change: 'Changed men',
  Command: 'Your rulings',
} as const
export type EventKind = keyof typeof kinds
export const groups: Record<string, EventKind[]> = {
  Trouble: ['Quarrel', 'Fight', 'Trouble', 'Secret', 'Cards', 'Command'],
  Fellowship: ['Talk', 'Prank', 'Name', 'Peace'],
  'Field and home': ['Field', 'Death', 'Home', 'Company'],
  'Made and changed': ['Work', 'Change'],
}
export type Happening = {
  id: number
  day: number
  kind: EventKind
  // Which rule produced it. Read by later rules, never shown.
  tag: string
  by: number
  to?: number
  also?: number[]
  title: string
  text: string
  lines?: { id: number; text: string }[]
  because?: number
  // 1 passes in a week or two, 2 lasts a season, 3 is never struck out.
  weight: 1 | 2 | 3
  // True until the company, and so its commander, finds out.
  hidden?: true
  place?: string
  amount?: number
  work?: number
}
export type Debt = {
  from: number
  to: number
  amount: number
  day: number
  event: number
  asked?: number
}
export type Theft = {
  event: number
  victim: number
  thief: number
  amount: number
  day: number
  suspect?: number
  sure?: true
  accused?: number
  solved?: number
}
export type Confidence = { knows: number[]; open?: number; via?: Record<number, number> }
export type Yard = {
  events: Happening[]
  next: number
  works: import('./works').Work[]
  debts: Debt[]
  thefts: Theft[]
  secrets: Record<number, Confidence>
  banned?: number
  asked?: number
  last?: number
  rites?: number[]
  // A history recorded before there were annals. Its evenings stay as they were.
  still?: true
}
export function openYard(c: Company, fresh: number[] = []): Yard {
  if (c.yard) return c.yard
  c.yard = { events: [], next: 1, works: [], debts: [], thefts: [], secrets: {} }
  // An older company already has its dead. Later grief needs something to
  // point at, so enter what the files are certain of and nothing else.
  record(c, {
    day: 1,
    kind: 'Company',
    tag: 'founded',
    by: 0,
    also: [1],
    title: c.companyName + ' is founded',
    text: 'Two men, two rifles and a rented hut at Orna.',
    weight: 3,
  })
  // Men lost in the battle being settled have still to be entered and buried.
  const earlier = c.fallen.filter((s) => !fresh.includes(s.id))
  for (const s of earlier) {
    const t = c.files[s.id]?.tours.at(-1)
    if (t)
      record(c, {
        day: t.day,
        kind: 'Death',
        tag: 'death',
        by: s.id,
        title: s.name + ' is killed',
        text: 'Operation ' + t.name + '. Entered from the service record.',
        place: t.name,
        weight: 3,
      })
  }
  c.yard.events.sort((a, b) => a.day - b.day)
  // They are already buried. Do not hold a second wake.
  c.yard.rites = earlier.map((s) => s.id)
  return c.yard
}
const room = 420
export function record(c: Company, e: Omit<Happening, 'id'>) {
  const y = openYard(c)
  const row: Happening = { id: y.next++, ...e }
  if (row.because == null) delete row.because
  y.events.push(row)
  if (y.events.length > room) trim(y)
  return row
}
// Small talk is the first to be forgotten. Anything still cited as the cause
// of something larger stays, so the thread can be followed.
function trim(y: Yard) {
  const cited = new Set(y.events.flatMap((e) => (e.weight > 1 && e.because != null ? [e.because] : [])))
  for (const t of y.thefts) if (!t.solved) cited.add(t.event)
  for (const w of y.works) if (w.subject != null) cited.add(w.subject)
  for (const w of [1, 2] as const) {
    const spare = y.events.findIndex((e) => e.weight === w && !cited.has(e.id))
    if (spare >= 0 && spare < y.events.length - 60) {
      y.events.splice(spare, 1)
      return
    }
  }
  y.events.shift()
}
export const find = (c: Company, id?: number) =>
  id == null ? undefined : c.yard?.events.find((e) => e.id === id)
export const involves = (e: Happening, id: number) =>
  e.by === id || e.to === id || !!e.also?.includes(id)
export const seen = (c: Company) => (c.yard?.events ?? []).filter((e) => !e.hidden)
export const pair = (e: Happening, a: number, b: number) =>
  (e.by === a && e.to === b) || (e.by === b && e.to === a)
export function lately(c: Company, day: number, within: number, test: (e: Happening) => boolean) {
  const list = c.yard?.events ?? []
  for (let i = list.length - 1; i >= 0; i--) {
    if (day - list[i].day > within) {
      // Field events are entered a little out of order. Look slightly past.
      if (day - list[i].day > within + 2) return
      continue
    }
    if (test(list[i])) return list[i]
  }
}
// Back to where it started. A hidden link shows as a gap, never as a name.
export function causes(c: Company, e: Happening) {
  const chain: Happening[] = []
  const visited = new Set([e.id])
  let at = find(c, e.because)
  while (at && !visited.has(at.id) && chain.length < 12) {
    visited.add(at.id)
    chain.push(at)
    at = find(c, at.because)
  }
  return chain
}
export const effects = (c: Company, e: Happening) =>
  (c.yard?.events ?? []).filter((x) => x.because === e.id && !x.hidden)

export const called = (c: Company, id: number) => {
  const s = memberById(c, id)
  return s ? last(s) : 'No. ' + (id + 1)
}
export const nick = (c: Company, s: Soldier) => c.files[s.id]?.mind?.nickname?.name
export function list(names: string[]) {
  return names.length < 2 ? (names[0] ?? '') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1)
}

export const newest = (c: Company) => {
  const list = seen(c)
  const day = list.at(-1)?.day
  // The most telling thing of the last day anything happened.
  return list
    .filter((e) => e.day === day)
    .reduce<Happening | undefined>((a, e) => (!a || e.weight >= a.weight ? e : a), undefined)
}

// The longest stories the company has: one thing leading to the next.
export function threads(c: Company) {
  const rows = seen(c)
  const led = new Set(rows.map((e) => e.because))
  return rows
    .filter((e) => !led.has(e.id))
    .map((e) => [e, ...causes(c, e).filter((v) => !v.hidden)])
    .filter((chain) => chain.length > 2)
    .sort((a, b) => b.length - a.length || b[0].day - a[0].day)
    .filter((chain, i, all) => all.findIndex((v) => v.at(-1) === chain.at(-1)) === i)
    .slice(0, 8)
}
