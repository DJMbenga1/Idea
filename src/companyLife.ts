import { grudge, makePeace, ties } from './loyalties'
import { shareTable } from './lives'
import { bondChange, relationship } from './career'
import { affinity, reputation, signed } from './social'
import { compatibility, identityOf, sharedHabit, sharedTaste } from './identity'
import { clamp, date, last, random, type Soldier } from './model'
import { service } from './history'
import { routine, strain, type Routine } from './links'
import type { Unit } from './sim'
import type { Company, Result } from './campaign'

export const activities = [
  'Rehearse calls',
  'Watch each other',
  'Clear the air',
  'Share a meal',
] as const
type Activity = (typeof activities)[number]
export type Encounter = {
  day: number
  a: number
  b: number
  title: string
  arranged: boolean
  context: string
  lines: [string, string]
  changes: [string, string]
  result: string
  vouchedFor?: number
  loss?: number
  routine?: Routine
  field?: { day: number; name: string; text: string; time: number; id: number }
}
type Change = { trust?: number; bond?: number; tension?: number; morale?: number; guilt?: number }
type Scene = Pick<Encounter, 'title' | 'context' | 'lines'> & {
  one: Change
  two: Change
  plan?: Routine
  resolve?: boolean
  vouch?: Soldier
  loss?: number
}
export function together(e: Encounter, a: number, b: number) {
  return (e.a === a && e.b === b) || (e.a === b && e.b === a)
}
function apply(c: Company, s: Soldier, v: Soldier, change: Change) {
  const old = affinity(s, v.id),
    before = reputation(s, v.id),
    prior = strain(s, v)
  const guilt = s.history?.guilt ?? 0
  const morale = s.morale
  if (change.bond) {
    const bonds = (s.bonds ??= {})
    bonds[v.id] = clamp((bonds[v.id] ?? 0) + change.bond)
  }
  if (change.trust) (s.trust ??= {})[v.id] = clamp(before + change.trust, 5, 95)
  if (change.tension) {
    const t = clamp(prior + change.tension)
    if (t) service(s).resentment[v.id] = t
    else if (s.history) delete s.history.resentment[v.id]
    if (prior >= 25 && t < 25)
      relationship(
        c.files[s.id],
        c.day,
        v.id,
        'Reconciled with ' + v.name,
        'They talked through their differences at base.',
      )
    if (prior < 25 && t >= 25)
      relationship(
        c.files[s.id],
        c.day,
        v.id,
        'Rivalry with ' + v.name,
        'An argument at base brought the tension into the open.',
      )
  }
  if (change.guilt && s.history) s.history.guilt = clamp(guilt + change.guilt)
  s.morale = clamp(s.morale + (change.morale ?? 0))
  bondChange(c, s, v, old, affinity(s, v.id))
  const values: [string, number][] = [
    ['Trust', reputation(s, v.id) - before],
    ['Bond', affinity(s, v.id) - old],
    ['Tension', strain(s, v) - prior],
    ['Morale', s.morale - morale],
    ['Guilt', (s.history?.guilt ?? 0) - guilt],
  ]
  return values
    .filter(([, n]) => n)
    .map(([key, n]) => key + ' ' + signed(n))
    .join(' · ')
}
export function meet(c: Company, a: Soldier, b: Soldier, scene: Scene, arranged = false) {
  const changes: [string, string] = [apply(c, a, b, scene.one), apply(c, b, a, scene.two)]
  let result = ''
  if (scene.plan) {
    const plan = routine(scene.plan, c.day)
    result = plan.kind + ' · Next ' + plan.left + ' deployments together.'
    for (const [s, v] of [
      [a, b],
      [b, a],
    ]) {
      const links = (s.links ??= {})
      const link = (links[v.id] ??= { proof: 0 })
      link.plan = { ...plan }
    }
  }
  if (scene.resolve) {
    const stillUpset = Math.max(strain(a, b), strain(b, a)) >= 25
    for (const [s, v] of [
      [a, b],
      [b, a],
    ]) {
      const link = s.links?.[v.id]
      if (link?.plan?.kind === 'Friction' && !stillUpset) delete link.plan
    }
    result = stillUpset
      ? 'Still at odds. Give them time before trying again.'
      : 'They agreed to work together again.'
  }
  // A reference is second-hand. It can sway an undecided listener, but never
  // overwrites his own evidence, creates a field memory or teaches a voice.
  if (scene.vouch) {
    const peer = scene.vouch
    const gain = Math.min(60 - reputation(b, peer.id), b.character!.Cooperation >= 55 ? 5 : 3)
    apply(c, b, peer, { trust: gain })
    result = last(b) + ' · Trust in ' + last(peer) + ' ' + signed(gain) + '.'
  }
  const { title, context, lines } = scene
  const record: Encounter = {
    day: c.day,
    a: a.id,
    b: b.id,
    title,
    context,
    lines,
    changes,
    result,
    arranged,
    ...(scene.plan ? { routine: scene.plan } : {}),
    ...(scene.loss != null ? { loss: scene.loss } : {}),
    ...(scene.vouch ? { vouchedFor: scene.vouch.id } : {}),
  }
  ;(c.encounters ??= []).push(record)
  for (const [s, v] of [
    [a, b],
    [b, a],
  ]) {
    relationship(
      c.files[s.id],
      c.day,
      v.id,
      title + ' · ' + v.name,
      [
        context,
        last(a) + ' “' + lines[0] + '”',
        last(b) + ' “' + lines[1] + '”',
        changes[s === a ? 0 : 1],
        result,
      ]
        .filter(Boolean)
        .join(' '),
    )
  }
  return record
}
export function perspective(s: Soldier, v: Soldier) {
  const bond = affinity(s, v.id),
    trust = reputation(s, v.id)
  if (strain(s, v) >= 25) return trust >= 65 ? 'Respects his skill, resents him' : 'Wants some distance'
  if (s.links?.[v.id]?.plan?.kind === 'Friction') return 'Wary after a bad experience'
  if (trust < 40) return bond >= 50 ? 'A friend he second-guesses' : 'Checks his work'
  if (bond >= 50 && trust >= 70) return 'Confides in him under pressure'
  if (bond >= 50) return affinity(v, s.id) < 50 ? 'Feels closer than he lets on' : 'Close friend'
  if (trust >= 70) return 'Trusts him on the job'
  if (bond >= 25) return 'Easy company'
  if (s.character!.Empathy >= 65 && v.ops < s.ops) return 'Looks out for the newcomer'
  return 'Getting to know him'
}
const tense = (a: Soldier, b: Soldier) =>
  Math.max(strain(a, b), strain(b, a)) >= 25 ||
  a.links?.[b.id]?.plan?.kind === 'Friction' ||
  b.links?.[a.id]?.plan?.kind === 'Friction'
