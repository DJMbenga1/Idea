import {
  cash,
  missions,
  type Mission,
  type Standing,
  type Faction,
  armies,
  clamp,
  last,
  soldier,
  weapons,
  rank,
  type Skill,
  type Soldier,
  type RecordBattle,
} from './model'
import { injuryName } from './care'
import { Battle, captureTime, type Unit, type Outcome } from './sim'

export type Page =
  | 'Overview'
  | 'Inbox'
  | 'Contracts'
  | 'Personnel'
  | 'Recruitment'
  | 'Armory'
  | 'Training'
  | 'Finances'
  | 'Reports'
export type Mail = { day: number; title: string; body: string; link: Page; read: boolean }
export type Result = {
  id: number
  name: string
  face: number
  shots: number
  hits: number
  kills: number
  status: string
  rating: number
  improvement?: string
}
export type Report = {
  day: number
  record: RecordBattle
  outcome: Outcome
  reason: string
  income: number
  cost: number
  rep: number
  results: Result[]
  standing: Standing
}
export interface Company {
  day: number
  funds: number
  control: Partial<Record<number, Faction>>
  standing: Standing
  seed: number
  rep: number
  leader: number
  team: Soldier[]
  pool: Soldier[]
  fallen: Soldier[]
  retired?: Soldier[]
  next: number
  ledger: { day: number; text: string; amount: number }[]
  inbox: Mail[]
  reports: Report[]
  battle?: RecordBattle
  victories: number
}
export const key = 'blackridge.company.1986.v1'
// The first 1986 build saved full names in messages, accounts and replay plans
// as well as in the squad. Keep its IDs, attributes and battle history intact.
const formerNames: Record<string, string> = {
  Anja: 'Andrej',
  Amina: 'Moussa',
  Nora: 'Sean',
  Mira: 'Stefan',
  Awa: 'Idrissa',
  Maeve: 'Patrick',
}
export function loadCompany(raw: string | null): Company {
  if (!raw) return createCompany()
  return (
    JSON.parse(raw, (_, value) =>
      typeof value === 'string'
        ? value.replace(/\b(Anja|Amina|Nora|Mira|Awa|Maeve)(?= )/g, (name) => formerNames[name])
        : value,
    ) ?? createCompany()
  )
}
export const maxTeam = 12
export const payroll = (c: Company) => c.team.reduce((sum, s) => sum + s.pay + (s.training ? 40 : 0), 0)
export const available = (c: Company) => c.pool.filter((s) => c.rep >= 30 || s.pay <= 150)
export const bankrupt = (c: Company) =>
  c.funds < 0 || (!c.team.length && !available(c).some((s) => s.fee <= c.funds))
