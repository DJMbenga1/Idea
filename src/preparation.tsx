import { last, soldierRole, type Preparation, type Soldier } from './model'

export function OrderFields({
  name,
  order = { pace: 'Normal', fire: 'Adaptive' },
  change,
}: {
  name: string
  order?: Preparation
  change: (value: Preparation) => void
}) {
  return (
    <>
      <select
        aria-label={name + ' pace'}
        value={order.pace}
        onChange={(e) => change({ ...order, pace: e.target.value as Preparation['pace'] })}
      >
        <option>Normal</option>
        <option>Conserve</option>
        <option>Hustle</option>
      </select>
      <select
        aria-label={name + ' fire'}
        value={order.fire}
        onChange={(e) => change({ ...order, fire: e.target.value as Preparation['fire'] })}
      >
        <option>Adaptive</option>
        <option>Deliberate</option>
        <option>Snap</option>
      </select>
    </>
  )
}

export function OrderNotes() {
  return (
    <>
      <p>
        <b>Conserve</b> moves 12% slower for 30% less movement fatigue. <b>Hustle</b> moves 10% faster
        for 30% more.
      </p>
      <p>
        <b>Deliberate</b> takes 0.25s longer to aim single shots with 15% less spread. <b>Snap</b> cuts
        aim time by 0.18s with 20% more spread.
      </p>
    </>
  )
}

export function PreparationPanel({
  team,
  reserve,
  orders,
  change,
}: {
  team: Soldier[]
  reserve: number
  orders: Record<number, Preparation>
  change: (orders: Record<number, Preparation>) => void
}) {
  const modified = team.filter((s) => orders[s.id]).length
  function assign(id: number, order: Preparation) {
    const next = { ...orders }
    if (order.pace === 'Normal' && order.fire === 'Adaptive') delete next[id]
    else next[id] = order
    change(next)
  }
  return (
    <details className="fieldNotes preparation">
      <summary>
        Soldier orders · Pace &amp; fire {modified > 0 && <span> · {modified} set</span>}
      </summary>
      <div className="prepGrid">
        <label>Operator</label>
        <label>Pace</label>
        <label>Fire</label>
      </div>
      {team.map((s, i) => {
        return (
          <div className="prepGrid" key={s.id}>
            <div>
              <b>{last(s)}</b>
              <small>{i >= team.length - reserve ? 'Reserve' : soldierRole(s)}</small>
            </div>
            <OrderFields name={s.name} order={orders[s.id]} change={(value) => assign(s.id, value)} />
          </div>
        )
      })}
      <OrderNotes />
      <small>For this deployment only. Squad orders still apply.</small>
      {modified > 0 && (
        <button className="text" onClick={() => change({})}>
          Reset orders
        </button>
      )}
    </details>
  )
}