export function options(c: Company, a: Soldier, b: Soldier) {
  const lastMeeting = c.encounters?.findLast((e) => e.arranged)
  const recent = c.encounters?.findLast((e) => e.arranged && together(e, a.id, b.id))
  const waiting = recent && recent.day + 3 > c.day
  const unavailable = a === b || !c.team.includes(a) || !c.team.includes(b) || c.battle || c.funds < 0
  const blocked = unavailable
    ? 'Unavailable'
    : lastMeeting?.day === c.day
      ? 'Today’s meeting has taken place.'
      : waiting
        ? 'This pair can meet again on ' + date(recent.day + 3) + '.'
        : ''
  const conflict = tense(a, b)
  const issue =
    !!grudge(c, a, b.id) || !!grudge(c, b, a.id) || conflict || strain(a, b) > 0 || strain(b, a) > 0
  const cautious = Math.min(reputation(a, b.id), reputation(b, a.id)) < 35
  const limit = conflict
    ? 'Settle their disagreement first.'
    : a.days || b.days
      ? 'Both must be fit for duty.'
      : cautious
        ? 'They need more trust first.'
        : ''
  const actions = activities.map((label) => {
    const meeting = label === 'Rehearse calls' || label === 'Watch each other'
    const reason =
      blocked || (meeting ? limit : label === 'Clear the air' && !issue ? 'No dispute to resolve.' : '')
    const note =
      label === 'Rehearse calls'
        ? 'Faster radio exchanges for three shared deployments.'
        : label === 'Watch each other'
          ? 'Check for distress sooner, at the cost of firing time.'
          : label === 'Clear the air'
            ? 'Ease tension. A deep grudge may take several talks.'
            : 'Build familiarity and morale without replacing their routine.'
    return { label, note, reason }
  })
  return { blocked, actions }
}
function reconcile(c: Company, a: Soldier, b: Soldier, context: string): Scene {
  const fire = ties(c, a)?.ties[b.id]?.fire
  if (fire && !fire.forgiven) {
    const intentional = fire.last !== 'Accidental hit'
    const again = fire.accidents > 1
    const apology = b.character!.Empathy + b.character!.Cooperation >= 95
    return {
      title: 'A difficult truce',
      context: context + ' ' + fire.place + ' · ' + fire.last + '.',
      resolve: true,
      lines: intentional
        ? [
            'I need to hear you say what you meant to do. No talk about bad light.',
            'I knew it was you. I’ve told the same thing to command.',
          ]
        : again
          ? [
              'You said it would never happen again. I told everyone I believed you.',
              apology
                ? 'I’ll take a different watch until you ask for me back.'
                : 'I can tell you what went wrong. I can’t promise you’ll like hearing it.',
            ]
          : [
              a.character!.Sensitivity >= 50
                ? 'I was awake all night trying to decide if you saw me.'
                : 'Walk me through it. Start where you last saw me.',
              apology
                ? 'I lost track of you. I should have waited. You deserved to hear that from me.'
                : 'I was scared too. That’s the part I left out of the report.',
            ],
      one: { tension: intentional ? -8 : apology ? -20 : -12, trust: apology ? 5 : 2 },
      two: { tension: -12, trust: 2, guilt: -4 },
    }
  }
  const relief = (s: Soldier, v: Soldier) =>
    Math.round(8 + v.character!.Empathy * 0.12 + s.character!.Cooperation * 0.06)
  const wary = Math.max(strain(a, b), strain(b, a)) >= 45
  return {
    title: wary ? 'A difficult truce' : 'Clearing the air',
    context,
    resolve: true,
    lines: [
      a.character!.Initiative >= 55
        ? 'If you disagree with me, say it while I can still change course.'
        : 'I need to know when you can’t back me up. Even if it’s bad news.',
      wary
        ? 'I heard you. I still need some time.'
        : b.character!.Cooperation >= 50
          ? 'You’ll hear it from me first. We can start there.'
          : 'I’ll be straight with you. I expect the same back.',
    ],
    one: { tension: -relief(a, b), trust: 2 },
    two: { tension: -relief(b, a), trust: 2 },
  }
}
export function arrange(c: Company, id: number, peer: number, choice: Activity, day: number) {
  const a = c.team.find((s) => s.id === id),
    b = c.team.find((s) => s.id === peer)
  if (!a || !b || day !== c.day) return
  const action = options(c, a, b).actions.find((v) => v.label === choice)
  if (!action || action.reason) return
  const ready = b.character!.Cooperation >= 50
  let scene: Scene
  if (choice === 'Clear the air') {
    const point = (s: Soldier, v: Soldier) => {
      const f = ties(c, s)?.ties[v.id]?.fire
      return strain(s, v) + (f && !f.forgiven ? 110 : 0)
    }
    const [x, y] = point(a, b) >= point(b, a) ? [a, b] : [b, a]
    const encounter = meet(c, x, y, reconcile(c, x, y, 'Command brought them together.'), true)
    for (const [s, v] of [
      [x, y],
      [y, x],
    ])
      makePeace(c, s, v.id, day, Math.round(16 + v.character!.Empathy * 0.16), 'Talked it out')
    if (grudge(c, x, y.id) || grudge(c, y, x.id))
      encounter.result = 'Still at odds. Give them time before trying again.'
    return encounter
  } else if (choice === 'Share a meal') scene = meal(a, b, c.day)
  else if (choice === 'Watch each other')
    scene = {
      title: 'A quiet word',
      context: 'They agreed on a way to interrupt a bad moment.',
      plan: 'Buddy check',
      lines: [
        a.character!.Sensitivity >= 55
          ? 'Sometimes I can’t hear anything but the firing. Say my name.'
          : 'I’ll call your name if you go quiet. Do the same for me.',
        b.character!.Empathy >= 50
          ? 'Look at me when you hear it. We’ll breathe together.'
          : 'All right. Just give me a nod so I know you heard.',
      ],
      one: { bond: 4 },
      two: { bond: ready ? 5 : 2 },
    }
  else
    scene = {
      title: 'Radio rehearsal',
      context: 'They practised short calls with the radios turned down.',
      plan: 'Short calls',
      lines: [
        a.character!.Initiative > 55
          ? 'Give me the landmark first. I’ll ask for the rest.'
          : 'Same order every time. Place, direction, then what you saw.',
        ready
          ? 'Go again. I want to recognise it through the noise.'
          : 'I’ll keep it short. I still want a look myself.',
      ],
      one: { trust: 3 },
      two: { trust: ready ? 4 : 1 },
    }

  const encounter = meet(c, a, b, scene, true)
  if (choice === 'Share a meal') shareTable(c, a, b, day)
  return encounter
}
function meal(a: Soldier, b: Soldier, day: number): Scene {
  const close = affinity(a, b.id) >= 50
  const taste = sharedTaste(identityOf(a), identityOf(b))
  const chats: [string, string][] = [
    [
      'What’s the first thing you’ll eat when you get home?',
      'Bread while it’s still hot. I can smell it just thinking about it.',
    ],
    [
      'I’ve been trying to finish this letter for a week.',
      'Write about the rain. They want to know the little things.',
    ],
    ['You always take the chair facing the door.', 'Habit. Take it tonight. I could use a change.'],
    [
      'There’s a game of cards going. You sitting in?',
      'Only if you shuffle. I saw what happened last time.',
    ],
    ['Is that coffee fresh?', 'Fresh on Monday. Sit down anyway.'],
    ['Did you sleep?', 'Enough to stand up. Sit down before I start telling the truth.'],
    ['The stove’s finally drawing.', 'Then stay. The hut can spare us for one cup.'],
    ['I keep hearing yesterday.', 'Then talk about something smaller. I’ll listen either way.'],
    ['You look done in.', 'I am. Company helps more than I like to admit.'],
    ['Save me the end of the loaf.', 'Already did. You always come in last.'],
    ['Anyone written to you?', 'A short one. I’ll read you the part that isn’t weather.'],
    ['You still up for a hand of cards?', 'If you deal. I want to watch your face this time.'],
    ['The rain’s eased.', 'Then we can hear ourselves. Sit.'],
    ['I brought the paper.', 'Leave it. Tell me the bit that isn’t in it.'],
    ['You look like you slept.', 'I did. Don’t make a speech about it.'],
    ['Mind if I take the end of the bench?', 'It’s yours. The stove’s better from there anyway.'],
    ['Anyone seen my mug?', 'On the shelf. I washed it. Don’t ask why.'],
  ]
  const lines: [string, string] =
    !close && !affinity(a, b.id)
      ? [
          'Mind if I sit here?',
          b.character!.Empathy >= 50
            ? 'Of course. Tell me about ' + a.origin + '.'
            : 'Go on. I was just about to put the kettle on.',
        ]
      : taste && (day + a.id + b.id) % 2 === 0
        ? [
            'You still keep up with ' + taste + '?',
            'When the day lets me. Sit down. I’ll tell you the bit I never finish.',
          ]
        : chats[(day + a.id * 3 + b.id) % chats.length]
  return {
    title: 'At the mess table',
    context: close
      ? 'They stayed on after the others turned in.'
      : 'They found a quiet table in the mess.',
    lines,
    one: { bond: sharedHabit(identityOf(a), identityOf(b)) ? 4 : 3, morale: 2 },
    two: {
      bond: (b.character!.Empathy >= 50 ? 5 : 2) + (sharedHabit(identityOf(a), identityOf(b)) ? 1 : 0),
      morale: 2,
    },
  }
}

