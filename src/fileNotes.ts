// Decides what a personnel file still has to say, and shortens stored notes for
// reading. Nothing here changes the record itself.
import type { Company } from './campaign'
import type { Entry, File, Tour } from './career'
import type { Soldier } from './model'

export type Standing = 'Serving' | 'Candidate' | 'Captive' | 'Fallen' | 'Retired' | 'Deserted'
export const hasLeft = (at: Standing) => at === 'Fallen' || at === 'Retired' || at === 'Deserted'
export function standing(c: Company, s: Soldier): Standing {
  if (c.team.includes(s)) return 'Serving'
  if (c.pool.includes(s)) return 'Candidate'
  if (c.fallen.includes(s)) return 'Fallen'
  if (c.retired?.includes(s)) return 'Retired'
  if (c.deserted?.includes(s)) return 'Deserted'
  return 'Captive'
}

export const sections = [
  { name: 'Profile', pages: ['Profile', 'Kit', 'Development'] },
  { name: 'Character', pages: ['Personality', 'Mind', 'Relationships', 'Outlook', 'Journal'] },
  { name: 'Service', pages: ['Career', 'Debrief', 'Field tapes', 'Statistics'] },
  { name: 'Medical', pages: ['Medical'] },
  { name: 'Contract', pages: ['Contract'] },
] as const
export type Page = (typeof sections)[number]['pages'][number]
const reports: Page[] = ['Career', 'Field tapes', 'Statistics']
const former: Page[] = ['Profile', 'Mind', 'Relationships', 'Journal', ...reports]
const open: Partial<Record<Standing, Page[]>> = {
  Candidate: ['Profile', 'Kit', 'Personality', 'Mind', 'Journal', 'Contract', ...reports],
  Captive: ['Personality', 'Medical', ...former],
}
// A man who has left keeps his record and his friendships. Kit, treatment, pay
// and training belong to those who still serve. A captive's wounds still matter
// to whoever is paying for his release.
export function fileSections(at: Standing, deployed: boolean) {
  const shown = (page: Page) =>
    (at === 'Serving' || (open[at] ?? former).includes(page)) &&
    (deployed ||
      !(page === 'Field tapes' || page === 'Statistics' || (page === 'Career' && at === 'Candidate')))
  return sections
    .map(({ name, pages }) => ({ name, pages: (pages as readonly Page[]).filter(shown) }))
    .filter((group) => group.pages.length)
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
export const phrases = (text: string) => text.split(' · ').map(capital).join(' · ')
// Older entries repeat the name of the man whose file this is.
export const entryTitle = (title: string) => phrases(title.replace(/ — .*$/, ''))

export function runs<T>(rows: T[], key: (row: T) => string) {
  const list: { row: T; count: number }[] = []
  for (const row of rows) {
    const previous = list.at(-1)
    if (previous && key(previous.row) === key(row)) previous.count++
    else list.push({ row, count: 1 })
  }
  return list
}
export const times = (count: number) => (count > 1 ? ' ×' + count : '')

// Values the simulation used. The words around them say what happened.
const internals =
  / ?Grudge \d+(\/100| → \d+)\.| ?(Advance|Relief|Stress|Strength|Hesitation|Recognition delay|Radio delay|Response|Trust(?= \d)) [+−-]?\d([^.]|\.\d)*\.|( ·)? (Advance|Seek cover|Check his report|Field experience)( priority)? [+−-]\d+\.| for [\d.]+ s(?=\.)/g
export const plain = (text: string) => text.replace(internals, '').replace(/ ·$/, '').trim() || text

// The words he said, without the reading of them.
export const said = (text: string) => text.match(/“[^”]*”/g)?.join(' ') ?? plain(text)
// The personality page lists shifts in temperament, and a reminder faced safely
// changed nothing he would write down.
export const outlookNotes = (notes: string[]) =>
  notes.filter((n) => !/ · \w+ [+−-]\d+\.$| · Met the reminder and came through safely\./.test(n))

const care = / · \d+ days?$/
const carePlan = / · \d+ days? of care\.$/
export const isCarePlan = (e: Entry) => e.kind === 'Medical' && carePlan.test(e.detail)

const death = /^(\d\d:\d\d)\S* · (Fatal injury|Died of blood loss)/
export function deathNote(t: Tour) {
  const [, time, cause] = t.notes.map((n) => n.match(death)).find((m) => m) ?? []
  return time && cause + ' at ' + time
}
// The medical page keeps the care plan. The dead have none.
export function tourNotes(t: Tour, killed: boolean) {
  const told = (t.exchanges ?? []).map((e) => e.text)
  return [
    ...new Set(
      t.notes
        .filter((n) => !told.some((text) => text.startsWith(n)) && !n.startsWith('Awarded ·'))
        .filter((n) => !killed || !(care.test(n) || death.test(n)))
        .map((n) => (care.test(n) ? capital(n.split(' · ').slice(0, 2).join(' · ')) : n)),
    ),
  ]
}

const milestone: Partial<Record<Entry['kind'], RegExp>> = {
  Decoration: /./,
  Promotion: /./,
  Service: /^(?!Deployment \d)/,
  Medical: /^(Scar|Medical retirement|Evacuated)/,
  Training: /qualified$/,
  Relationship: /^(Lost a friend|Rivalry|Reconciled)/,
  Character: /→|PTSD|Lasting change/,
}
// A scar means nothing on a man who has left. A discharge says why he did.
export const isMilestone = (e: Entry, left = false) =>
  !!milestone[e.kind]?.test(e.title) && !(left && e.title.startsWith('Scar'))

// Shifts in temperament or manner, without the daily journal around them.
export const isShift = (e: Entry) =>
  e.kind === 'Character' && /^\w+ [+−-]\d+$|→|^Manner ·|PTSD|Lasting change/.test(e.title)

export const woundTitle = (w: { name: string; kind: string }) =>
  capital(w.name) + (w.name.toLowerCase().includes(w.kind) ? '' : ' · ' + capital(w.kind))
export function injuryRows(f: File) {
  const rows = [...(f.injuries ?? [])].reverse()
  return {
    open: rows.filter((w) => w.care !== 'healed'),
    healed: rows.filter((w) => w.care === 'healed'),
  }
}
// Entries from before injuries had a chart of their own.
export function uncharted(f: File) {
  const charted = new Set(f.injuries?.map((w) => w.day))
  return f.events
    .filter(
      (e) => e.kind === 'Medical' && !/^(Cleared for duty|Scar)/.test(e.title) && !charted.has(e.day),
    )
    .reverse()
}

export function departure(f: File, at: Standing) {
  if (at === 'Fallen' || at === 'Captive') {
    const e = f.events.findLast((e) => /^(Killed|Captured) on Operation /.test(e.title))
    return e && { day: e.day, place: e.title.replace(/^\w+ on Operation /, '') }
  }
  if (at === 'Deserted') return f.dissent?.departure && { day: f.dissent.departure.day, place: '' }
  const e = f.events.findLast((e) => e.title.startsWith('Medical retirement'))
  return e && { day: e.day, place: '' }
}
