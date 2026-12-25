import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, Check, Crosshair, Users, ZoomIn, ZoomOut } from 'lucide-react'
import { distance, type Point } from './arena'
import {
  deploymentStrip,
  surveyIntel,
  fillPositions,
  patrolSurvey,
  placementError,
  type Intelligence,
} from './deployment'
import { groundPoint, projectedRow } from './groundProjection'
import { conditionalStop, letters, type Operation } from './missionRoute'
import {
  campaignRules,
  openBattles,
  clock,
  clamp,
  last,
  places,
  soldierRole,
  weapons,
  type Plan,
  type Rules,
} from './model'
import { Battle } from './sim'
import { siteName } from './sites'
import { markedPositions } from './twists'
import { playable } from './terrain'
import { Preview } from './view'
import './deploymentBoard.css'

export function RouteBrief({
  operation,
  rules = campaignRules,
}: {
  operation: Operation
  rules?: Rules
}) {
  return (
    <div className="routeBrief" aria-label="Mission route">
      <header>Checkpoints {!openBattles(rules) && <time>{clock(operation.limit)}</time>}</header>
      {operation.stops.map((p, i) => (
        <div key={i} className={conditionalStop(operation, i) ? 'conditional' : ''}>
          <strong>{letters[i]}</strong>
          <span>{p.name}</span>
          <time title="Hold time">{p.seconds}s</time>
        </div>
      ))}
      {operation.traffic && (
        <footer>
          {operation.traffic.twoCars ? 'Two cars · Stop both' : 'One car · C if B fails'}
          <br />B in {operation.traffic.travel[0]}s from A · C {operation.traffic.travel[1]}s later
        </footer>
      )}
      {operation.signal && (
        <footer>
          Final stop · {operation.signal.count} × {operation.signal.length}s on air
          <br />
          First burst after {operation.signal.delay}s · {operation.signal.gap}s gaps
        </footer>
      )}
      {operation.extractionSeconds && (
        <footer>
          {operation.extractionSeconds}s to extract after arming
          {operation.requireRaider && ' · Raiders only'}
        </footer>
      )}
      {operation.flightSeconds && (
        <footer>Aircraft arrives {operation.flightSeconds}s into final leg</footer>
      )}
      {operation.bypassBy && <footer>Finish A by {clock(operation.bypassBy)} to skip B</footer>}
    </div>
  )
}

export function FieldBrief({ plan, history }: { plan: Plan; history?: string }) {
  const { width, height } = playable(plan)
  return (
    <div className="fieldBrief">
      <strong>
        {width} × {height} m
      </strong>
      <span>{siteName(plan.mission)}</span>
      {history && <small>{history}</small>}
    </div>
  )
}

// Sample horizontal edges on the same slopes as the soldiers. Report outlines
// depend only on the disclosed 20 m cells, never a hidden soldier's exact fix.
function surveyPaths(b: Battle, intel: Intelligence) {
  const { bounds, terrain } = b
  const reports = patrolSurvey(b, intel)
  function edge(from: number, to: number, y: number) {
    const points = []
    const steps = Math.ceil(Math.abs(to - from))
    for (let i = 0; i <= steps; i++) {
      const x = from + ((to - from) * i) / steps
      points.push(x.toFixed(2) + ',' + projectedRow(terrain, { x, y }).toFixed(2))
    }
    return points.join(' ')
  }
  function outline({ left, right, top, bottom }: ReturnType<typeof deploymentStrip>) {
    return 'M' + edge(left, right, top) + ' ' + edge(right, left, bottom) + 'Z'
  }
  let grid = ''
  for (let x = bounds.left + 10; x < bounds.right; x += 10)
    grid += 'M' + x + ' ' + bounds.top + 'V' + bounds.bottom
  for (let y = bounds.top + 10; y < bounds.bottom; y += 10)
    grid += 'M' + edge(bounds.left, bounds.right, y)
  const areas =
    intel === 1
      ? reports.map(({ x, y }) => outline({ left: x - 10, right: x + 10, top: y - 10, bottom: y + 10 }))
      : []
  return { grid, strip: outline(deploymentStrip(b)), reports, areas }
}