// Each person is free to approach one colleague. Rank genuine recent incidents
// ahead of routine company. Seed the tie-break separately from combat.
function approach(
  c: Company,
  a: Soldier,
  b: Soldier,
  lastDay: number,
  roll: number,
): [number, Scene] | undefined {
  const av = a.character!,
    bv = b.character!,
    bond = affinity(a, b.id)
  const past = c.encounters?.filter((e) => together(e, a.id, b.id)) ?? []
  const previous = past.at(-1)
  const variant = (c.day + 7 * a.id + 5 * b.id + past.length) % 3
  const recently = (name: string) => past.slice(-3).some((e) => e.title === name)
  const fresh = (a.recollections ?? [])
    .filter((m) => m.peer === b.id && m.day >= lastDay && c.day - m.day <= 7)
    .sort((a, b) => Number(b.kind !== 'Verified call') - Number(a.kind !== 'Verified call'))[0]
  const conflict = tense(a, b)
  const context = fresh ? 'After ' + fresh.operation + ' · ' + date(fresh.day) + '.' : 'Back at base.'
  const loss = c.fallen.find((v) => {
    const day = c.files[v.id]?.tours.at(-1)?.day
    return (
      day != null &&
      day >= lastDay &&
      c.day - day <= 10 &&
      affinity(a, v.id) >= 50 &&
      affinity(b, v.id) >= 50 &&
      !c.encounters?.some(
        (e) => e.loss === v.id && (e.a === a.id || e.b === a.id || e.a === b.id || e.b === b.id),
      )
    )
  })
  if (loss)
    return [
      105,
      {
        title: 'An empty chair',
        loss: loss.id,
        context: 'Both were close to ' + loss.name + '.',
        lines:
          a.id === 0 && loss.id === 1
            ? [
                last(loss) + ' and I came here with two rifles. I never thought I’d pack his things.',
                'Leave the box here. I’ll help you finish it in the morning.',
              ]
            : variant === 1
              ? [
                  'I still put out a cup for ' + last(loss) + ' this morning.',
                  'I keep hearing his laugh when I come through the door. Stay a while.',
                ]
              : variant === 2
                ? [
                    'His bunk is still made. I cannot bring myself to strip it.',
                    'Leave it till morning. I’ll help you then.',
                  ]
                : [
                    'I keep turning to tell ' + last(loss) + ' something. Then I remember.',
                    'Say it to me. I’ll hear it.',
                  ],
        one: { bond: 6, guilt: -8, morale: 3 },
        two: { bond: 5, guilt: -6, morale: 3 },
      },
    ]
  if (fresh?.kind === 'Lifesaver')
    return [
      100,
      {
        title: 'A debt of gratitude',
        context,
        plan: 'Buddy check',
        lines:
          variant === 1
            ? [
                'I remember you getting to me on ' +
                  fresh.operation +
                  '. I’ll be watching out for you now.',
                bv.Empathy >= 50
                  ? 'Just answer when I call you. That’s enough.'
                  : 'Save it. You can check on me next time.',
              ]
            : variant === 2
              ? [
                  'You came back for me. I have not forgotten the ground.',
                  'Then stay where I can see you next time. That is the thanks I want.',
                ]
              : [
                  'I still hear you calling my name on ' + fresh.operation + '.',
                  'Call mine if it happens again. I’ll come.',
                ],
        one: { bond: 8, trust: 3 },
        two: { bond: 4, morale: 3 },
      },
    ]
  if (b.days && av.Empathy + bond >= 62 && !conflict && !recently('Infirmary visit'))
    return [
      82 + av.Empathy * 0.1,
      {
        title: 'Infirmary visit',
        context: b.name + ' was on medical leave.',
        lines:
          variant === 0
            ? [
                'The kitchen saved some soup. I got here before it went cold.',
                'You even brought the good spoon. Sit down, tell me how everyone is.',
              ]
            : variant === 1
              ? [
                  'Your kit’s dry. I left it under your bunk.',
                  'I thought someone would have taken my bunk by now. Thank you.',
                ]
              : [
                  bond > 45
                    ? 'I brought that book you left on the table. Marked your page.'
                    : 'Everyone’s asking how you are. Want some company?',
                  bv.Initiative >= 60
                    ? 'Tell me what I missed. I’m tired of staring at this wall.'
                    : 'Pull up a chair. It gets quiet in here.',
                ],
        one: { bond: 2 },
        two: { morale: 5, bond: 6, guilt: -3 },
      },
    ]
  if (b.days) return
  if (fresh && !fresh.discussed && (fresh.kind === 'Friendly fire' || fresh.kind === 'Lost cover')) {
    const fire = ties(c, a)?.ties[b.id]?.fire
    if (fire && !fire.forgiven && fire.last !== 'Accidental hit') return
    if (bv.Empathy + bv.Cooperation >= 115)
      return [94, reconcile(c, a, b, context + ' ' + last(b) + ' came to apologise.')]
    return [
      96,
      {
        title: 'An argument after ' + fresh.operation,
        context,
        plan: 'Friction',
        lines:
          variant === 1
            ? [
                fresh.kind === 'Friendly fire'
                  ? 'That was your round that hit me. I need to hear you say it.'
                  : 'I was halfway across when your fire stopped.',
                bv.Initiative > 50
                  ? 'You think I don’t know? I was there too.'
                  : 'I’ve gone over it all night. I can’t go through it again.',
              ]
            : variant === 2
              ? [
                  fresh.kind === 'Friendly fire'
                    ? 'I felt it before I knew it was yours. Say that you saw me.'
                    : 'You went quiet when I needed the noise. Tell me why.',
                  'I know. I have not slept on it either.',
                ]
              : [
                  fresh.kind === 'Friendly fire'
                    ? 'Look at me and say it was your shot.'
                    : 'I was in the open and your fire died. I need that said plainly.',
                  bv.Empathy >= 50
                    ? 'It was mine. I should have said so before you had to ask.'
                    : 'I heard you. Give me until morning to answer properly.',
                ],
        one: { tension: 9, trust: -4 },
        two: { tension: 5, morale: -1 },
      },
    ]
  }
  if (conflict) {
    if (strain(a, b) >= strain(b, a) && roll < 0.52 && av.Cooperation + bv.Empathy > 85)
      return [78, reconcile(c, a, b, 'They decided to talk without command present.')]
    return
  }
  const tour = c.files[a.id].tours.findLast((t) => t.peers.includes(b.id))
  const interactions = c.files[a.id].tours
    .filter((t) => t.day >= lastDay && c.day - t.day <= 6)
    .flatMap((t) => (t.exchanges ?? []).filter((e) => e.peer === b.id).map((e) => ({ e, t })))
  const returned = interactions.find((m) => m.e.kind === 'Returned favour')
  if (returned)
    return [
      84,
      {
        title: 'Even now',
        context: last(a) + ' offered cover on ' + returned.t.name + ' · ' + date(returned.t.day) + '.',
        lines:
          variant === 1
            ? [
                'You looked out for me. I wanted to give you a turn to move.',
                'Thank you. It’s easier going forward when I know who’s behind me.',
              ]
            : variant === 2
              ? [
                  'I saw a chance to pay you back out there.',
                  'Keep doing it. I’m sure I’ll need you again.',
                ]
              : [
                  'When I saw you getting ready to move I thought about what you did for me.',
                  'You don’t owe me anything. I’d do it again.',
                ],
        one: { bond: 5, morale: 2 },
        two: { bond: 5, trust: 4 },
      },
    ]
  const reliable = interactions.find((m) =>
    ['Report confirmed', 'Cover held', 'Received aid', 'Reassured'].includes(m.e.kind),
  )
  if (
    reliable &&
    previous &&
    ['A difference of pace', 'Clearing the air', 'A difficult truce'].includes(previous.title)
  )
    return [
      81,
      {
        title: 'A second chance',
        context: reliable.t.name + ' · ' + date(reliable.t.day) + ' · ' + reliable.e.kind + '.',
        lines: [
          reliable.e.kind === 'Report confirmed'
            ? 'I checked the place you called on ' + reliable.t.name + '. You were right.'
            : 'We had words the other day. But when I needed you on ' +
              reliable.t.name +
              ', you came through.',
          'I meant it when I said you could count on me.',
        ],
        one: { tension: -6, bond: 5, trust: 4 },
        two: { tension: -4, bond: 3 },
        resolve: true,
      },
    ]
  if (fresh && ['Steady voice', 'Shared panic'].includes(fresh.kind) && !recently('After the noise'))
    return [
      77,
      {
        title: 'After the noise',
        context,
        plan: 'Buddy check',
        lines:
          variant === 0
            ? [
                'I keep thinking about the moment everything got too loud.',
                'We’ll check on each other. Call my name twice if I don’t answer.',
              ]
            : variant === 1
              ? [
                  'If it happens again, I’d like to hear a voice I know.',
                  'You will. Promise you’ll do the same for me.',
                ]
              : [
                  fresh.kind === 'Steady voice'
                    ? 'When you spoke I could hear myself think again.'
                    : 'I saw you freeze. I felt it too.',
                  'Next time, say my name. I’ll do the same for you.',
                ],
        one: { bond: 5, morale: 3 },
        two: { bond: 4, morale: 2 },
      },
    ]
  const gap = Math.abs(av.Initiative - bv.Initiative)
  if (
    !recently('A difference of pace') &&
    tour &&
    tour.day >= lastDay &&
    c.day - tour.day <= 5 &&
    av.Initiative > bv.Initiative &&
    gap > 32 &&
    roll < (bond < 50 ? 0.38 : 0.14) &&
    (tour.field?.breaks || tour.field?.wounds || tour.outcome !== 'Secured' || gap > 47)
  )
    return [
      74,
      {
        title: 'A difference of pace',
        context: 'They disagreed about the pace of ' + tour.name + '.',
        plan: 'Friction',
        lines: [
          'We gave them too much time on ' + tour.name + '. Next time we move earlier.',
          'And if we’re wrong? I want a second look before you take us across.',
        ],
        one: { tension: 7, trust: -3 },
        two: { tension: 11, trust: -4 },
      },
    ]
  if (bond >= 45 && reputation(b, a.id) >= 60 && !recently('A good word')) {
    const recommended = c.team.find(
      (s) =>
        s !== a &&
        s !== b &&
        (a.links?.[s.id]?.proof ?? 0) >= 2 &&
        reputation(a, s.id) >= 64 &&
        reputation(b, s.id) >= 45 &&
        reputation(b, s.id) < 60 &&
        !strain(b, s) &&
        !strain(a, s) &&
        !c.encounters?.some((e) => e.b === b.id && e.vouchedFor === s.id),
    )
    if (recommended)
      return [
        64,
        {
          title: 'A good word',
          context: last(a) + ' spoke up for ' + recommended.name + '.',
          vouch: recommended,
          lines: [
            'You’ve worked with me long enough. When ' +
              last(recommended) +
              ' calls something in, I listen.',
            bv.Cooperation > 54
              ? 'You’ve earned my trust. I’ll give him a chance.'
              : 'All right. I’ll keep an ear out for him.',
          ],
          one: {},
          two: { bond: 2 },
        },
      ]
  }
  if (
    fresh &&
    ['Verified call', 'Kept cover'].includes(fresh.kind) &&
    !a.links?.[b.id]?.plan &&
    !recently('Talking it through') &&
    roll < 0.56
  )
    return [
      62,
      {
        title: 'Talking it through',
        context,
        plan: 'Short calls',
        lines:
          variant === 0
            ? [
                'Remember how bad the reception was on ' +
                  fresh.operation +
                  '? Let’s cut our calls down.',
                'Three words, then leave the channel clear. I can do that.',
              ]
            : variant === 1
              ? [
                  'I lose half of what you say when everyone’s talking at once.',
                  'We’ll use the same two words every time. Listen for the first one.',
                ]
              : [
                  fresh.kind === 'Verified call'
                    ? 'Your call on ' + fresh.operation + ' was right. Let’s use that wording again.'
                    : 'You stayed with me all the way across. What do you need to hear next time?',
                  'Give me the landmark first. I’ll know where to look.',
                ],
        one: { trust: 2, bond: 3 },
        two: { bond: 4 },
      },
    ]
  if (
    !recently('A letter home') &&
    bond >= 52 &&
    affinity(b, a.id) >= 45 &&
    roll < 0.28 &&
    av.Empathy > 38
  )
    return [
      39,
      {
        title: 'A letter home',
        context: 'A quiet evening between contracts.',
        lines:
          variant === 0
            ? [
                'I’ve been writing about ' +
                  a.origin +
                  ' like I’ve been gone for years. Do you ever get that?',
                bv.Sensitivity > 48
                  ? 'I do. Some nights I can hear the street outside my old place.'
                  : 'I send one page a week. Even if all I do is talk about the food.',
              ]
            : variant === 1
              ? [
                  'I started a letter and stopped at the first true sentence.',
                  'Leave it till morning. The true ones keep.',
                ]
              : [
                  'What do you tell them when they ask if you are safe?',
                  'I tell them the food is bad. The rest can wait.',
                ],
        one: { morale: 4, bond: 3 },
        two: { morale: 3, bond: 4 },
      },
    ]
  if (
    !recently('A sleepless night') &&
    ((b.history?.trauma ?? 0) > 20 || (b.outlook?.strain ?? 0) >= 28) &&
    av.Empathy + bond > 98 &&
    roll < 0.68
  )
    return [
      68,
      {
        title: 'A sleepless night',
        context: last(a) + ' stayed up with ' + last(b) + '.',
        plan: 'Buddy check',
        lines:
          variant === 0
            ? [
                'You’re up again. I’ll sit with you.',
                'Just keep talking. Anything at all. I’ll check on you tomorrow.',
              ]
            : variant === 1
              ? ['The lamp is still on in your corner.', 'Leave it. If I sleep I’ll only wake worse.']
              : ['Want the chair or the quiet?', 'Both. Stay until the watch changes.'],
        one: { bond: 4 },
        two: { guilt: -4, bond: 6, morale: 4 },
      },
    ]
  if (
    !recently('Learning the ropes') &&
    a.ops - b.ops >= 6 &&
    b.ops < 10 &&
    av.Empathy + av.Cooperation > 96 &&
    roll < 0.65
  )
    return [
      48,
      {
        title: 'Learning the ropes',
        context: last(a) + ' helped ' + last(b) + ' settle into the company.',
        plan: 'Short calls',
        lines: [
          'Half our radio calls sound alike at first. Want to run through a few?',
          bv.Cooperation < 45
            ? 'Once. Then let me try it on my own.'
            : 'Please. I keep losing the first word.',
        ],
        one: { bond: 3 },
        two: { bond: 6, trust: 5 },
      },
    ]
  if (b.ops <= 2 && a.ops >= 2 && !bond && !past.length && roll < 0.7)
    return [
      42,
      {
        title: 'The first night',
        context: last(a) + ' found the new arrival eating alone.',
        lines:
          variant === 0
            ? [
                'That seat’s usually mine. Move over, I’ll introduce you to the others.',
                bv.Empathy >= 50
                  ? 'Glad you came over. I’ve forgotten every name they gave me.'
                  : 'Thanks. I was about to call it a night.',
              ]
            : variant === 1
              ? [
                  'First night’s the worst. The stove’s free if you want it.',
                  'I’ll take the stove. Names can wait till morning.',
                ]
              : [
                  'You can put your kit under my bunk till you find a place.',
                  'Thank you. I didn’t know who to ask.',
                ],
        one: { bond: 4 },
        two: { bond: 7, morale: 3 },
      },
    ]
  if (roll < 0.28 && bond < 100 && previous?.title !== 'At the mess table')
    return [
      10 +
        (a.partner === b.id ? 5 : 0) +
        Math.max(0, 1 - gap / 55) * 8 +
        Math.max(0, compatibility(a, b, c.seed)) * 0.2 +
        ((b.outlook?.strain ?? 0) >= 20 && identityOf(a, c.seed).facets.Warmth >= 60 ? 4 : 0),
      meal(a, b, c.day),
    ]
}
export function offDuty(c: Company, deployed: number[], studying?: Set<number>) {
  if (c.funds < 0 || c.battle) return
  const free = c.team
    .filter((s) => !deployed.includes(s.id) && !(studying?.has(s.id) ?? s.training) && s.character)
    .sort((a, b) => a.id - b.id)
  let best: { score: number; a: Soldier; b: Soldier; scene: Scene } | undefined
  for (const a of free)
    for (const b of free) {
      if (a === b || a.days) continue
      const lastDay = c.encounters?.findLast((e) => together(e, a.id, b.id))?.day ?? -10
      if (c.day - lastDay < 4) continue
      const roll = random(
        c.seed ^
          Math.imul(c.day, 73856093) ^
          Math.imul(a.id + 5, 19349663) ^
          Math.imul(b.id + 7, 83492791),
      )
      const proposal = approach(c, a, b, lastDay, roll())
      if (!proposal) continue
      const [priority, scene] = proposal
      const score = priority + roll() * 5 + Math.min(4, (c.day - lastDay) / 5)
      if (!best || score > best.score) best = { a, b, score, scene }
    }
  if (best) return meet(c, best.a, best.b, best.scene)
}

