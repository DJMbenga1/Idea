import { stations } from './liaison'
import { arsenalThresholds, arsenalTier, factions, influenceLead } from './factions'
import { fits } from './management'
import { freight, supplyRoute } from './world'
import { useState } from 'react'
import {
  Backpack,
  BriefcaseMedical,
  Bomb,
  CircleDot,
  Flame,
  ChevronRight,
  Cross,
  Crosshair,
  HardHat,
  Layers,
  LockKeyhole,
  Radio,
  Shield,
  ScanLine,
  SlidersHorizontal,
  Wrench,
} from 'lucide-react'
import { Avatar, type UI } from './ui'
import { Inspection } from './inspection'
import { cash, date, weapons, last, places, soldierRole } from './model'
import {
  caliber,
  calibers,
  capacity,
  exchange,
  issued,
  issueName,
  kitProblem,
  loadable,
  loadRounds,
  mass,
  outfitted,
  repair,
  repairCost,
  roundCount,
  type Slot,
  slots,
  spec,
  toggleIssue,
  topUp,
  weight,
  type Asset,
} from './logistics'
import { clearance } from './freight'
import {
  dealers,
  listings,
  purchase,
  quotes,
  resale,
  rivalTerms,
  sell,
  supplier,
  supplyTerms,
} from './market'
import './armory.css'

const icons = {
  Weapon: Crosshair,
  Magazine: Layers,
  Optic: ScanLine,
  Brake: SlidersHorizontal,
  Vest: Shield,
  Helmet: HardHat,
  Radio,
  Pack: Backpack,
  Dressing: Cross,
  'Trauma bag': BriefcaseMedical,
  Charge: Bomb,
  Sidearm: CircleDot,
  'Sidearm magazine': Layers,
  Grenade: Flame,
}
const views = ['Stores', 'Dealers', 'Faction gear', 'Service'] as const
type View = (typeof views)[number]
const networks = factions.map((side) => ({ side, n: dealers.findIndex((_, i) => supplier(i) === side) }))
type Filter = Slot | 'All' | 'Ammo'
function condition(i: Asset) {
  return ['Weapon', 'Helmet', 'Vest', 'Sidearm'].includes(i.slot) ? i.condition + '%' : ''
}
// Only combine interchangeable stock. Issued gear, damaged items and plates
// keep their own rows so the holder and repair condition stay in view.
function stockGroups(items: Asset[]) {
  const groups = new Map<string, Asset[]>()
  for (const item of items) {
    const key =
      item.holder == null && item.condition === 100 && !item.armor && !item.formerOwners
        ? JSON.stringify([item.slot, item.model, item.rounds, item.source, item.issue])
        : item.id
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return [...groups.values()]
}
function AssetRow({
  ui,
  items,
  id,
  select,
}: {
  ui: UI
  items: Asset[]
  id?: number
  select: (id: number) => void
}) {
  const { c, change } = ui
  const [serial, choose] = useState<string>()
  const i = items.find((v) => v.id === serial) ?? items[0]
  const [confirm, ask] = useState(false)
  const data = spec(i)
  const owner = c.team.find((v) => v.id === i.holder)
  const free = i.holder == null
  const result = id != null ? exchange(c, id, i) : 'No operator'
  const reason = typeof result === 'string' ? result : ''
  const mag = i.slot === 'Magazine'
  const fee = repairCost(i)
  return (
    <article className="supplyRow">
      <div className="stockName">
        <b>
          {data.name}
          {items.length > 1 && ' × ' + items.length}
        </b>
        <span className={i.condition < 60 ? 'red' : ''}>{condition(i)}</span>
        <span>{mass(i).toFixed(2)} kg</span>
      </div>
      <small>
        {items.length === 1 ? (
          i.id
        ) : (
          <select
            aria-label={data.name + ' serial'}
            value={i.id}
            onChange={(e) => {
              choose(e.target.value)
              ask(false)
            }}
          >
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.id}
              </option>
            ))}
          </select>
        )}{' '}
        · {owner ? last(owner) : i.source}
        {i.formerOwners && (
          <span
            className="gold"
            title={i.formerOwners
              .map((o) => o.name + ' · ' + o.operation + ' · Day ' + o.day)
              .join(' → ')}
          >
            {' '}
            · In memory of {i.formerOwners.at(-1)!.name}
          </span>
        )}
        {mag ? ' · ' + i.rounds + '/' + weapons[i.model].mag + ' rd' : ''}
      </small>
      <small>{mag ? caliber(i.model) : data.detail}</small>
      <div className="stockActions">
        {owner && owner.id !== id && (
          <button onClick={() => select(owner.id)}>View {last(owner)} ↗</button>
        )}
        {(free || owner?.id === id) && (
          <button disabled={!!reason} onClick={() => change((d) => toggleIssue(d, id!, i.id))}>
            {reason || (free ? 'Issue' : 'Return')}
          </button>
        )}
        {mag && (free || owner?.id === id) && (
          <>
            <button disabled={!loadable(c, i)} onClick={() => change((d) => loadRounds(d, i.id))}>
              {loadable(c, i) ? 'Fill +' + loadable(c, i) : 'Fill'}
            </button>
            <button disabled={!i.rounds} onClick={() => change((d) => loadRounds(d, i.id, true))}>
              Unload
            </button>
          </>
        )}
        {fee > 0 && (
          <button disabled={fee > c.funds} onClick={() => change((d) => repair(d, i.id))}>
            <Wrench size={13} />
            Repair {cash(fee)}
          </button>
        )}
        {free && !!resale(i) && (
          <button
            className={confirm ? 'red' : ''}
            onBlur={() => ask(false)}
            onClick={() => (confirm ? change((d) => sell(d, i.id)) : ask(true))}
          >
            {confirm ? 'Confirm sale' : 'Sell'} {cash(resale(i))}
          </button>
        )}
      </div>
    </article>
  )
}

