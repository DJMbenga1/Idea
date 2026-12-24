import { clients } from './factions'
import { portraitPosition } from './wardrobe'
import { dimensions, dispositionText, type ExchangeKind } from './social'
import { identityOf, identityText } from './identity'
import { timecode, clock, date, places, weapons, last, type Soldier } from './model'
import { biography, disciplines, labelOf, rating } from './attributes'
import { everyone, historyText, personality, ranks, type File, type Tour } from './career'
import type { Company } from './campaign'

// Base the story on the surviving entries. Gaps in imported records are explicit.
export function chapters(f: File, s: Soldier, peers?: ReadonlyMap<number, string>) {
  const result: { title: string; text: string; day: number }[] = []
  for (let i = 0; i < f.tours.length; i += 10) {
    const group = f.tours.slice(i, i + 10),
      first = group[0],
      end = group.at(-1)!
    const events = f.events.filter(
      (e) => e.day >= first.day && e.day < (f.tours[i + 10]?.day ?? Infinity),
    )
    const best = group.reduce((a, b) => (a.grade >= b.grade ? a : b))
    const held = group.filter((v) => v.led).length
    const saved = group.find((v) =>
      v.notes.some((n) => n.startsWith('Evacuated ') && !n.startsWith('Evacuated by ')),
    )
    const name = last(s)
    const pieces: { day: number; text: string; priority: number }[] = []
    function note(day: number, text: string, priority = 1) {
      pieces.push({ day, text, priority })
    }
    if (first.number === 1)
      note(
        first.day,
        name + ' began his service at ' + places[first.map] + ' on Operation ' + first.name + '.',
        3,
      )
    if (saved) {
      const rescue = saved.notes.find(
        (n) => n.startsWith('Evacuated ') && !n.startsWith('Evacuated by '),
      )!
      note(
        saved.day,
        name + ' evacuated ' + rescue.slice('Evacuated '.length) + ' during ' + saved.name + '.',
        5,
      )
    }
    const help = group.find((t) => t.reflection?.events.some((e) => e.kind === 'Watch partner'))
    if (help) {
      const event = help.reflection!.events.find((e) => e.kind === 'Watch partner')!
      const volunteer = event.peer == null ? undefined : peers?.get(event.peer)
      if (volunteer)
        note(
          help.day,
          volunteer +
            ' took the morning watch for ' +
            name +
            ' and called out a shared sighting on ' +
            help.name +
            '.',
          4,
        )
    }
    const reminder = group.find((t) =>
      t.reflection?.events.some(
        (e) => e.kind === 'Grief' || e.kind === 'Safe hands' || e.kind === 'Second thoughts',
      ),
    )
    if (reminder) {
      const e = reminder.reflection!.events.find(
        (e) => e.kind === 'Grief' || e.kind === 'Safe hands' || e.kind === 'Second thoughts',
      )!
      const past = f.tours.find((t) => t.day === e.origin)
      if (past)
        note(
          reminder.day,
          'On ' +
            reminder.name +
            ', ' +
            name +
            ' recalled ' +
            past.name +
            ' (' +
            date(past.day) +
            '). ' +
            e.detail.split('. ').slice(1, 2).join('') +
            '.',
          e.kind === 'Grief' ? 6 : 3,
        )
    }
    // Keep a personal moment in each chapter when there is evidence of one.
    // Draw only on this soldier's own observations, even if the other file
    // has a more detailed account of the same battle.
    const memories = group.flatMap((t) => (t.exchanges ?? []).map((e) => ({ t, e })))
    const scene = [
      'Received aid',
      'Gave aid',
      'Reassured',
      'Steadied teammate',
      'Caught panic',
      'Cover held',
      'Cover lost',
      'Partner chosen',
    ]
      .map((kind) => memories.find((m) => m.e.kind === kind))
      .find((m) => m != null)
    if (scene && peers?.has(scene.e.peer)) {
      const { e, t } = scene
      const peer = peers.get(e.peer)!
      const quote = e.text.match(/“[^”]+”/)?.[0]
      const timing = ' during ' + t.name
      const comment = quote ? ' ' + quote : ''
      const descriptions: Partial<Record<ExchangeKind, string>> = {
        'Received aid': peer + ' stopped his bleeding' + timing + '.',
        'Gave aid': name + ' dressed ' + peer + '’s wound' + timing + '.',
        'Steadied teammate': name + ' steadied ' + peer + timing + '.' + comment,
        Reassured: peer + ' helped him regain his composure' + timing + '.' + comment,
        'Caught panic': 'Seeing ' + peer + ' break' + timing + ' shook him.',
        'Cover held': name + ' and ' + peer + ' followed through on a call for cover' + timing + '.',
        'Cover lost': peer + ' withdrew cover while ' + name + ' still needed it' + timing + '.',
        'Partner chosen':
          'On ' + t.name + ', his trust in ' + peer + ' influenced his choice of partner for cover.',
      }
      const text = descriptions[e.kind]
      if (text) note(t.day, text, 4)
    }
    for (const e of events) {
      const t = group.find((v) => v.day === e.day)
      const where = t ? ' on Operation ' + t.name : ''
      if (e.title === 'Promise kept' || e.title === 'Promise broken') {
        const request = f.events.findLast((v) => v.day <= e.day && v.title === 'Asked for a meeting')
        if (request)
          note(
            e.day,
            name +
              ' asked command for a meeting. ' +
              request.detail +
              ' ' +
              (e.title === 'Promise kept' ? 'Command kept its word.' : 'Command broke its promise.'),
            4,
          )
      }
      if (e.title.startsWith('Learned · '))
        note(e.day, name + ' learned ' + e.title.slice(10) + '. ' + e.detail.split('. ')[0] + '.', 3)
      if (e.title.startsWith('Pupil in action · ')) note(e.day, e.detail, 4)
      if (e.title.startsWith('Instructor · '))
        note(
          e.day,
          name + ' became an instructor in ' + e.title.slice(13) + ' after four field applications.',
          4,
        )
      if (e.kind === 'Promotion' && e.title.startsWith('Elite '))
        note(e.day, name + ' earned the designation ' + e.title + '. “' + e.detail + '”', 6)
      else if (e.kind === 'Promotion' && e.title.startsWith('Promoted to '))
        note(
          e.day,
          'On ' +
            date(e.day) +
            ', the company promoted him to ' +
            e.title.slice('Promoted to '.length).toLowerCase() +
            '.',
          4,
        )
      if (e.kind === 'Training' && e.title.endsWith(' qualified'))
        note(
          e.day,
          'He earned his ' + e.title.split(' ')[0].toLowerCase() + ' qualification' + where + '.',
          2,
        )
      if (e.kind === 'Character' && e.title.includes('→')) {
        const [before, after] = e.title.replace('Lasting change · ', '').split(' → ')
        note(
          e.day,
          'His assessment changed from ' +
            before.toLowerCase() +
            ' to ' +
            after.toLowerCase() +
            ' after ' +
            e.detail
              .toLowerCase()
              .replace(/^led /, 'leading ')
              .replace(/^regularly cared /, 'regularly caring ')
              .replace(/^repeatedly coordinated /, 'repeatedly coordinating ')
              .replace(/\.$/, '') +
            '.',
          3,
        )
      }
      if (e.kind === 'Relationship') {
        if (e.title.startsWith('Lost a friend'))
          note(
            e.day,
            'He lost his friend ' +
              e.title.split(' · ')[1] +
              (e.detail.startsWith('Killed') ? ' in action.' : ' to medical retirement.'),
            5,
          )
        if (e.title.startsWith('Close friends'))
          note(
            e.day,
            (f.events.some((v) => v.day < e.day && v.title === e.title)
              ? 'He renewed his friendship with '
              : 'He grew close to ') +
              e.title.slice('Close friends with '.length) +
              '.',
            2,
          )
        if (e.title.startsWith('Rivalry')) {
          const [who, why] = e.title.slice('Rivalry with '.length).split(' after ')
          if (
            events.some(
              (v) =>
                v !== e &&
                v.day === e.day &&
                v.title.startsWith('Rivalry') &&
                v.title.endsWith(why) &&
                events.indexOf(v) < events.indexOf(e),
            )
          )
            continue
          const names = events
            .filter((v) => v.day === e.day && v.title.startsWith('Rivalry') && v.title.endsWith(why))
            .map((v) => v.title.slice('Rivalry with '.length).split(' after ')[0])
          note(
            e.day,
            (why === 'friendly fire' ? 'Friendly fire' : 'Missed support') +
              where +
              ' strained his relationship with ' +
              (names.length > 1 ? names.join(' and ') : who) +
              '.',
            3,
          )
        }
        if (e.title.startsWith('An empty chair · ')) {
          const words = e.detail.match(/“[^”]+”/g)
          if (words)
            note(
              e.day,
              name +
                ' and ' +
                e.title.slice('An empty chair · '.length) +
                ' remembered a friend at base. ' +
                words.join(' '),
              5,
            )
        }
        if (e.title.startsWith('A second chance · '))
          note(
            e.day,
            'After a disagreement, ' +
              name +
              ' and ' +
              e.title.slice('A second chance · '.length) +
              ' began to trust each other again.',
            3,
          )
        if (e.title.startsWith('Reconciled'))
          note(e.day, 'He made peace with ' + e.title.slice('Reconciled with '.length) + where + '.', 4)
      }
      if (e.title.startsWith('Captured on')) note(e.day, 'He was taken prisoner' + where + '.', 5)
      if (e.title === 'Returned from captivity')
        note(e.day, 'He returned from captivity on ' + date(e.day) + '.', 5)
      if (e.title.startsWith('Wounded on') || e.title.startsWith('Evacuated on')) {
        const cleared = f.events.find((v) => v.day > e.day && v.title === 'Cleared for duty')
        note(
          e.day,
          'He was ' +
            (e.title.startsWith('Wounded') ? 'wounded' : 'evacuated') +
            where +
            (cleared ? ' and cleared for duty on ' + date(cleared.day) : '') +
            '.',
          4,
        )
      }
      if (e.title.startsWith('Killed on'))
        note(e.day, 'He was killed' + where + ' on ' + date(e.day) + '.', 9)
      if (e.title.startsWith('Medical retirement'))
        note(e.day, 'Losing his ' + e.title.split(' · ')[1] + where + ' ended his field career.', 9)
      if (e.title === 'Veteran’s Star')
        note(
          e.day,
          'On ' +
            date(e.day) +
            ' he completed his fiftieth deployment and was awarded the Veteran’s Star.',
          7,
        )
    }
    const highlights = pieces
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 4)
      .sort((a, b) => a.day - b.day)
    const parts = highlights.map((v) => v.text)
    if (group.length > 1) {
      const lead =
        held === group.length
          ? i === 0
            ? 'He led every deployment in this period. '
            : name + ' remained in command throughout. '
          : held
            ? name + ' led ' + held + ' of these ' + group.length + ' deployments. '
            : ''
      const hits = group.reduce((total, t) => total + t.hits, 0)
      const shots = group.reduce((total, t) => total + t.shots, 0)
      const prior = f.tours.slice(0, i).reduce((n, t) => Math.max(n, t.grade), 0)
      const mark = best.grade.toFixed(1)
      const detail =
        prior && best.grade > prior
          ? name +
            ' set a new recorded best of ' +
            mark +
            ' on ' +
            best.name +
            ' at ' +
            places[best.map] +
            '.'
          : i && shots
            ? name +
              ' recorded ' +
              counted(hits, 'hit') +
              ' from ' +
              counted(shots, 'shot') +
              ' over these ' +
              group.length +
              ' deployments. His highest rating was ' +
              mark +
              ' on ' +
              best.name +
              '.'
            : lead +
              'His highest rating was ' +
              mark +
              ' on ' +
              best.name +
              ' at ' +
              places[best.map] +
              '.'
      parts.splice(first.number === 1 && highlights[0]?.day === first.day ? 1 : 0, 0, detail)
    }
    if (!parts.length)
      parts.push(name + ' deployed to ' + places[first.map] + ' for Operation ' + first.name + '.')
    const title =
      first.number && end.number - first.number === group.length - 1
        ? 'Deployment' + (end === first ? ' ' + first.number : 's ' + first.number + '–' + end.number)
        : date(first.day) + ' – ' + date(end.day)
    result.push({ title, text: parts.join(' '), day: first.day })
  }
  return result
}
const counted = (n: number, key: string) => n + ' ' + key + (n === 1 ? '' : 's')
const escapeText = (v: string) =>
  v
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export function serviceBook(c: Company, s: Soldier, portrait = '') {
  const f = c.files[s.id],
    bg = biography(s)
  const name = escapeText(s.name)
  const peers = new Map(everyone(c).map((p) => [p.id, p.name]))
  const status = c.deserted?.includes(s)
    ? 'Deserted'
    : c.fallen.includes(s)
      ? 'Killed in action'
      : c.retired?.includes(s)
        ? 'Medical retirement'
        : c.captives?.some((v) => v.soldier === s)
          ? 'Prisoner of war'
          : c.team.includes(s)
            ? 'Serving'
            : 'Applicant'
  const chaptersList = chapters(f, s, peers)
  const code = 'HQ–' + String(s.id + 1).padStart(4, '0')
  const group = new Map<number, Tour>(f.tours.map((t) => [t.day, t]))
  const days = [...new Set([...group.keys(), ...f.events.map((e) => e.day)])].sort((a, b) => a - b)
  const portraitData = /^data:image\/webp;base64,[a-zA-Z0-9+/=]+$/.test(portrait) ? portrait : ''
  const intro = escapeText(historyText(s, f, c.companyName))
  const miss =
    f.tours.length < s.ops
      ? '<p>Only ' +
        f.tours.length +
        ' of ' +
        s.ops +
        ' operations could be recovered from earlier reports.</p>'
      : ''
  const table = Object.entries(disciplines)
    .map(
      ([title, keys]) =>
        '<section><h3>' +
        title +
        ' / 20</h3>' +
        keys
          .map((k) => '<div class="row">' + labelOf(k) + '<b>' + rating(s, k) + '</b></div>')
          .join('') +
        '</section>',
    )
    .join('')
  const nav = chaptersList.map((part) => '<a href="#d' + part.day + '">' + part.title + '</a>').join('')
  const log = days
    .map((day) => {
      const tour = group.get(day),
        chapter = chaptersList.find((v) => v.day === day)
      const summary = chapter
        ? '<aside><h2>' + chapter.title + '</h2>' + escapeText(chapter.text) + '</aside>'
        : ''
      const events = f.events
        .filter((e) => e.day === day)
        .map((e) => '<p><strong>' + escapeText(e.title) + '</strong> · ' + escapeText(e.detail) + '</p>')
        .join('')
      let action = ''
      if (tour) {
        const buddies = tour.peers.map((id) => peers.get(id)).filter(Boolean)
        const field = tour.field
        const notes = tour.notes.filter(
          (v) =>
            !v.startsWith('Awarded ·') &&
            !v.startsWith('+1 ') &&
            !f.events.some((e) => e.day === day && e.title === v),
        )
        action =
          '<h2>' +
          (tour.number ? '#' + tour.number + ' / ' : '') +
          escapeText(tour.name) +
          ' <b>' +
          tour.grade.toFixed(1) +
          '</b></h2>' +
          '<p>' +
          escapeText([places[tour.map], clients[tour.client], tour.outcome, tour.status].join(' · ')) +
          '</p>' +
          '<p>' +
          (tour.led ? 'Led the detail' : 'Deployed') +
          ' with ' +
          escapeText(weapons[tour.gun].name) +
          ' · ' +
          counted(tour.hits, 'hit') +
          ' from ' +
          counted(tour.shots, 'shot') +
          ' · ' +
          counted(tour.kills, 'kill') +
          '</p>' +
          (field
            ? '<p>' +
              field.metres +
              ' m travelled · ' +
              field.hold +
              's on objective · ' +
              counted(field.aid, 'treatment') +
              ' · ' +
              counted(field.evacs, 'evacuation') +
              ' · ' +
              counted(field.support, 'assist') +
              '</p>'
            : '') +
          (buddies.length ? '<p>Alongside ' + escapeText(buddies.join(', ')) + '</p>' : '') +
          (tour.review?.practice.length
            ? '<p>Practised · ' + escapeText(tour.review.practice.join(' / ')) + '</p>'
            : '') +
          (tour.review?.feedback ? '<p>Feedback · ' + escapeText(tour.review.feedback) + '</p>' : '') +
          (tour.reflection
            ? '<p><strong>Outlook · Strain ' +
              tour.reflection.before +
              ' → ' +
              tour.reflection.after +
              '</strong></p>' +
              tour.reflection.events
                .map(
                  (e) =>
                    '<p>' +
                    timecode(e.time) +
                    ' · ' +
                    escapeText(e.kind) +
                    ' · ' +
                    escapeText(e.detail) +
                    '</p>',
                )
                .join('') +
              tour.reflection.notes.map((n) => '<p>' + escapeText(n) + '</p>').join('')
            : '') +
          (tour.lessons ?? [])
            .map(
              (e) =>
                '<p><strong>' +
                timecode(e.time) +
                ' · ' +
                escapeText(e.kind) +
                ' · ' +
                escapeText(e.drill) +
                '</strong> · ' +
                escapeText(e.detail) +
                '</p>',
            )
            .join('') +
          (tour.exchanges ?? [])
            .map(
              (e) =>
                '<p><strong>' +
                clock(e.time) +
                ' · ' +
                escapeText(e.kind) +
                '</strong> · ' +
                escapeText(e.text) +
                (e.sourceDay ? ' <a href="#d' + Number(e.sourceDay) + '">Original incident</a>' : '') +
                '</p>',
            )
            .join('') +
          notes
            .filter((n) => !tour.exchanges?.some((e) => e.text === n))
            .map((n) => '<p>' + escapeText(n) + '</p>')
            .join('')
      }
      return (
        '<div id="d' +
        day +
        '">' +
        summary +
        '<article><time>' +
        date(day) +
        '</time><section>' +
        action +
        events +
        '</section></article></div>'
      )
    })
    .join('')
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>${name} · Service record</title>
 <style>
 *{box-sizing:border-box}body{max-width:920px;margin:40px auto;padding:0 36px 70px;background:#f6f4e9;color:#202f26;font:16px/1.5 Georgia,serif}
 header,footer,time,h3,nav,.row{font: bold 13px/1.6 monospace}
 header,footer{display:flex;justify-content:space-between;border-block:3px double;padding:10px 0;text-transform:uppercase;letter-spacing:.08em}
 h1{font-size:42px;line-height:1.1;margin:28px 0 8px}
 h2{font-size:22px;line-height:1.25;margin:0 0 8px}h3{margin:0 0 8px;text-transform:uppercase;letter-spacing:.06em}
 p{margin:5px 0 9px}b{float:right;color:#23563d}
 main{margin:22px 0;display:grid;grid-template-columns:repeat(3,1fr);gap:26px}.row{border-top:1px solid #c1caba;padding:3px 0;font-weight:400}
 figure{float:right;width:104px;height:104px;margin:26px 0 10px 18px;border:3px double;background-size:400%;image-rendering:pixelated;filter:sepia(.35)}
 aside{background:#e4e9da;padding:18px 22px;margin:24px 0 0;border-left:4px solid #31513b;break-after:avoid}
 nav{display:flex;gap:14px;flex-wrap:wrap;margin:20px 0}a{color:#29583e}
 article{display:grid;grid-template-columns:140px 1fr;border-top:1px solid #8b9a84;padding:18px 0;break-inside:avoid}
 time{color:#395641;text-transform:uppercase}article p{font-size:15px}
 @media print{body{margin:0;padding:0;background:white}nav{display:none}header,footer{letter-spacing:0}}
 </style><header id="top"><span>${escapeText(c.companyName)} / Service record</span>${code} · ${date(c.day)}</header>
 ${portraitData ? `<figure style="background-image:url(${portraitData});background-position:${portraitPosition(s)}"></figure>` : ''}
 <h1>${name}</h1><h3>${ranks[f.grade]} · ${status} · ${escapeText(s.origin)} · Age ${s.age} · ${escapeText(personality(s))}</h3>
 <p>${bg.posting} · ${f.serviceYears} years of prior service. ${bg.bio}</p>
 <p>${intro}</p>${miss}
 ${s.character ? '<h3>Personality</h3><p>' + escapeText(dispositionText(s.character)) + '</p><p>' + dimensions.map((k) => k + ' ' + s.character![k]).join(' · ') + '</p>' : ''}
 ${'<p>' + escapeText(identityText(identityOf(s, c.seed))) + '</p>'}
 ${s.habit ? '<p><strong>Field habit</strong> · ' + escapeText(s.habit) + '</p>' : ''}
 ${f.mornings ? '<h3>Barracks</h3><p>' + f.mornings.tired + ' of ' + f.mornings.count + ' mornings tired · ' + f.mornings.lost + ' hours of sleep lost. ' + (s.sleep?.debt ?? 0) + ' h owed at last roll call.</p>' : ''}
 <main>${table}</main>
 <h3>${counted(s.ops, 'deployment')} · ${counted(s.kills, 'career kill')} · ${counted(f.scars.length, 'scar')}</h3>
 ${f.qualifications.length ? '<p><strong>Qualifications</strong> · ' + escapeText(f.qualifications.join(', ')) + '</p>' : ''}
 ${f.ribbons.length ? '<p><strong>Decorations</strong> · ' + escapeText(f.ribbons.join(', ')) + '</p>' : ''}
 <nav>${nav}</nav>${log}<footer>${code} / ${name}<a href="#top">Return to index ↑</a></footer></html>`
}
export function downloadBook(c: Company, s: Soldier) {
  const avatar = document.querySelector('.fileHead .avatar')
  const portrait = avatar
    ? getComputedStyle(avatar).backgroundImage.match(/data:image\/webp;base64,[a-zA-Z0-9+/=]+/)?.[0]
    : undefined
  const url = URL.createObjectURL(
    new Blob([serviceBook(c, s, portrait)], { type: 'text/html;charset=UTF-8' }),
  )
  const link = document.createElement('a')
  const fileName = (c.companyName + '-' + last(s)).replace(/[^\p{L}\p{N}_-]+/gu, '-')
  link.download = fileName + '-' + (s.id + 1) + '-service.html'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