// Only first-hand evidence can teach someone to recognise a voice. Either
// side can earn or lose a step independently, once per shared deployment.
export function settleLinks(c: Company, field: Unit[], results: Result[]) {
  // Keep the earliest recorded use of each agreement with the original
  // conversation, even when the full replay later expires.
  for (const u of field) {
    if (u.reserve) continue
    for (const e of u.social?.events ?? []) {
      const plan = u.s.links?.[e.peer]?.plan
      if (!plan || plan.kind !== e.kind) continue
      const meeting = c.encounters?.findLast(
        (m) => m.routine === e.kind && m.day === plan.day && together(m, u.s.id, e.peer),
      )
      if (!meeting || (meeting.field && (meeting.field.day < c.day || meeting.field.time <= e.time)))
        continue
      meeting.field = {
        day: c.day,
        name: c.reports[0].record.plan.mission.name,
        time: e.time,
        id: u.s.id,
        text: e.text,
      }
    }
  }
  const living = [...c.team, ...(c.captives ?? []).map((p) => p.soldier)]
  const live = new Set(living.map((s) => s.id))
  for (const a of living) {
    if (a.links)
      for (const key of Object.keys(a.links).map(Number)) if (!live.has(key)) delete a.links[key]
    const u = field.find((v) => v.s.id === a.id && !v.reserve)
    if (!u?.social) continue
    for (const v of field) {
      if (v === u || v.reserve || !live.has(v.s.id)) continue
      const id = v.s.id
      const events = u.social.events.filter((e) => e.peer === id)
      const bad = u.friendlyHits.includes(id) || events.some((e) => e.kind === 'Cover lost')
      const good =
        events.some((e) =>
          ['Report confirmed', 'Cover held', 'Received aid', 'Reassured'].includes(e.kind),
        ) || u.evacuatedBy === id
      if (!a.links?.[id] && !good && !bad) continue
      const link = ((a.links ??= {})[id] ??= { proof: 0 })
      const old = link.proof
      link.proof = clamp(old + (bad ? -1 : good ? 1 : 0), 0, 3)
      const row = results.find((r) => r.id === a.id)
      const key = events.find(
        (e) =>
          e.kind === 'Buddy check' ||
          e.kind === 'Returned favour' ||
          e.kind === 'Short calls' ||
          e.kind === 'Friction',
      )
      if (key && row && !row.notes?.includes(key.text)) (row.notes ??= []).push(key.text)
      if (link.plan && --link.plan.left <= 0) delete link.plan
      if (bad) link.plan = routine('Friction', c.day)
      else if (good && link.plan?.kind === 'Friction' && strain(a, v.s) < 25) delete link.plan
      if (old !== link.proof && (old === 3 || link.proof === 3)) {
        const title = (old === 3 ? 'Second thoughts about ' : 'Familiar voice · ') + v.s.name
        const detail =
          old === 3
            ? 'Lost confidence after a lapse in support.'
            : 'Three reliable operations. Recognises his calls faster, even without rehearsal.'
        relationship(c.files[a.id], c.day, id, title, detail)
        if (row) (row.notes ??= []).push(title)
      }
      if (!link.plan && !link.proof) delete a.links[id]
    }
  }
}