export function Armory({ ui }: { ui: UI }) {
  const { c, change } = ui
  const [selected, select] = useState(ui.quartermaster)
  const [view, open] = useState<View>(
    ui.factionGear ? 'Faction gear' : ui.network == null ? 'Stores' : 'Dealers',
  )
  const [filter, focus] = useState<Filter>('All')
  const [network, choose] = useState(
    networks.find((v) => v.side === ui.factionGear)?.n ?? ui.network ?? -1,
  )
  const [receipt, notify] = useState<{ name: string; slot: Filter; arrival?: number }>()
  const s = c.team.find((v) => v.id === selected) ?? c.team[0]
  const items = s ? issued(c, s.id) : []
  const actor = s && outfitted(c, s)
  const kg = weight(items)
  const limit = capacity(items)
  const problem = kitProblem(items)
  const mags = items.filter((i) => i.slot === 'Magazine')
  const damaged = c.stores.items.filter((i) => i.condition < 100)
  const position = (i: Asset) => (i.holder === s?.id ? 0 : i.holder == null ? 1 : 2)
  const exclusive = view === 'Faction gear'
  const side = supplier(network)
  const nextTier = side ? arsenalTier(c.management.arsenal[side]) + 1 : 0
  const buying = view === 'Dealers' || exclusive
  const visible = buying
    ? []
    : (view === 'Service' ? damaged : c.stores.items.filter((i) => i.holder == null || filter !== 'All'))
        .filter((i) => filter === 'All' || filter === i.slot)
        .sort((a, b) =>
          view === 'Service'
            ? a.condition - b.condition
            : position(a) - position(b) || b.id.localeCompare(a.id),
        )
  const offers = !buying
    ? []
    : dealers
        .map((dealer, n) => ({ dealer, n, terms: supplyTerms(c, n), rival: rivalTerms(c, n) }))
        .filter(({ n }) => network === -1 || network === n)
        .sort((a, b) => Number(!!b.terms) - Number(!!a.terms))
        .flatMap(({ dealer, n, terms, rival }) =>
          listings(c, n, exclusive ? 'faction' : 'shop')
            .filter((o) => filter === 'All' || filter === o.slot)
            .sort((a, b) =>
              exclusive ? a.required - b.required : Number(!!b.issue) - Number(!!a.issue),
            )
            .map((o) => ({ dealer, n, terms, rival, o })),
        )
  function show(v: View, f: Filter) {
    open(v)
    focus(f)
    const lead = influenceLead(c.management.influence)
    choose(
      v === 'Faction gear'
        ? dealers.findIndex((_, i) => supplier(i) === (lead?.leader ?? 'Drevnik'))
        : -1,
    )
    notify(undefined)
  }
  return (
    <div className="armory">
      {s ? (
        <section className="panel kitFigure">
          <div className="kitPerson">
            <Avatar s={s} />
            <div>
              <label htmlFor="operator">
                Issue to · {c.team.indexOf(s) + 1} / {c.team.length}
              </label>
              <select
                id="operator"
                value={s.id}
                onChange={(e) => {
                  select(+e.target.value)
                  notify(undefined)
                }}
              >
                {c.team.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Inspection operator={actor} leader={s.id === c.leader} side={0} />
          <div className="kitScale">
            <div>
              <span className={problem ? 'red' : ''}>{problem || 'Carried load'}</span>
              <b>
                {kg.toFixed(2)} / {limit} kg
              </b>
            </div>
            {!s.medic && !s.demolition && actor?.equipment?.serial != null && (
              <small>
                {soldierRole(actor)} · {weapons[actor.gun].name}
              </small>
            )}
            {s.medic && (
              <small>
                Medic ·{' '}
                {items.some((i) => i.slot === 'Dressing') ? 'Dressings issued' : 'Needs dressings'} ·{' '}
                {items.some((i) => i.slot === 'Trauma bag') ? 'Bag ready' : 'Bag optional'}
              </small>
            )}
            {s.demolition && (
              <small>
                Demolition ·{' '}
                {items.some((i) => i.slot === 'Charge') ? 'Charges ready' : 'Needs breach charges'}
              </small>
            )}
            <div className="loadBar">
              <div style={{ width: (100 * kg) / limit + '%' }} />
            </div>
          </div>
        </section>
      ) : (
        <section className="panel padding flow">
          <p>No operators at base.</p>
          <button onClick={() => ui.go('Recruitment')}>Recruit operators ↗</button>
        </section>
      )}
      <section className="panel kitList">
        <div className="kitTitle">
          <h3>{s?.medic ? 'Medic' : s?.demolition ? 'Demolition' : 'Loadout'}</h3>
          <span>{items.length} items</span>
        </div>
        {slots.map((slot) => {
          const group = items.filter((i) => i.slot === slot)
          const i = group[0]
          const Icon = icons[slot]
          const detail = !i
            ? '—'
            : slot === 'Magazine'
              ? group.length + ' mags · ' + roundCount(group) + ' rd'
              : slot === 'Dressing'
                ? group.length + ' × dressing'
                : slot === 'Charge'
                  ? group.length + ' × charge'
                  : slot === 'Sidearm magazine'
                    ? group.length + ' mags · ' + group.reduce((n, m) => n + m.rounds, 0) + ' rd'
                    : slot === 'Grenade'
                      ? [
                          group.filter((g) => g.model !== 1).length &&
                            group.filter((g) => g.model !== 1).length + ' frag',
                          group.filter((g) => g.model === 1).length &&
                            group.filter((g) => g.model === 1).length + ' smoke',
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : spec({ slot: i.slot, model: i.model }).name
          return (
            <button
              key={slot}
              aria-label={!i ? slot + ' · Empty' : undefined}
              aria-pressed={filter === slot}
              onClick={() => show('Stores', view === 'Stores' && filter === slot ? 'All' : slot)}
              disabled={!s}
            >
              <Icon size={17} />
              <span>{slot}</span>
              <b className={!i ? 'vacant' : i.condition < 60 ? 'red' : ''}>
                {detail}{' '}
                {i?.issue && (
                  <span style={{ color: stations[i.issue.faction].color }} title={spec(i).detail}>
                    {i.issue.grade === 2 ? '★★' : '★'}{' '}
                  </span>
                )}
                {i && condition(i)}
                {slot === 'Weapon' && i && (
                  <small>
                    {i.id} · {caliber(i.model)}
                  </small>
                )}
              </b>
              <ChevronRight size={14} />
            </button>
          )
        })}
        <div className="kitSupply">
          <div className="magStrip">
            {mags.map((m) => (
              <button
                key={m.id}
                title={
                  m.id +
                  ' · ' +
                  weapons[m.model].name +
                  ' · ' +
                  m.rounds +
                  '/' +
                  weapons[m.model].mag +
                  ' rounds'
                }
                onClick={() => show('Stores', 'Magazine')}
                style={{ backgroundSize: (100 * m.rounds) / weapons[m.model].mag + '% 100%' }}
              >
                {m.rounds}
              </button>
            ))}
          </div>
          <div className="stockActions">
            <button
              disabled={!mags.some((i) => loadable(c, i))}
              onClick={() => change((d) => topUp(d, s.id))}
            >
              Top up
            </button>
            <span>
              {s?.guns.length
                ? c.stores.loose[caliber(s.gun)] + ' loose rounds'
                : 'Select a slot to issue'}
            </span>
          </div>
        </div>
      </section>
      <section className="panel kitStock">
        <div className="stockTabs">
          {views.map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => show(v, 'All')}>
              {v}
              {v === 'Service' && damaged.length > 0 && ' · ' + damaged.length}
            </button>
          ))}
        </div>
        {exclusive ? (
          <div className="factionSuppliers" role="group" aria-label="Faction gear">
            {networks.map(({ side, n }) => {
              const score = c.management.arsenal[side]
              return (
                <button
                  key={side}
                  aria-pressed={network === n}
                  style={{ color: stations[side].color }}
                  onClick={() => {
                    choose(n)
                    notify(undefined)
                  }}
                >
                  {side}
                  <span>
                    {['New contact', 'Known', 'Trusted', 'Preferred', 'Full access'][arsenalTier(score)]}
                  </span>
                  <div className="unlocks" aria-hidden="true">
                    {arsenalThresholds.map((target, i) => {
                      const start = arsenalThresholds[i - 1] ?? 0
                      const fill = Math.max(0, Math.min(1, (score - start) / (target - start)))
                      return (
                        <i key={i}>
                          <b style={{ width: fill * 100 + '%' }} />
                        </i>
                      )
                    })}
                  </div>
                </button>
              )
            })}
          </div>
        ) : (
          <>
            <div className="stockFilters">
              <select
                aria-label="Item type"
                value={filter}
                onChange={(e) => {
                  focus(e.target.value as Filter)
                  notify(undefined)
                }}
              >
                <option value="All">All items</option>
                {[...slots, 'Ammo'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              {view === 'Dealers' ? (
                <select
                  aria-label="Supply network"
                  value={network}
                  onChange={(e) => {
                    choose(+e.target.value)
                    notify(undefined)
                  }}
                >
                  <option value={-1}>All networks</option>
                  {dealers.map((d, n) => (
                    <option value={n} key={n}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <button onClick={() => show('Dealers', filter)}>
                  Buy {filter === 'All' ? 'supplies' : filter.toLowerCase()} ↗
                </button>
              )}
            </div>
            <div className="looseRounds">
              {calibers.map((a) => (
                <span key={a}>
                  {a} <b>{c.stores.loose[a]}</b>
                </span>
              ))}
            </div>
          </>
        )}
        {receipt && (
          <div className="receipt" role="status">
            {receipt.name} · {receipt.arrival ? 'Due ' + date(receipt.arrival) : 'added to stores'}
            {receipt.arrival ? (
              <button onClick={() => ui.go('Freight')}>Track ↗</button>
            ) : (
              <button
                onClick={() => show('Stores', receipt.slot === 'Ammo' ? 'Magazine' : receipt.slot)}
              >
                Stores ↗
              </button>
            )}
          </div>
        )}
        <div className="stockScroll" key={[view, filter, network, s?.id].join('/')}>
          {buying ? (
            <>
              {!offers.length && <p>No matching offers. Try another network.</p>}
              {offers.map(({ dealer, n, terms, rival, o }, index) => {
                const product = spec(o)
                const hold = 'faction' in dealer && clearance(c, dealer.faction)
                return (
                  <div key={o.key}>
                    {offers[index - 1]?.n !== n && (
                      <div className="network">
                        <div className="stockName">
                          <b>{dealer.name}</b>
                          {terms && (
                            <strong style={{ color: stations[terms.issue.faction].color }}>
                              {issueName(terms.issue)}
                            </strong>
                          )}
                        </div>
                        {terms && (
                          <div className="supplyBenefit">
                            {terms.discount}% off · Extra stock ·{' '}
                            {terms.issue.faction === 'Drevnik'
                              ? 'Civil Guard issue'
                              : 'Priority allocation'}
                          </div>
                        )}
                        {rival && (
                          <div className="supplyBenefit red">
                            Rival supplier · +{rival.markup}% · Limited stock
                          </div>
                        )}
                        {exclusive && nextTier <= arsenalThresholds.length && (
                          <small>
                            Paid work builds access. Bigger fights, higher risk, more kills and larger
                            fees fill the bar faster.
                          </small>
                        )}
                        {!exclusive && (
                          <small>
                            {dealer.note} · {places[supplyRoute[n]]} freight {freight(c, n)}%
                          </small>
                        )}
                        {'faction' in dealer && (!exclusive || hold) && (
                          <div className="importNote">
                            {!exclusive &&
                              (c.day === 1
                                ? 'Buy local stock now or order at 20% off. '
                                : 'Prepaid imports. ')}
                            {hold ? (
                              <span className="red">Hold likely · {hold}</span>
                            ) : (
                              'Opposing paid work will delay orders.'
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    <article className="supplyRow">
                      <div className="stockName">
                        <b>{product.name}</b>
                        <span>{o.condition < 100 ? o.condition + '%' : ''}</span>
                        {o.locked ? (
                          <span className="gearLock">
                            <LockKeyhole size={13} />
                            {o.required === nextTier ? 'Next unlock' : 'Locked'}
                          </span>
                        ) : o.withheld ? (
                          <span className="red">Withheld today</span>
                        ) : (
                          <span>{o.left} left</span>
                        )}
                      </div>
                      <small>
                        {product.detail}
                        {o.slot === 'Weapon' ? ' · includes 3 full mags' : ''}
                        {o.locked && ' · ' + product.kg + ' kg'}
                      </small>
                      {!o.locked && (
                        <div className="stockActions">
                          {quotes(c, n, o.price).map(({ price, delivery }) => {
                            const scheduled = delivery > c.day
                            return (
                              <button
                                key={delivery}
                                disabled={!fits(c, o.slot) || !o.left || price > c.funds}
                                onClick={() => {
                                  change((d) => {
                                    purchase(d, n, o.key, scheduled)
                                  })
                                  notify({
                                    name: product.name,
                                    slot: o.slot,
                                    arrival: scheduled ? delivery : undefined,
                                  })
                                }}
                              >
                                {o.withheld
                                  ? 'Restricted'
                                  : !fits(c, o.slot)
                                    ? 'Depot full'
                                    : !o.left
                                      ? 'Sold out'
                                      : scheduled
                                        ? 'Order'
                                        : 'Buy now'}{' '}
                                {cash(price)}
                                {scheduled ? ' · ' + date(delivery).slice(0, 6) : ''}
                              </button>
                            )
                          })}
                          {!!o.required && !exclusive && <span>Faction gear</span>}
                          {o.slot !== 'Ammo' && <span>{product.kg} kg</span>}
                        </div>
                      )}
                    </article>
                  </div>
                )
              })}
            </>
          ) : (
            <>
              {!visible.length && (
                <p>
                  {view === 'Service'
                    ? 'No repairs needed for this selection.'
                    : filter === 'Ammo'
                      ? 'Select Magazine to fill or unload.'
                      : 'No matching items. Check Dealers.'}
                </p>
              )}
              {stockGroups(visible).map((items) => (
                <AssetRow key={items[0].id} items={items} ui={ui} id={s?.id} select={select} />
              ))}
            </>
          )}
        </div>
        {buying && (
          <div className="stockHint">
            <button onClick={() => ui.go('Freight')}>[L] Freight ↗</button>
          </div>
        )}
      </section>
    </div>
  )
}
