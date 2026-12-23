import { useState } from 'react'
import { grudge, ties, together } from './loyalties'
import { last, type Soldier } from './model'
import { affinity, reputation } from './social'
import type { UI } from './ui'

// Fixed positions make changing perspective readable. Lines indicate that a
// relationship exists. The two accounts underneath give its direction.
export function CompanyMap({ ui, s }: { ui: UI; s: Soldier }) {
  const { c } = ui
  const team = c.team.slice().sort((a, b) => a.id - b.id)
  const [selected, pick] = useState<number>()
  const original = team.find((v) => v.id === s.id) ?? team[0]
  if (!original || team.length < 2)
    return <p>Two active members are needed to compare their accounts.</p>
  const rival = (a: Soldier, b: Soldier) => ties(c, a)?.contest?.peer === b.id
  const risk = (a: Soldier, b: Soldier) => ties(c, a)?.ties[b.id]?.rescued
  const links = (a: Soldier, b: Soldier) =>
    [
      together(c, a, b.id) && 'Clique',
      (risk(a, b) || risk(b, a)) && 'Rescue',
      (rival(a, b) || rival(b, a)) && 'Rivalry',
      (grudge(c, a, b.id) || grudge(c, b, a.id)) && 'Grudge',
    ].filter((kind): kind is string => !!kind)
  const peers = team.filter((v) => v !== original)
  const other =
    peers.find((v) => v.id === selected) ?? peers.find((v) => links(original, v).length) ?? peers[0]
  const radius = Math.max(76, team.length * 10)
  const height = radius * 2 + 40
  const nodes = team.map((v, i) => {
    const angle = (i * Math.PI * 2) / team.length - Math.PI / 2
    return { v, x: 210 + 164 * Math.cos(angle), y: height / 2 + radius * Math.sin(angle) }
  })
  const edges = nodes
    .flatMap(({ v: a, x, y }, i) =>
      nodes.slice(i + 1).flatMap(({ v: b, x: x2, y: y2 }) => {
        const active = a === other || b === other
        return links(a, b).map((kind, k, list) => ({
          a,
          b,
          active,
          x,
          y,
          x2,
          y2,
          kind,
          shift: (k - (list.length - 1) / 2) * 5,
        }))
      }),
    )
    .sort((a, b) => Number(a.active) - Number(b.active))
  return (
    <div className="lifeRows companyMap">
      <div className="mapKey">
        {['Clique', 'Rescue', 'Rivalry', 'Grudge'].map((kind) => (
          <span key={kind} data-link={kind}>
            {kind}
          </span>
        ))}
      </div>
      <div className="mapCanvas" style={{ aspectRatio: '420 / ' + height }}>
        <svg viewBox={'0 0 420 ' + height} aria-hidden="true">
          {edges.map(({ a, b, active, x, y, x2, y2, kind, shift }) => {
            const d = Math.hypot(x2 - x, y2 - y)
            const dx = (shift * (y - y2)) / d,
              dy = (shift * (x2 - x)) / d
            return (
              <line
                key={a.id + '-' + b.id + kind}
                x1={x + dx}
                y1={y + dy}
                x2={x2 + dx}
                y2={y2 + dy}
                data-link={kind}
                opacity={active ? 1 : 0.34}
              />
            )
          })}
        </svg>
        {nodes.map(({ v, x, y }) => (
          <button
            key={v.id}
            aria-pressed={v === other}
            disabled={v === original}
            aria-label={v.name}
            title={v.name}
            onClick={() => pick(v.id)}
            style={{ left: (x / 420) * 100 + '%', top: (y / height) * 100 + '%' }}
          >
            {last(v)}
          </button>
        ))}
      </div>
      <small>Pick a name to compare both accounts with {last(original)}’s.</small>
      {[
        [original, other],
        [other, original],
      ].map(([a, b]) => {
        const g = grudge(c, a, b.id)
        const saved = risk(a, b)
        const t = ties(c, a)?.ties[b.id]
        return (
          <article key={a.id}>
            <div>
              <b>
                {last(a)} → {last(b)}
              </b>
              <span>
                Trust {reputation(a, b.id)} · Bond {affinity(a, b.id)}
              </span>
            </div>
            {t?.fire && (
              <p>
                {t.fire.last} · {t.fire.place} · {t.fire.forgiven ? 'Forgiven' : 'Unresolved'}
              </p>
            )}
            {g && (
              <p className="lifeChain">
                {g.cause} · {g.place} · Grudge {g.heat}/100
              </p>
            )}
            {rival(a, b) && <p>Competes with {last(b)} on shared deployments.</p>}
            {saved && (
              <p>
                {last(b)} rescued him at {saved.place}.
              </p>
            )}
            {together(c, a, b.id) && (
              <p>Same clique · {t?.days} days spent helping each other or meeting off duty.</p>
            )}
            {!t?.fire && !g && !saved && !rival(a, b) && !together(c, a, b.id) && (
              <p>
                {t?.days
                  ? 'Shared time on ' + t.days + (t.days === 1 ? ' day.' : ' days.')
                  : 'No close tie recorded.'}
              </p>
            )}
          </article>
        )
      })}
      <button className="lifeName" onClick={() => ui.profile(other.id, 'Journal')}>
        Read {other.name}’s journal ↗
      </button>
    </div>
  )
}