export function DeploymentBoard({
  plan,
  rules = campaignRules,
  local,
  watch,
  finder,
  history,
  close,
  start,
}: {
  plan: Plan
  rules?: Rules
  local?: boolean
  watch?: boolean
  finder?: boolean
  history?: string
  close: () => void
  start: (plan: Plan) => void
}) {
  // Build the same signed operation the simulation will use, without
  // advancing its clock, consuming stores or recording a deployment.
  const [b] = useState(() => new Battle(plan, rules))
  const dialog = useRef<HTMLDialogElement>(null)
  const map = useRef<HTMLDivElement>(null)
  const { bounds, terrain } = b
  const zone = deploymentStrip(b)
  const squad = b.units.filter((u) => !u.side && !u.reserve && u.convoyIndex == null)
  const waiting = plan.team.length - squad.length
  const [selected, select] = useState(0)
  const [placed, place] = useState<(Point | undefined)[]>(() =>
    squad.map((_, i) => plan.field?.positions?.[i]),
  )
  const [error, report] = useState('')
  const [cursor, point] = useState<Point>()
  const [mapSize, measure] = useState({ width: 0, height: 0 })
  const [lens, zoom] = useState({ factor: 1, left: 0, top: 0 })
  const count = placed.filter(Boolean).length
  const ready = count === squad.length
  const intel = markedPositions(plan.mission, surveyIntel(plan, local, watch, finder))
  const { grid, strip, reports, areas } = useMemo(() => surveyPaths(b, intel), [b, intel])
  const mapFraction = (p: Point) => ({
    x: (p.x - bounds.left) / bounds.width,
    y: (projectedRow(terrain, p) - bounds.top) / bounds.height,
  })
  function project(p: Point) {
    const { x, y } = mapFraction(p)
    return { left: x * 100 + '%', top: y * 100 + '%' }
  }
  // Leave the diamond at the actual spawn. Only confirmed reports may
  // displace a label, or a shifted checkpoint could reveal a hidden patrol.
  function labelSide(p: Point) {
    if (intel !== 2 || !mapSize.width) return ''
    const nearby = reports
      .filter((q) => Math.abs(mapFraction(q).y - mapFraction(p).y) * mapSize.height < 24)
      .map((q) => ((q.x - p.x) * mapSize.width) / bounds.width)
    if (!nearby.some((x) => Math.abs(x) < 24)) return ''
    const gap = (offset: number) => Math.min(...nearby.map((x) => Math.abs(x - offset)))
    return gap(-36) > gap(36) ? ' westLabel' : ' eastLabel'
  }
  const others = placed.filter((p, i): p is Point => !!p && i !== selected)
  const issue = cursor && placementError(b, cursor, others)
  const current = squad[selected]
  const advice = ready ? 'Squad ready' : 'Place ' + last(current.s) + ' in the gold strip.'
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      measure({ width, height })
    })
    observer.observe(map.current!)
    return () => {
      observer.disconnect()
      el.close()
    }
  }, [])
  useEffect(() => {
    dialog.current
      ?.querySelector('.deploymentRoster [aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  // Keep the cursor and its outline in view without changing the zoom level.
  function reveal(p: Point) {
    const { width, height } = map.current!.parentElement!.getBoundingClientRect()
    const { x, y } = mapFraction(p)
    zoom(({ factor, left, top }) => {
      const pan = (origin: number, position: number, size: number) => {
        const margin = 18 / size
        const offset = position * factor
        return clamp(clamp(origin, margin - offset, 1 - margin - offset), 1 - factor, 0)
      }
      return { factor, left: pan(left, x, width), top: pan(top, y, height) }
    })
  }
  function magnify(multiplier: number, pointer?: Point) {
    const target = cursor ?? placed[selected]
    const focus = target && mapFraction(target)
    if (pointer) point(undefined)
    zoom((old) => {
      const x = pointer?.x ?? (focus ? clamp(old.left + focus.x * old.factor, 0, 1) : 0.15)
      const y = pointer?.y ?? (focus ? clamp(old.top + focus.y * old.factor, 0, 1) : 0.5)
      const factor = clamp(old.factor * multiplier, 1, 4)
      const anchor = (v: number, origin: number) =>
        clamp(v - ((v - origin) * factor) / old.factor, 1 - factor, 0)
      return { factor, left: anchor(x, old.left), top: anchor(y, old.top) }
    })
  }
  function choose(i: number, show = false) {
    select(i)
    report('')
    point(undefined)
    if (show && placed[i]) reveal(placed[i])
  }
  function position(e: MouseEvent) {
    const rect = map.current!.getBoundingClientRect()
    const x = Math.round((bounds.left + ((e.clientX - rect.left) * bounds.width) / rect.width) * 2) / 2
    const y = bounds.top + ((e.clientY - rect.top) * bounds.height) / rect.height
    const p = groundPoint(terrain, x, y, bounds)
    return { x, y: Math.round(p.y * 2) / 2 }
  }
  function assign(p: Point) {
    const problem = placementError(b, p, others)
    if (problem) {
      report(problem)
      return
    }
    const next = placed.slice()
    next[selected] = p
    place(next)
    const free = next.findIndex((v) => !v)
    choose(free < 0 ? selected : free)
  }
  function key(e: React.KeyboardEvent) {
    e.stopPropagation()
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault()
      report('Positions are temporary until you start the battle.')
      return
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const k = e.key
    if (/^[1-9]$/.test(k) && +k <= squad.length) choose(+k - 1, true)
    else if (k === '+' || k === '=') magnify(1.35)
    else if (k === '-') magnify(1 / 1.35)
    else if (k === '0') magnify(0)
    else if (k === 'Delete' || k === 'Backspace') {
      place(placed.map((p, i) => (i === selected ? undefined : p)))
      choose(selected)
    } else if (k.startsWith('Arrow')) {
      const d = e.shiftKey ? 4 : 1
      const p = cursor ?? placed[selected] ?? current
      const next = {
        x: clamp(p.x + (k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0), zone.left, zone.right),
        y: clamp(p.y + (k === 'ArrowUp' ? -d : k === 'ArrowDown' ? d : 0), zone.top, zone.bottom),
      }
      point(next)
      reveal(next)
      report('')
    } else if (k === 'Enter' && cursor && !(e.target instanceof HTMLButtonElement)) assign(cursor)
    else return
    e.preventDefault()
    dialog.current!.focus()
  }
  return createPortal(
    <dialog
      ref={dialog}
      className="deploymentBoard"
      aria-label="Squad deployment"
      onKeyDown={key}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="deploymentHead">
        <button onClick={close}>
          <ArrowLeft size={16} /> Back <kbd>Esc</kbd>
        </button>
        <h2>
          {places[b.map]} <span>/</span>{' '}
          {plan.mission.task ??
            (plan.adversary ? 'Playground' : plan.mission.defend ? 'Defense' : 'Capture')}
        </h2>
        <FieldBrief plan={plan} history={history} />
      </div>
      <div className="deploymentMap">
        <div className="surveyBar">
          <b>
            <Crosshair size={15} /> Starting positions
          </b>
          <span>Wheel to zoom</span>
          <button title="Zoom out [−]" onClick={() => magnify(1 / 1.35)}>
            <ZoomOut size={16} />
          </button>
          <button title="Fit field [0]" onClick={() => magnify(0)}>
            {Math.round(lens.factor * 100)}%
          </button>
          <button title="Zoom in [+]" onClick={() => magnify(1.35)}>
            <ZoomIn size={16} />
          </button>
        </div>
        <div className="surveyFrame">
          <div
            className="surveyWindow"
            onWheel={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              magnify(Math.exp(-e.deltaY * 0.0015), {
                x: (e.clientX - r.left) / r.width,
                y: (e.clientY - r.top) / r.height,
              })
            }}
          >
            <div
              className="surveyMap"
              ref={map}
              role="application"
              tabIndex={0}
              aria-label="Deployment map"
              style={{
                width: lens.factor * 100 + '%',
                height: lens.factor * 100 + '%',
                left: lens.left * 100 + '%',
                top: lens.top * 100 + '%',
              }}
              onMouseMove={(e) => {
                point(position(e))
                report('')
              }}
              onMouseLeave={() => point(undefined)}
              onClick={(e) => {
                const p = position(e)
                const i = placed.findIndex((v) => v && distance(v, p) < 1.6)
                if (i >= 0 && i !== selected) choose(i)
                else assign(p)
              }}
            >
              <Preview plan={b.plan} survey />
              <svg
                className="surveyGrid"
                viewBox={[bounds.left, bounds.top, bounds.width, bounds.height].join(' ')}
                preserveAspectRatio="none"
                aria-hidden
              >
                <defs>
                  <pattern id="surveyHatch" patternUnits="userSpaceOnUse" width="2" height="2">
                    <path d="M0 2L2 0" stroke="#ffd267" strokeWidth=".24" opacity=".35" />
                  </pattern>
                </defs>
                <path d={grid} fill="none" stroke="#eaecd4" opacity=".32" strokeWidth=".13" />
                <path
                  d={`M${bounds.left} ${bounds.top}h${bounds.width}v${bounds.height}h${-bounds.width}Z ${strip}`}
                  fillRule="evenodd"
                  fill="#001c19"
                  opacity=".22"
                />
                <path
                  d={strip}
                  fill="url(#surveyHatch)"
                  stroke="#ffdc81"
                  strokeWidth=".32"
                  strokeDasharray="1.5 .6"
                />
                {areas.map((area, i) => (
                  <path
                    key={i}
                    d={area}
                    fill="#ff513c42"
                    stroke="#ff9982"
                    strokeWidth=".3"
                    strokeDasharray="1 1"
                  />
                ))}
              </svg>
              {intel === 2 &&
                reports.map((p, i) => (
                  <i key={i} className="patrolFix" style={project(p)} aria-label="Patrol position" />
                ))}
              {!b.crew.length && !plan.elimination && (
                <span
                  className={'surveyGoal' + (plan.operation ? ' active' : '') + labelSide(b.center)}
                  style={project(b.center)}
                >
                  {b.war?.current.zone ?? 'A'}
                </span>
              )}
              {plan.operation?.stops.map(
                (p, i) =>
                  i > 0 && (
                    <span
                      key={i}
                      className={
                        'surveyGoal future' +
                        labelSide(p) +
                        (conditionalStop(plan.operation!, i) ? ' conditional' : '')
                      }
                      style={project(p)}
                      title={p.name}
                    >
                      {letters[i]}
                    </span>
                  ),
              )}
              {placed.map(
                (p, i) =>
                  p && (
                    <button
                      key={i}
                      className={'operatorFix' + (i === selected ? ' chosen' : '')}
                      style={project(p)}
                      aria-label={'Move ' + squad[i].s.name}
                      onFocus={(e) => {
                        if (e.currentTarget.matches(':focus-visible')) reveal(p)
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        choose(i)
                      }}
                    >
                      {i + 1}
                    </button>
                  ),
              )}
              {cursor && (
                <i className={'surveyCursor' + (issue ? ' invalid' : '')} style={project(cursor)} />
              )}
            </div>
          </div>
        </div>
        <div className="surveyStatus" role="status">
          <span className={error ? 'warning' : ''}>{error || advice}</span>
          <span>Arrows + Enter · Del removes</span>
        </div>
      </div>
      <div className="deploymentPanel">
        <div className="surveyBar">
          <b>
            <Users size={16} /> {plan.adversary ? 'Gold' : 'PMC'} squad
          </b>
          {count} / {squad.length} set
        </div>
        <div className="deploymentRoster">
          {squad.map(({ s, preparation }, i) => (
            <button key={s.id} aria-pressed={selected === i} onClick={() => choose(i, true)}>
              <kbd>{i + 1}</kbd>
              <span>
                {s.name}
                <small>
                  {[
                    weapons[s.gun].name,
                    i === 0 && 'Leader',
                    (s.medic || s.demolition) && soldierRole(s),
                    s.role && s.role !== 'Flexible' && s.role,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
                {preparation && (preparation.pace !== 'Normal' || preparation.fire !== 'Adaptive') && (
                  <small>
                    {[
                      preparation.pace !== 'Normal' && preparation.pace + ' pace',
                      preparation.fire !== 'Adaptive' && preparation.fire + ' fire',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                )}
              </span>
              {placed[i] ? <Check size={18} /> : <i />}
            </button>
          ))}
          {waiting > 0 && <small>{waiting} held in reserve</small>}
        </div>
        {plan.operation && <RouteBrief operation={plan.operation} />}
        <div className="deployActions">
          <button
            onClick={() => {
              place(fillPositions(b, placed))
              choose(selected)
              map.current?.focus({ preventScroll: true })
            }}
            disabled={ready}
          >
            Auto-fill
          </button>
          <button
            onClick={() => {
              place(squad.map(() => undefined))
              choose(0)
              map.current?.focus({ preventScroll: true })
            }}
            disabled={!count}
          >
            Clear all
          </button>
        </div>
        <div
          className="surveyIntel"
          title={
            [
              'A local source, Shortwave watch or direction finder locates patrols',
              'A patrol starts somewhere inside each square',
              'Reserves are not shown',
            ][intel]
          }
        >
          {intel > 0 && <i className={intel === 2 ? 'fix' : ''} />}
          <b>{['No patrol reports', 'Patrol areas', 'Patrol positions'][intel]}</b>
        </div>
        <button
          className="deployStart"
          disabled={!ready}
          onClick={() =>
            start({
              ...plan,
              field: { ...plan.field!, positions: placed.filter((p): p is Point => !!p) },
            })
          }
        >
          Start battle <ArrowRight size={19} />
        </button>
      </div>
    </dialog>,
    document.body,
  )
}