export function createCompany(): Company {
  const founders = [soldier(0), soldier(1)]
  founders[0].bonds = { 1: 75 }
  founders[1].bonds = { 0: 75 }
  return {
    day: 1,
    funds: 8000,
    control: {},
    standing: { USA: 0, USSR: 0 },
    rep: 0,
    leader: 0,
    team: founders,
    pool: [2, 3, 4, 5].map(soldier),
    next: 6,
    fallen: [],
    reports: [],
    victories: 0,
    seed: Math.floor(Math.random() * 4294967296),
    ledger: [{ day: 1, text: 'Founding capital', amount: 8000 }],
    inbox: [
      {
        day: 1,
        title: 'Contract terms received from both liaison offices',
        body: 'U.S. and Soviet liaison officers have submitted separate requests for local security teams. Each office will pay $2,400 for a two-person detail. The American assignment is at Karsk Valley and the Soviet assignment is at Belov Mill. Sign one agreement only. Unaccepted offers lapse at the end of the day.',
        link: 'Contracts',
        read: false,
      },
      {
        day: 1,
        title: 'Four operators seeking work',
        body: 'Four candidates have submitted their terms. A new shortlist arrives every four days. Check daily pay before signing. One more rifle could make a difference on the first deployment.',
        link: 'Recruitment',
        read: false,
      },
      {
        day: 1,
        title: 'Founding capital received',
        body: 'The founding partners have released $8,000. Wages are paid at the end of every day, even on rest days. All field operations take one day. Keep a reserve for ammunition and medical costs.',
        link: 'Finances',
        read: false,
      },
    ],
  }
}
export function mail(c: Company, title: string, body: string, link: Page) {
  c.inbox.unshift({ day: c.day, title, body, link, read: false })
  c.inbox.length = Math.min(c.inbox.length, 80)
}
export function post(c: Company, text: string, amount: number) {
  c.funds += amount
  c.ledger.unshift({ text, amount, day: c.day })
}
export function hire(c: Company, id: number) {
  const s = available(c).find((p) => p.id === id)
  if (!s || c.funds < s.fee || c.team.length >= maxTeam) return
  if (!c.team.length) c.leader = id
  c.team.push(s)
  c.pool = c.pool.filter((p) => p !== s)
  post(c, 'Signed ' + s.name, -s.fee)
}
export function equip(c: Company, id: number, item: number) {
  const s = c.team.find((t) => t.id === id)
  if (!s) return
  const armor = item === -1
  const price = armor ? (s.plates ? 0 : 900) : s.guns.includes(item) ? 0 : weapons[item].price
  if (price > c.funds) return
  if (price) post(c, last(s) + ' · ' + (armor ? 'Body armor' : weapons[item].name), -price)
  if (armor) s.plates = true
  else {
    if (price) s.guns.push(item)
    s.gun = item
  }
}
export function develop(s: Soldier, points: number) {
  if (s.stats[s.focus] >= 20) return
  s.progress += points
  if (s.progress >= 100) {
    const focus: Skill = s.focus
    s.stats[focus]++
    s.progress -= 100
    if (s.stats[focus] === 20) s.training = false
    return focus
  }
}
export function advance(c: Company, deployed: number[] = []) {
  const expense = payroll(c)
  if (expense) post(c, 'Daily pay & training', -expense)
  c.day++
  for (const s of c.team) {
    if (deployed.includes(s.id)) continue
    if (s.recovery) {
      s.recovery = s.recovery.filter((w) => --w.days > 0)
      if (!s.recovery.length) delete s.recovery
    }
    if (s.days) {
      s.days--
      if (!s.days) {
        s.injury = ''
        mail(
          c,
          last(s) + ' cleared for duty',
          'Medical check complete. ' +
            s.name +
            ' can be assigned to the next operation.' +
            (s.recovery ? ' Residual injuries still affect performance. Rest for full recovery.' : ''),
          'Personnel',
        )
      }
    } else if (s.training) {
      const skill = develop(s, 25)
      if (skill)
        mail(
          c,
          last(s) + ' completed training',
          skill + ' has improved to ' + s.stats[skill] + '/20.',
          'Training',
        )
    }
    s.fitness = clamp(s.fitness + (s.training && !s.days ? 15 : 35))
    s.morale = clamp(s.morale + 3)
  }
  if ((c.day - 1) % 4 === 0) {
    c.pool = []
    while (c.pool.length < 4) {
      const s = soldier(c.next++)
      if (!c.team.some((p) => p.face === s.face) && !c.pool.some((p) => p.face === s.face))
        c.pool.push(s)
    }
    mail(
      c,
      'New candidates available',
      'Your recruitment shortlist has been updated with four new offers.',
      'Recruitment',
    )
  }
}
export const offers = (c: Company) =>
  missions(c.day, c.rep, c.seed, c.standing).sort((a, b) => a.level - b.level)

export function afterContract(standing: Standing, m: Mission, win: boolean): Standing {
  return {
    ...standing,
    [m.client]: clamp(standing[m.client] + (win ? 2 : -1), -4, 4),
    [m.enemy]: clamp(standing[m.enemy] - (win ? 1 : 0), -4, 4),
  }
}
export function bulletin(m: Mission, outcome: Outcome) {
  if (outcome === 'Timed out') return m.location + ' is contested.'
  const victor = outcome === 'Secured' ? m.client : m.enemy
  return 'The ' + armies[victor] + ' controls ' + m.location + '.'
}
function updateBonds(c: Company, deployed: Unit[]) {
  for (const s of c.team) {
    const u = deployed.find((v) => v.s.id === s.id)
    for (const mate of deployed) {
      if (mate === u) continue
      const id = mate.s.id
      const attachment = s.bonds?.[id] ?? 0
      if (mate.dead || mate.lost) {
        if (attachment >= 50) {
          const penalty = Math.min(s.morale, Math.round(attachment / 5))
          s.morale -= penalty
          mail(
            c,
            last(s) + ' lost a close teammate',
            last(mate.s) +
              (mate.dead ? ' died on the operation. ' : ' retired after the operation. ') +
              last(s) +
              ' lost ' +
              penalty +
              ' morale.',
            'Personnel',
          )
        }
        if (s.bonds) delete s.bonds[id]
      } else if (u) {
        const supported = u.mind.team.mates.get(id)?.helped ?? 0
        const aid = u.treatedBy === id || mate.treatedBy === u.s.id
        s.bonds ??= {}
        s.bonds[id] = clamp(attachment + 12 + Math.min(8, supported * 2) + (aid ? 20 : 0))
      }
    }
  }
}

function status(u: Unit, s: Soldier) {
  if (u.reserve) return 'Reserve'
  if (u.dead) return 'Killed'
  if (u.lost) return 'Retired · ' + u.lost
  const injury = s.days ? s.injury + ' · ' + s.days + 'd' : ''
  if (u.human.surrendered) return 'Surrendered' + (injury ? ' · ' + injury : '')
  return injury || (s.recovery?.length ? 'Recovering' : 'Unhurt')
}

