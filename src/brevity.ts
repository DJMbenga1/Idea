// Reports, mail and ledgers keep every detail in the save. These helpers pick
// out what a reader needs on the desk. They never change the stored record.
const quote = /“[^”]*”/
// Field medicine, model weights and routine checks belong in the personal file.
const routine =
  /^\d\d:\d\d|· \d+ days?$|priority [+−-]?\d|^Confirmed .* by sight|^Chose .* for cover|Check his report|Radio delay|^Called from reserve/i
const major =
  /^Awarded|qualified$|^Learned|^Road reopened|^Took custody|survey|^New field habit|^Survivor|PTSD|^Grudge|^Talked down|^Turned on|^Accidental|^Couldn’t reach|\d+ → \d+\.$/
const minor = /^Keeping score|^Judged by|^Kept|^Familiar voice|^Proven|^Instructor|^\S+ to \S+ ·/

function shorten(note: string, operation: string) {
  const learned = note.match(/^[^“\s]+ learned ([^.]+)\./)
  if (learned) return 'Learned ' + learned[1]
  const said = note.match(quote)
  const text = (said ? note.slice(0, said.index) : note)
    .replace(/ (Grudge|Trust in|Strength|Stress) .*$/, '')
    .replace(/ Trust [+−-].*$/, '')
  const parts = text
    .split(' · ')
    .map((part) => part.trim())
    .filter((part) => part && part.replace(/\.$/, '') !== operation && !/^[\d.]+ to [\d.]+$/.test(part))
    .filter((part) => !/^[\d.]+ to [\d.]+\.$|recommended\.$/.test(part))
  // The Outlook page holds the strain itself. Here the cause is enough.
  if (parts[0] === 'Outlook') {
    if (!said) return ''
    const cause = parts.slice(2).at(-1)
    // The whole squad changed paymaster together. Only the remark is his own.
    return (cause && !/^Back in .* after serving/.test(cause) ? cause + ' ' : '') + said[0]
  }
  if (said) return [...parts.slice(0, 2).map((part) => part.replace(/\.$/, '')), said[0]].join(' · ')
  const gain = text.match(/ (\S[^.]* \d+ → \d+\.)$/)
  return gain ? parts[0] + ' · ' + gain[1] : parts.slice(0, 2).join(' · ')
}
// Two lines a man, unless he brought home more than two real changes. A set
// shared by the whole squad keeps two men from saying the same words.
export function headlines(notes: string[] | undefined, operation: string, heard = new Set<string>()) {
  const seen = new Set(heard)
  const rows = (notes ?? [])
    .filter((note) => !routine.test(note))
    .map((note) => shorten(note, operation))
    .filter((note) => {
      const key = note.match(quote)?.[0] ?? note
      if (!note || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((note) => ({ note, rank: major.test(note) ? 0 : minor.test(note) ? 2 : 1 }))
    .sort((a, b) => a.rank - b.rank)
    .filter((row, i) => i < 2 || !row.rank)
    .map((row) => row.note)
    // A man who tells you about the death has already said why it weighs on him.
    .filter((note, _, kept) => {
      const lost = note.match(/^Survivor’s guilt after losing (.+)$/)?.[1]
      return !lost || !kept.some((v) => v !== note && quote.test(v) && v.includes(lost))
    })
  for (const note of rows) {
    const line = note.match(quote)
    if (line) heard.add(line[0])
  }
  return rows
}
export function timeOfDeath(notes?: string[]) {
  return notes
    ?.find((note) => /^\d\d:\d\d\S* · (Fatal injury|Died of blood loss)/.test(note))
    ?.slice(0, 5)
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// Stores list each item with its serial number. A report only needs a count.
export function tally(items: string[]) {
  const count = new Map<string, number>()
  for (const item of items) {
    const name = item.replace(/ [A-Z]{2,3}-\d+$/, '')
    count.set(name, (count.get(name) ?? 0) + 1)
  }
  return [...count].map(([name, n]) => name + (n > 1 ? ' ×' + n : '')).join(' · ')
}

export function districtNews(impact?: string) {
  return (impact ?? '')
    .split(' · ')
    .filter((part) => part && !/ 0$|^Sources active|^Includes structural/.test(part))
    .slice(0, 3)
    .join(' · ')
}

export type Line = { day: number; text: string; amount: number }
export function mergeLines(lines: Line[]) {
  const rows: (Line & { count: number })[] = []
  for (const line of lines) {
    const row = rows.at(-1)
    if (row && row.day === line.day && row.text === line.text) {
      row.count++
      row.amount += line.amount
    } else rows.push({ ...line, count: 1 })
  }
  return rows
}

export const subject = (title: string) => title.replaceAll(' — ', ' · ')
export function message(body: string) {
  return capital(
    body
      .replace(/ ?Review individual performance and the battle replay\./, '')
      .replace(/ ?Sector control unchanged\./, '')
      .replace(/ 0 killed\./, '')
      .replace(/^Medical check complete\. /, '')
      // Only a man with an open wound gets this line, so it has to stay.
      .replace(
        / Residual injuries still affect performance\. Rest for full recovery\./,
        ' Light duty only. Another deployment can aggravate the wound.',
      )
      .replace(/ Standard ward care is already paid\./, '')
      .replace(/ Permanent impairments stay on file\./, '')
      .replace(/\b1 days off duty/, '1 day off duty')
      .replace(/( off duty\.) .* needs .*$/, '$1')
      .replace(/^You can now buy .* under Armory → Faction gear\. ?/, '')
      .replace(/^Your recruitment shortlist has been updated.*$/, '')
      .trim(),
  )
}
