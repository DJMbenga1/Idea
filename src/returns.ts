import { captured } from './warfare'
import { acceptsMagazine, weaponFamily, weapons } from './model'
import { grenadeKinds } from './ordnance'
import type { Company } from './campaign'
import { addAsset, caliber, issued, spec, syncIssue, type Asset } from './logistics'
import type { Battle, Unit } from './sim'

export interface ReturnSheet {
  spent: number
  used: number
  chargesUsed?: number
  lost: string[]
  recovered: string[]
  service: string[]
}

// Account for magazines by serial at their final location. A donor may have
// been captured while the recipient extracted, or the other way around.
export function checkIn(c: Company, b: Battle, field: Unit[]): ReturnSheet | undefined {
  const secured = b.outcome === 'Secured'
  const swept = secured && !b.plan.mission.rescue
  const sheet: ReturnSheet = { spent: 0, used: 0, lost: [], recovered: [], service: [] }
  const missing = new Set<Asset>()
  const label = (i: Asset) => spec(i).name + ' ' + i.id
  function lose(i: Asset) {
    missing.add(i)
    sheet.lost.push(label(i))
  }
  function returned(i: Asset) {
    delete i.holder
    sheet.recovered.push(label(i))
  }
  const mags = new Map<string, { carrier: Unit; rounds: number }>()
  const leftBehind = (u: Unit) =>
    (captured(b, u) || (!secured && (u.dead || !!u.lost))) && u.evacuatedAt == null
  for (const u of field) {
    for (const m of [u.inserted, ...u.spares]) if (m) mags.set(m.id, { carrier: u, rounds: m.rounds })
  }
  for (const u of field) {
    const kit = u.s.equipment
    const away = u.dead || u.lost || captured(b, u)
    const items = issued(c, u.s.id)
    // Matches in progress before migration have the old feed and per-shot bill.
    if (!kit) {
      if (away) for (const i of items) leftBehind(u) ? lose(i) : returned(i)
      continue
    }
    const fired = u.shots + u.duds
    sheet.spent += fired
    let charges = u.charges
    let remaining = Number(u.kit) + u.sparesMedical
    let frags = u.frags
    let smokes = u.smokes
    const specials = { ...u.specials }
    const pistolRounds = [u.sideMag, ...u.sideSpare]
    const pistolMags = items
      .filter((i) => i.slot === 'Sidearm magazine')
      .sort((a, b) => b.rounds - a.rounds)
    for (const i of items) {
      if (i.slot === 'Charge' && charges-- <= 0) {
        missing.add(i)
        sheet.chargesUsed = (sheet.chargesUsed ?? 0) + 1
        continue
      }
      if (i.slot === 'Dressing' && remaining-- <= 0) {
        missing.add(i)
        sheet.used++
        continue
      }
      if (i.slot === 'Grenade') {
        const kind = grenadeKinds[i.model]?.kind ?? 'frag'
        const left = kind === 'smoke' ? smokes-- : kind === 'frag' ? frags-- : specials[kind]--
        if (left <= 0) {
          missing.add(i)
          continue
        }
      }
      if (i.slot === 'Sidearm magazine') {
        const index = pistolMags.indexOf(i)
        i.rounds = index >= 0 ? (pistolRounds[index] ?? 0) : 0
      }
      if (i.slot === 'Magazine') {
        const end = mags.get(i.id)
        i.rounds = end?.rounds ?? 0
        if (!end) {
          // Only empty magazines are dropped during a reload.
          if (swept) returned(i)
          else lose(i)
        } else if (leftBehind(end.carrier)) lose(i)
        else if (end.carrier !== u || away) returned(i)
        continue
      }
      if (leftBehind(u)) {
        lose(i)
        continue
      }
      if (i.slot === 'Weapon') {
        i.condition = Math.max(0, i.condition - 1 - Math.ceil(fired / 10) - u.jams)
        if (b.revision >= 46 && u.dead && kit.serial === i.id)
          (i.formerOwners ??= []).push({
            id: u.s.id,
            name: u.s.name,
            day: c.day,
            operation: b.plan.mission.name,
          })
      }
      if (i.slot === 'Helmet') i.condition = u.helmet
      if (i.slot === 'Vest') {
        i.armor = structuredClone(u.armor)
        i.condition = Math.floor(100 * Math.min(u.plates.front, u.plates.back) + 1e-8)
      }
      if (i.condition < 60) sheet.service.push(label(i) + ' · ' + i.condition + '%')
      if (away) returned(i)
    }
    // A live chambered or jammed round travels with the rifle, even when its
    // original magazine has been dropped. Clear the chamber at check-in.
    if (!leftBehind(u)) {
      const round = u.chamber ?? u.blockedRound
      if (round) {
        const original = items.find((i) => i.id === round.source)
        if (original && mags.get(original.id)?.carrier === u) original.rounds++
        else c.stores.loose[caliber(u.s.gun)]++
      }
    }
  }
  c.stores.items = c.stores.items.filter((i) => !missing.has(i))
  for (const s of c.team) syncIssue(c, s)
  if (!field.some((u) => u.s.equipment)) return
  const enemy = swept && b.units.find((u) => u.side === 1 && u.down)
  if (enemy) {
    const model = enemy.s.gun
    const source = 'Day ' + c.day + ' · ' + b.plan.mission.name
    returned(
      addAsset(c, 'Weapon', source, model, undefined, Math.max(35, 75 - Math.ceil(enemy.shots / 3))),
    )
    const mag = enemy.inserted ?? enemy.spares[0]
    const chamber = enemy.chamber ?? enemy.blockedRound
    if (mag)
      returned(
        addAsset(
          c,
          'Magazine',
          source,
          // A recovered magazine may have been passed between an AKM and an RPK.
          acceptsMagazine(0, model) && mag.capacity
            ? mag.capacity === weapons[0].mag
              ? 0
              : 3
            : weaponFamily(model),
          undefined,
          100,
          mag.rounds + Number(chamber?.source === mag.id),
        ),
      )
  }
  return sheet
}