export function settle(c: Company, b: Battle) {
  if (!b.outcome || !c.battle || c.battle.plan.mission.seed !== b.plan.mission.seed) return
  const plan = structuredClone(b.plan)
  const win = b.outcome === 'Secured',
    m = b.plan.mission
  const income = win ? m.pay : 0
  const old = rank(c.rep)
  const rep = win ? 10 + m.level * 5 : -Math.min(4, c.rep)
  c.rep += rep
  if (win) c.victories++
  const results: Result[] = []
  const deployed: number[] = []
  let cost = 0
  for (const u of b.allies) {
    const s = c.team.find((p) => p.id === u.s.id)!
    if (!u.reserve) {
      deployed.push(s.id)
      s.ops++
      s.kills += u.kills
      cost += (u.shots + u.duds) * 2
      s.fitness = clamp(s.fitness - 20 - u.fatigue * 0.28)
      s.morale = clamp(s.morale + (win ? 8 : -12) - (u.down ? 10 : 0))
      if (u.dead) {
        c.fallen.unshift(s)
        c.team = c.team.filter((p) => p.id !== s.id)
      } else if (u.lost) {
        s.injury = 'Lost ' + u.lost
        c.retired ??= []
        c.retired.unshift(s)
        c.team = c.team.filter((p) => p.id !== s.id)
        cost += 225
        mail(
          c,
          last(s) + ' medically retired',
          s.name +
            ' survived the operation with the loss of their ' +
            u.lost +
            '. Their service record is filed under Personnel.',
          'Personnel',
        )
      } else if (u.injury) {
        s.days = (u.down ? 3 : 1) + (u.bleeding > 0.7 || u.blood < 65 ? 1 : 0)
        const worst = u.wounds.reduce<(typeof u.wounds)[number] | undefined>(
          (a, w) => (!a || w.severity > a.severity ? w : a),
          undefined,
        )
        s.injury = worst ? injuryName(worst) : u.injury
        if (b.revision >= 12) {
          for (const w of u.wounds) {
            if (w.severity < 0.18) continue
            s.recovery ??= []
            s.recovery.push({
              part: w.part,
              limb: w.limb,
              name: injuryName(w),
              severity: Math.min(0.35, w.severity * (w.dressed ? 0.32 : 0.46)),
              days: s.days + Math.ceil(w.severity * 2),
            })
          }
        }
        cost += u.down ? 225 : 85
      }
    }
    const improvement = !u.dead && !u.lost && !u.reserve ? develop(s, win ? 50 : 30) : undefined
    results.push({
      id: s.id,
      name: s.name,
      face: s.face,
      shots: u.shots,
      hits: u.hits,
      kills: u.kills,
      status: status(u, s),
      rating: u.reserve
        ? 0
        : clamp(
            5.5 +
              u.helped * 0.9 +
              u.hits * 0.61 +
              u.pins * 0.004 +
              (win ? 1 : 0) +
              u.hold * 0.15 -
              (u.down ? 1 : 0),
            1,
            10,
          ),
      improvement,
    })
  }
  if (b.revision >= 12)
    updateBonds(
      c,
      b.allies.filter((u) => !u.reserve),
    )
  if (!c.team.some((s) => s.id === c.leader)) c.leader = c.team[0]?.id ?? -1
  if (b.outcome === 'Timed out') delete c.control[m.map]
  else c.control[m.map] = win ? m.client : m.enemy
  c.standing = afterContract(c.standing, m, win)
  if (income) post(c, m.name + ' · ' + m.client, income)
  if (cost) post(c, m.name + ' · medical & ammunition', -cost)
  c.reports.unshift({
    day: c.day,
    income,
    cost,
    rep,
    results,
    standing: { ...c.standing },
    record: { rules: b.rules, plan, commands: b.orders, tick: b.tick },
    outcome: b.outcome,
    reason:
      b.outcome === 'Withdrawn'
        ? 'Withdrawal acknowledged.'
        : b.outcome === 'Timed out'
          ? 'Time expired with the objective still contested.'
          : b.progress.some((n) => n >= captureTime - 1e-8)
            ? win
              ? m.map === 3
                ? 'Your squad secured the mill.'
                : 'Your squad secured the junction.'
              : 'The patrol captured zone A.'
            : m.defend && b.time >= b.duration && win
              ? 'Your squad held the depot for the full minute.'
              : win
                ? 'The enemy patrol is out of action.'
                : 'No operators remain in the fight.',
  })
  c.reports.length = Math.min(c.reports.length, 30)
  delete c.battle
  advance(c, deployed)
  mail(
    c,
    'Operation ' + m.name + ' · ' + b.outcome,
    bulletin(m, b.outcome) +
      ' Field return ' +
      cash(income - cost) +
      ' before payroll. ' +
      results.filter((r) => r.status === 'Killed').length +
      ' killed. Review individual performance and the battle replay.',
    'Reports',
  )
  if (rank(c.rep) > old)
    mail(
      c,
      'Reputation increased',
      'Your company is now rank ' +
        rank(c.rep) +
        '. Larger operations are available and veteran contractors will consider joining.',
      'Contracts',
    )
}
