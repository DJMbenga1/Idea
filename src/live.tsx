import { roleSuffix } from './combatRoles'
import { captureStep } from './playbackPose'
import { stations, cable } from './liaison'
import { accessBlocked, deadlineWarning, routeHint, routeProgress } from './routeBattle'
import { objectiveLabel, timedDefense } from './operations'
import { clearanceTeam, clearancePay } from './frontline'
import { composition, type Cut } from './director'
import { rescueCases, nextCase } from './rescue'
import { graphicEffects, traumaCues, injuryEffect, type TraumaCue } from './trauma'
import { Channel, PartnerCamera, type SecondFeed } from './paired'
import { pairedAngles, partnerFor, teammates } from './partners'
import type { Playback } from './tapes'
import { initialAngles, turn, sweep } from './orbit'
import { RouteMonitor } from './routeMonitor'
import { FlareControl, FlareAim } from './flareControl'
import { winds, crossing } from './weather'
import { floors, nextFloor, type Floor } from './floors'
import type { FlightReview, MapShot } from './ballistics'
import { originCall, activeCall } from './cooperation'
import {
  medicalStops,
  heldShot,
  duckBackEvent,
  underFireEvent,
  firingPeekEvent,
  crossingEvent,
  paceChange,
  perimeterEvent,
  careEvent,
  fieldEvent,
  occurred,
  weaponStop,
  terrainActor,
  terrainStop,
  type Stop,
} from './review'
import { useEffect, useState, useRef, type ReactNode } from 'react'
import {
  Pause,
  Play,
  ZoomIn,
  ZoomOut,
  Maximize,
  ArrowRight,
  Radio,
  Volume2,
  VolumeX,
  Crosshair as CrosshairIcon,
  Video,
  Clapperboard,
  Columns2,
  Droplets,
  ArrowLeft,
  Eye,
  UserRound,
  Users,
  Ear,
  ScanEye,
  Brain,
} from 'lucide-react'
import {
  scaleY,
  draw,
  collapseCamera,
  coverCamera,
  flightCamera,
  pick,
  screenY,
  type Camera,
} from './view'
import { Battle, skipSeconds, hz, type Unit, type Event, tick, resume } from './sim'
import { tunnelVision } from './human'
import { partnerName } from './cooperation'
import { cash, currentRules, weapons, clock, last, clamp, type RecordBattle, type Order } from './model'
import { Avatar, Modal, modes, explanation } from './ui'
import './live.css'

import { lostLimbText } from './body'
import { condition, injuryName } from './care'
import { woundSummary } from './wounds'
import { sightLabel } from './lasting'
import { useFigures } from './useFigures'
import { Inspector, StudyControls, type ReviewRequest } from './inspector'
import { lines } from './voice'
import { rescueTitle } from './lifeline'
import { TriagePanel } from './triagePanel'
import { needsAid, drillResult } from './triage'
import { TrackingShot, type ShotStyle, closeZoom as shotZoom } from './camera'
import { CinemaSlate, CinemaTimeline, PersonalReport, ReplaySoldier, RescueMonitor } from './cinema'
import { FieldRadio } from './fieldRadio'
import { sender, fieldLines } from './fieldNet'
import { BattleAudio } from './sound'

function FrontTracker({ b, enabled, toggle }: { b: Battle; enabled: boolean; toggle: () => void }) {
  const env = b.environment
  const front = env?.conditions.front
  if (!front || !env) return null
  const elapsed = b.time - front.start
  const progress = clamp(elapsed / crossing, 0, 1)
  const label =
    elapsed < 0
      ? 'in ' + Math.ceil(-elapsed) + 's'
      : progress === 1
        ? 'settled'
        : Math.floor(progress * 100) + '%'
  const readout = (
    <>
      <span>
        {env.conditions.weather} → {front.weather}
      </span>
      <b>{label}</b>
      <i style={{ width: progress * 100 + '%' }} />
    </>
  )
  if (env.wind === 'Calm' || progress === 1)
    return (
      <div className="frontTracker" role="status">
        {readout}
      </div>
    )
  return (
    <button
      className="frontTracker"
      aria-pressed={enabled}
      aria-keyshortcuts="W"
      title="Toggle the weather front marker [W]"
      aria-label="Weather front marker"
      onClick={(e) => {
        toggle()
        e.currentTarget.blur()
      }}
    >
      <kbd>W</kbd>
      {readout}
    </button>
  )
}

function fieldMessage(b: Battle, u: Unit) {
  if (u.drag?.rescue) {
    const duty = u.mind.team.duty
    const action = u.drag.linked ? 'Pulling ' + last(u.drag.patient.s) + ' to cover' : u.state
    return duty == null ? action : action + ' · Covered by ' + partnerName(b, b.signals[duty].from)
  }
  const { response, rally, steadied, momentum } = u.human
  if (rally) return 'Rallying ' + rally.name
  if (steadied && b.time - steadied.at < 4)
    return 'Steadied by ' + steadied.by + ' · recovery ' + steadied.saved.toFixed(1) + ' s sooner'
  if (response && b.time - response.at < 4) {
    if (response.kind === 'Broken') return 'Morale broke · ' + (u.mind.refuge?.title ?? 'Seeking cover')
    if (response.kind === 'Fleeing') return 'Fleeing after losing a friend'
    if (response.kind === 'Reckless attack') return 'Reckless attack after losing a friend'
    if (b.revision >= 39 && (response.kind === 'Panicking' || response.kind === 'Frozen'))
      return response.kind
  }
  if (momentum?.reckless && momentum.until - b.time > 11) return 'Overconfident · taking risks'
}

const finishTime = 1.55
function objectiveTitle(b: Battle) {
  if (b.crew.length) return rescueTitle(b)
  if (b.plan.triageDrill) return drillResult(b)
  const retreat = b.war?.closing
  if (retreat) {
    const name = b.plan.adversary ? (retreat.side ? 'Red' : 'Gold') : retreat.side ? 'Patrol' : 'PMC'
    return name + ' withdrawing · ' + Math.max(0, retreat.until - b.time).toFixed(1) + 's'
  }
  if (b.plan.elimination) return 'Elimination · active'
  if (b.plan.mission.task) return objectiveLabel(b)
  if (b.plan.mission.defend) return 'Defend A · 60s'
  const zone =
    b.war?.current.zone === 'B'
      ? b.center.y < 35
        ? 'B · North'
        : 'B · South'
      : b.map === 3
        ? 'Mill A'
        : 'Junction A'
  return zone + ' · Hold ' + b.captureSeconds + 's'
}

const playbackSpeeds = [0.25, 0.5, 1, 2, 4]

// Surveyed fields are wider than one useful view. Open on the squad and the
// ground it is working. Zooming out still shows the whole field.
function tacticalFrame(b: Battle): Camera {
  const squad = b.allies.filter((u) => !u.reserve && u.evacuatedAt == null)
  const points = [
    ...squad.map((u) => ({ x: u.x, y: screenY(b, u) })),
    { x: b.center.x, y: screenY(b, b.center) },
  ]
  const x = points.map((p) => p.x),
    y = points.map((p) => p.y)
  const left = Math.min(...x) - 14,
    right = Math.max(...x) + 18,
    top = Math.min(...y) - 10,
    bottom = Math.max(...y) + 9
  const zoom = Math.max(b.bounds.zoom, Math.min(1.3, 100 / (right - left), 50 / (bottom - top)))
  const across = Math.min(50 / zoom, b.bounds.width / 2),
    down = Math.min(25 / zoom, (b.bounds.height * scaleY) / 2)
  return {
    x: clamp((left + right) / 2, b.bounds.left + across, b.bounds.right - across),
    y: clamp((top + bottom) / 2, b.bounds.top * scaleY + down, b.bounds.bottom * scaleY - down),
    zoom,
  }
}

export function Live({
  record,
  replay,
  finish,
  save,
  controls,
  leave,
  moment,
  startSound,
  startPaused,
  tape,
}: {
  tape?: Playback
  startSound?: boolean
  startPaused?: boolean
  moment?: Event & {
    field?: boolean
    lesson?: boolean
    outlook?: boolean
    barracks?: boolean
    journal?: boolean
  }
  leave?: () => void
  record: RecordBattle
  replay: boolean
  finish: (b: Battle) => void
  save: (r: RecordBattle, closing?: boolean) => void
  controls?: (snapshot: () => RecordBattle, canExit: boolean) => ReactNode
}) {
  const [b, replaceBattle] = useState(() =>
    tape ? resume({ ...record, tick: tape.start }, false) : resume(record, replay && !moment),
  )
  const blackout = b.plan.mission.blackout
  const drill = !!b.plan.triageDrill
  const rescue = !!b.crew.length
  const exercise = drill || rescue
  const medical = b.revision >= 14
  const [triage, showTriage] = useState(exercise && !replay)
  const [autoPause, setAutoPause] = useState(false)
  const [speed, setSpeed] = useState(moment || tape?.angles ? 0.5 : 1),
    [stopped, pause] = useState(
      !!startPaused ||
        !!moment?.decision ||
        (!replay && (exercise || b.plan.rescueDrill || b.plan.perimeterDrill || record.tick > 0)),
    )
  const [aiming, aim] = useState(false)
  const paused = stopped || aiming
  const [confirm, ask] = useState(false),
    [focus, follow] = useState(() => b.units.find((u) => u.s.id === (tape?.subject ?? moment?.subject)))
  const [audio, sound] = useState<BattleAudio | undefined>(() =>
    startSound && !replay ? new BattleAudio() : undefined,
  )
  const [radioLog, tune] = useState(false)
  const [cinema, film] = useState(!!tape)
  const [personal, setPersonal] = useState(!!tape)
  const [style, setStyle] = useState<ShotStyle>(tape?.angles ? 'Orbit' : tape ? 'Auto' : 'Follow')
  const [scanTime, scan] = useState<number>()
  const scanning = scanTime != null
  const patient = useRef<number | undefined>(undefined)
  const impact = useRef<TraumaCue | undefined>(undefined)
  const lens = useRef(tape?.angles ? 1.18 : 1)
  const angles = useRef(tape?.angles ?? initialAngles())
  const [clean, hideControls] = useState(false)
  const second = useRef<SecondFeed>(null)
  const reverse = useRef(tape?.paired?.angles ?? initialAngles())
  const [companion, pairWith] = useState<number | undefined>(tape?.paired?.id)
  const [listenRight, monitor] = useState(false)
  function chooseCamera(v: ShotStyle) {
    scan(undefined)
    if (v !== 'Orbit') patient.current = undefined
    impact.current = undefined
    lens.current = 1
    setStyle(v)
    if (v === 'Orbit') angles.current = initialAngles()
    update()
  }
  function rotate(dx: number, dy: number) {
    if (style !== 'Orbit') chooseCamera('Orbit')
    angles.current = turn(angles.current, b.time, dx, dy)
    update()
  }
  const shot = useRef(new TrackingShot())
  const [director, auto] = useState(false)
  const [floor, setFloor] = useState<Floor>('Auto')
  const [gore, violence] = useState(graphicEffects)
  const [side, inspect] = useState<number>(focus?.side ?? 0)
  const lab = !!b.plan.adversary
  const reviewable = lab || replay
  // Highlight clips supply a start tick instead of the final frame.
  const recordedEnd = replay && !moment ? record.tick : undefined
  const canResolve = b.timed || !!recordedEnd
  // A live standoff may have no next event. Bound speculative searches without
  // inventing an outcome. Finished replays already have a known end frame.
  function searchEnd() {
    if (recordedEnd) return Math.max(b.tick, recordedEnd)
    return b.timed ? b.tick + b.remainingTicks : b.tick + skipSeconds * hz
  }
  const squadView = !reviewable && !!b.plan.field
  const [inspecting, openInspector] = useState(
    !moment?.field && reviewable && (replay || (!exercise && !b.plan.operation)),
  )
  const paired =
    cinema && focus && reviewable && companion != null
      ? teammates(b, focus).find((v) => v.s.id === companion)
      : undefined
  const available = cinema && focus && reviewable ? partnerFor(b, focus) : undefined
  const listening = paired && listenRight ? paired : focus
  const [selected, selectUnit] = useState(focus?.s.id ?? b.units[0].s.id)
  const [markFront, setMarkFront] = useState(false)
  const [perception, setPerception] = useState<boolean | 'hearing'>(false)
  const hearing = cinema ? personal : inspecting && perception === 'hearing'
  const subject = b.units.find((v) => v.s.id === selected) ?? b.units[0]
  const observer = (cinema ? personal : inspecting && perception) ? subject : undefined
  const [reviewPath, mark] = useState<{
    tick: number
    id: number
    index?: number
    contact?: number
    signal?: number
    playThrough?: number
    collapse?: number
    flight?: FlightReview
  }>()
  const flight =
    paused && inspecting && !observer && reviewPath?.id === selected && reviewPath.tick === b.tick
      ? reviewPath.flight
      : undefined
  const mapShot: MapShot = (index, seconds, layer) => {
    if (index == null) {
      reset()
      return
    }
    const shot = subject.shotLog[index]
    if (!shot) return
    if (flight?.shot === shot && seconds != null) {
      if (flight.closeUp) camera.current = flightCamera(shot)
      mark({ tick: b.tick, id: selected, flight: { shot, seconds, layer } })
      return
    }
    // Freeze the world at the last observed step of this flight. The slider
    // only moves a marker along that shot's recorded segments.
    const snapshot = seek(shot.endTick ?? b.tick)
    const saved = snapshot?.units.find((v) => v.s.id === selected)?.shotLog[index]
    if (!snapshot || !saved) return
    reset()
    setPerception(false)
    camera.current = flightCamera(saved)
    mark({
      tick: snapshot.tick,
      id: selected,
      flight: { shot: saved, seconds: seconds ?? saved.seconds, layer },
    })
  }
  const marked =
    observer && paused && reviewPath?.id === selected && reviewPath.tick === b.tick
      ? reviewPath.index
      : undefined
  const plotted =
    observer && paused && reviewPath?.id === selected && reviewPath.tick === b.tick
      ? reviewPath.contact
      : undefined
  const collapse =
    inspecting && !observer && reviewPath?.id === selected ? reviewPath.collapse : undefined
  const watchUntil =
    (observer || collapse != null) && reviewPath?.id === selected ? reviewPath.playThrough : undefined
  const signal =
    observer &&
    reviewPath?.id === selected &&
    ((paused && reviewPath.tick === b.tick) || watchUntil != null)
      ? reviewPath.signal
      : undefined
  const canSelectFloor =
    !cinema &&
    b.paths.stairs.length > 0 &&
    !flight &&
    collapse == null &&
    signal == null &&
    plotted == null &&
    !b.outcome
  const front = b.environment?.conditions.front
  const showTracker =
    !cinema && !!front && !b.outcome && !flight && collapse == null && signal == null && plotted == null
  const frontAvailable = showTracker && b.environment?.wind !== 'Calm' && b.time < front.start + crossing
  const displayFront = frontAvailable && markFront
  const showFlare =
    !paired && !b.outcome && !flight && collapse == null && signal == null && plotted == null
  function aimFlare() {
    if (replay || !b.canFlare || !showFlare) return
    aim(true)
  }
  const displayedFloor = canSelectFloor ? floor : 'Auto'
  function trace(id?: number, at = b.time, watch = false) {
    if (id == null) {
      reset()
      return
    }
    const tick = Math.round(at * hz)
    const snapshot = seek(tick)
    if (!snapshot) return
    const raw = snapshot.signals[id]
    if (!raw) return
    const root = originCall(snapshot, raw)
    id = root.id
    const call = activeCall(snapshot, root)
    // Rewinding a received call to before delivery opens the sender's view.
    const view =
      snapshot.units.find((v) => v.s.id === selected && v.mind.team.log.includes(root.id)) ??
      snapshot.units.find((v) => v.s.id === root.from)!
    if (view.s.id !== selected) selectUnit(view.s.id)
    showMap()
    const points = [
      call.origin,
      ...call.recipients.flatMap((r) => [
        r.position ?? snapshot.units.find((v) => v.s.id === r.to)!,
        ...(r.trail ?? []),
        ...(r.destination ? [r.destination.point] : []),
      ]),
    ]
    const x = points.map((p) => p.x),
      y = points.map((p) => screenY(snapshot, p))
    const left = Math.min(...x),
      right = Math.max(...x),
      top = Math.min(...y),
      bottom = Math.max(...y)
    camera.current = {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      zoom: Math.max(1, Math.min(5, 51 / (right - left + 4), 25 / (bottom - top + 4))),
    }
    const playThrough = watch
      ? Math.round(
          (root.kind === 'Request'
            ? root.sent + (root.task === 'Rescue' ? 11 : root.task === 'Aid' ? 9.5 : 7.5)
            : call.kind === 'Cover'
              ? call.until + 1.55
              : call.sent + 2) * hz,
        )
      : undefined
    mark({ tick, id: view.s.id, signal: id, playThrough })
    if (watch) {
      setSpeed(0.5)
      pause(false)
    }
  }
  const initialHighlight = useRef(moment?.signal)
  useEffect(() => {
    if (initialHighlight.current == null) return
    const id = initialHighlight.current
    initialHighlight.current = undefined
    trace(id, b.time, true)
  }, [])
  function plot(number: number) {
    if (plotted === number) {
      reset()
      return
    }
    const contact =
      subject.mind.contacts.find((c) => c.number === number) ??
      subject.mind.archive.find((c) => c.number === number)
    if (!contact) return
    pause(true)
    showMap()
    const points = contact.trail.slice(0, 5)
    const x = points.map((p) => p.x),
      y = points.map((p) => screenY(b, p))
    const left = Math.min(...x),
      right = Math.max(...x),
      top = Math.min(...y),
      bottom = Math.max(...y)
    camera.current = {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      zoom: Math.max(1, Math.min(5, 50 / (right - left + 6), 28 / (bottom - top + 6))),
    }
    mark({ tick: b.tick, id: selected, contact: number })
  }
  function showRoute(index: number) {
    const review = subject.mind.coverReview
    if (!review) return
    const tick = Math.round(review.at * hz)
    seek(tick)
    showMap()
    const points = [review.origin, ...review.choices.map((o) => o.point)]
    const xs = points.map((p) => p.x),
      ys = points.map((p) => screenY(b, p))
    const bounds = {
      x: (Math.min(...xs) + Math.max(...xs)) * 0.5,
      y: (Math.min(...ys) + Math.max(...ys)) * 0.5,
    }
    camera.current = {
      ...bounds,
      zoom: Math.min(
        4.6,
        37 / (Math.max(...ys) - Math.min(...ys) + 3),
        74 / (Math.max(...xs) - Math.min(...xs) + 3),
      ),
    }
    mark({ tick, id: subject.s.id, index })
  }
  // Keep the known end and personal event list available while rewound.
  const furthest = useRef(tape?.end ?? b)
  const { canvas: actors, figures, software } = useFigures()
  const tail = useRef(0)
  const opening = useRef(
    !b.plan.field &&
      !tape &&
      !exercise &&
      !b.plan.rescueDrill &&
      !b.plan.perimeterDrill &&
      !moment &&
      b.tick === 0,
  )
  const particles = useRef<HTMLCanvasElement>(null)
  const hud = useRef<HTMLCanvasElement>(null)
  const [, refresh] = useState(0)
  const overview = () =>
    b.plan.perimeterDrill
      ? { x: 22, y: 25, zoom: 2.8 }
      : b.plan.rescueDrill
        ? { x: 28, y: 16, zoom: 3.25 }
        : rescue && !b.plan.field
          ? { x: 21, y: 25, zoom: 2.35 }
          : drill
            ? { x: 16, y: 24.5, zoom: 4.5 }
            : b.plan.field?.ground
              ? tacticalFrame(b)
              : { x: 50, y: 25, zoom: b.bounds.zoom }
  const canvas = useRef<HTMLCanvasElement>(null),
    camera = useRef<Camera>(focus ? { x: 50, y: 25, zoom: 10.5 } : overview())
  const initial = useRef(record)
  const update = () => refresh((t) => t + 1)
  const snapshot = () => ({
    rules: b.rules,
    plan: b.plan,
    commands: b.orders.map((o) => ({ ...o })),
    tick: b.tick,
  })
  const checkpoint = (closing = false) => {
    if (!replay && !lab) save(snapshot(), closing)
  }
  function closeZoom() {
    const width = canvas.current?.clientWidth ?? 1100
    const height = canvas.current?.clientHeight ?? 700
    return shotZoom(width, height)
  }
  function pair(v: Unit) {
    reverse.current = pairedAngles(v, true)
    pairWith(v.s.id)
  }
  function togglePair() {
    scan(undefined)
    patient.current = undefined
    if (paired) {
      pairWith(undefined)
      monitor(false)
    } else if (focus && available) {
      if (style !== 'Orbit') angles.current = pairedAngles(focus)
      setStyle('Orbit')
      setPersonal(true)
      pair(available)
      monitor(false)
    }
  }
  function toggleCinema() {
    pairWith(undefined)
    monitor(false)
    hideControls(false)
    if (cinema) {
      film(false)
      camera.current.zoom = closeZoom()
      return
    }
    setPerception(false)
    reportMiss(undefined)
    lens.current = 1
    setStyle('Follow')
    shot.current = new TrackingShot()
    track(focus ?? subject)
    film(true)
  }
  // Only a recording or the sandbox can scan ahead. Never fork a live
  // campaign or reveal the other squad on either personal monitor.
  function nextRescue() {
    if (!reviewable || paired || personal || !cinema) return
    if (scanning) return scan(undefined)
    if (furthest.current.outcome) return showCase()
    pause(true)
    scan(0)
  }
  // Build chapters on a separate replay in short batches. Canceling,
  // changing feeds or finding no aid leaves the current frame untouched.
  useEffect(() => {
    if (!scanning) return
    if (!cinema || !reviewable || paired || personal || !paused) {
      scan(undefined)
      return
    }
    const record = initial.current
    const end = resume(record, true)
    const until = canResolve ? searchEnd() : furthest.current.tick + skipSeconds * hz
    let timer = 0
    function index() {
      const deadline = performance.now() + 14
      while (!end.outcome && end.tick < until && performance.now() < deadline) tick(end, record)
      if (!end.outcome && end.tick < until) {
        scan(Math.floor(end.time))
        timer = window.setTimeout(index, 0)
        return
      }
      furthest.current = end
      scan(undefined)
      showCase()
    }
    timer = window.setTimeout(index, 0)
    return () => window.clearTimeout(timer)
  }, [scanning, cinema, reviewable, paired, personal, paused, b])
  function showCase() {
    const cue = nextCase(furthest.current, b.time, patient.current)
    if (!cue) return
    const start = seek(Math.round((cue.time - 0.75) * hz))
    const unit = start?.units.find((v) => v.s.id === cue.patient)
    if (!unit) return
    track(unit)
    patient.current = cue.patient
    setPerception(false)
    setAutoPause(false)
    showTriage(false)
    setStyle('Orbit')
    angles.current = { yaw: 12 - (cue.heading * 180) / Math.PI, tilt: 42 }
    lens.current = 1
    shot.current = new TrackingShot()
    setSpeed(0.5)
    pause(false)
  }
  function nextImpact() {
    if (!reviewable || paired || personal || !cinema || !gore) return
    scan(undefined)
    const before = b.tick
    const end = furthest.current
    const last = impact.current
    const after = last && b.time >= last.time - 0.5 - 1e-6 ? Math.max(last.time, b.time) : b.time
    let cues = traumaCues(end)
    let next = cues.find((c) => c.time > after)
    if (!next && !end.outcome) {
      advance(end.tick - b.tick)
      const until = searchEnd()
      while (!b.outcome && b.tick < until) {
        advance(1)
        if (
          b.time > after &&
          b.units.some((u) => u.wounds.some((w) => w.time === b.time && injuryEffect(w)))
        )
          break
      }
      cues = traumaCues(b)
      next = cues.find((c) => c.time > after)
    }
    const cue = next ?? cues[0]
    if (!cue) {
      // Keep the completed index, but don't strand the viewer at the end
      // of a quiet recording.
      if (b.tick !== before) seek(before)
      return
    }
    replayTrauma(cue, true)
  }
  function replayTrauma(cue: TraumaCue, autoPlay = false) {
    if (!reviewable || paired || !gore) return
    const start = seek(Math.round((cue.time - 0.5) * hz))
    const unit = start?.units.find((u) => u.s.id === cue.id)
    if (!unit) return
    track(unit)
    setPerception(false)
    setPersonal(false)
    setAutoPause(false)
    setSpeed(autoPlay ? 0.5 : 0.25)
    if (autoPlay) pause(false)
    setStyle('Orbit')
    impact.current = cue
    lens.current = 1
    angles.current = {
      yaw: cue.limb
        ? (cue.limb.startsWith('left') ? 159 : 21) - (unit.face * 180) / Math.PI
        : 294 - (cue.angle * 180) / Math.PI,
      tilt: cue.effect === 'Open skull' ? 43 : cue.limb ? 35 : 26,
    }
    shot.current = new TrackingShot()
  }
  function replaySoldier() {
    if (!reviewable) return
    const id = (focus ?? subject).s.id
    const start = seek(0)
    if (!start) return
    const unit = start.units.find((v) => v.s.id === id)!
    setPerception(false)
    setAutoPause(false)
    showTriage(false)
    lens.current = 1
    shot.current = new TrackingShot()
    track(unit)
    film(true)
    setPersonal(true)
    hideControls(false)
    setStyle(paired ? 'Orbit' : 'Auto')
    pause(false)
  }
  function track(unit: Unit) {
    if (squadView && unit.side) return
    scan(undefined)
    patient.current = undefined
    impact.current = undefined
    setFloor('Auto')
    mark(undefined)
    opening.current = false
    auto(false)
    inspect(unit.side)
    selectUnit(unit.s.id)
    follow(unit)
    if (!cinema) camera.current.zoom = closeZoom()
    update()
  }
  function zoom(f: number) {
    opening.current = false
    const cam = camera.current
    auto(false)
    if (plotted != null || signal != null) mark(undefined)
    if (cinema) lens.current = clamp(lens.current * f, 0.33, 2.2)
    else cam.zoom = clamp(cam.zoom * f, b.bounds.zoom, 44)
    update()
  }
  function reset() {
    pairWith(undefined)
    monitor(false)
    setFloor('Auto')
    if (watchUntil != null) pause(true)
    opening.current = false
    auto(false)
    film(false)
    follow(undefined)
    mark(undefined)
    camera.current = overview()
    update()
  }
  function choose(unit: Unit) {
    setFloor('Auto')
    if (flight) reset()
    selectUnit(unit.s.id)
    inspect(unit.side)
    if (focus) track(unit)
    else if (opening.current || camera.current.zoom > overview().zoom + 0.01 || director) reset()
  }
  function showMap() {
    reset()
    setPerception(true)
  }
  function showHearing(listener = subject, now = b.time) {
    reset()
    setPerception('hearing')
    requestReview((previous) => ({ tab: 'Contacts', sequence: (previous?.sequence ?? 0) + 1 }))
    const cue = listener.mind.heard[0]
    const clue = cue && now - cue.time < 2.5 ? cue : listener
    camera.current = {
      x: (listener.x + clue.x) / 2,
      y: (screenY(b, listener) + screenY(b, clue)) / 2,
      zoom: Math.min(
        2.6,
        84 / (Math.abs(listener.x - clue.x) + 20),
        38 / (Math.abs(screenY(b, listener) - screenY(b, clue)) + 16),
      ),
    }
  }
  function openCare() {
    film(false)
    if (flight || collapse != null || plotted != null || signal != null) reset()
    openInspector(false)
    setPerception(false)
    if (!lab || drill) inspect(0)
    showTriage(true)
  }
  function prioritize(id: number | null) {
    if (replay || !b.prioritize(id)) return
    recordChange()
  }
  function recordChange() {
    scan(undefined)
    patient.current = undefined
    // An edited playground run forks here. Discard later decisions on the old timeline.
    if (lab) {
      initial.current = { ...initial.current, commands: b.orders.slice() }
      furthest.current = b
    }
    checkpoint()
    update()
  }
  // Backward jumps reconstruct the exact
  // simulation step, including each soldier's evidence and choices.
  function seek(to: number) {
    scan(undefined)
    if (!reviewable) return
    audio?.silence()
    reportMiss(undefined)
    if (flight || collapse != null || plotted != null || signal != null) reset()
    mark(undefined)
    pause(true)
    if (opening.current && !focus) reset()
    opening.current = false
    tail.current = 0
    const at = Math.max(0, to)
    if (at < b.tick) {
      const restored = resume({ ...initial.current, tick: at }, false)
      replaceBattle(restored)
      if (focus) follow(restored.units.find((v) => v.s.id === focus.s.id))
      return restored
    } else {
      advance(at - b.tick)
      update()
      return b
    }
  }
  const [miss, reportMiss] = useState<{ id: number; tick: number; stop: Stop }>()
  const [review, requestReview] = useState<ReviewRequest | undefined>(
    moment?.lesson || moment?.outlook
      ? { tab: 'People', sequence: 1 }
      : moment?.handover
        ? { tab: 'Team', sequence: 1 }
        : undefined,
  )
  function reviewCollapse(index: number, offset = 0, watch = false) {
    const event = b.collapses[index]
    if (!event) return
    const snapshot = seek(event.tick + Math.round(offset * hz))
    if (!snapshot) return
    const { shooter, shot } = event.source
    reset()
    inspect(snapshot.units.find((u) => u.s.id === shooter)!.side)
    selectUnit(shooter)
    setPerception(false)
    camera.current = collapseCamera(event)
    mark({
      tick: snapshot.tick,
      id: shooter,
      collapse: index,
      playThrough: watch ? event.tick + 2 * hz : undefined,
    })
    requestReview((prev) => ({
      tab: 'Shots',
      sequence: (prev?.sequence ?? 0) + 1,
      shot: { shooter, index: shot },
    }))
    if (watch && !snapshot.outcome) {
      setSpeed(0.5)
      pause(false)
    }
  }
  function reviewHit(shooter: Unit, index: number, layer?: number) {
    const id = shooter.s.id
    const c = layer == null ? undefined : shooter.shotLog[index].contacts[layer]
    if (c?.damage) {
      // Restore the step at which the piece broke. Later hits on the same
      // structure must not leak into the close-up or the list of breaches.
      const snapshot = seek(c.tick)
      const shot = snapshot?.units.find((u) => u.s.id === id)?.shotLog[index]
      if (!shot) return
      reset()
      setPerception(false)
      selectUnit(id)
      inspect(shooter.side)
      camera.current = coverCamera(c.damage)
      mark({ tick: c.tick, id, flight: { shot, seconds: c.seconds, layer, closeUp: true } })
    } else {
      pause(true)
      choose(shooter)
    }
    requestReview((previous) => ({
      tab: 'Shots',
      sequence: (previous?.sequence ?? 0) + 1,
      shot: { shooter: id, index, layer },
    }))
  }
  function reviewWeapon(id: number, at?: number) {
    const unit = b.units.find((v) => v.s.id === id)!
    if (at == null) {
      // An action clock can pause, so follow actual progress to completion.
      const until = searchEnd()
      while (!b.outcome && b.tick < until && !unit.down && (unit.jam || unit.reload)) advance(1)
    }
    const snapshot = seek(at ?? b.tick)
    if (!snapshot) return
    setPerception(false)
    track(snapshot.units.find((v) => v.s.id === id)!)
    requestReview((previous) => ({ tab: 'Shots', sequence: (previous?.sequence ?? 0) + 1, weapon: id }))
  }
  function next(stop: Stop) {
    const teamWide = stop === 'command'
    const global = teamWide || fieldEvent(stop)
    if (!reviewable || (!global && subject.down) || b.outcome) return
    if (flight) reset()
    audio?.silence()
    mark(undefined)
    tail.current = 0
    pause(true)
    opening.current = false
    const until = searchEnd()
    do {
      advance(1)
    } while (!b.outcome && b.tick < until && (global || !subject.down) && !occurred(b, subject, stop))
    const found = occurred(b, subject, stop)
    if (
      found &&
      (stop === 'reminder' ||
        stop === 'lesson' ||
        stop === 'bond' ||
        stop === 'interaction' ||
        stop === 'memory' ||
        stop === 'habit')
    ) {
      mark(undefined)
      requestReview((previous) => ({ tab: 'People', sequence: (previous?.sequence ?? 0) + 1 }))
    }
    if (found && (stop === 'held shot' || stop === 'pace change')) {
      const mover = (stop === 'held shot' ? heldShot(b) : paceChange(b))!
      const target =
        stop === 'held shot' ? mover.target! : b.units.find((v) => v.s.id === mover.mind.pace!.mate)!
      showMap()
      inspect(mover.side)
      selectUnit(mover.s.id)
      camera.current = {
        x: (mover.x + target.x) / 2,
        y: (screenY(b, mover) + screenY(b, target)) / 2,
        zoom: Math.min(
          3.2,
          84 / (Math.abs(mover.x - target.x) + 16),
          38 / (Math.abs(screenY(b, mover) - screenY(b, target)) + 12),
        ),
      }
      reportMiss(undefined)
      requestReview((previous) => ({ tab: 'Intent', sequence: (previous?.sequence ?? 0) + 1 }))
      return
    }
    if (
      found &&
      (stop === 'duck back' ||
        stop === 'under fire' ||
        stop === 'firing peek' ||
        stop === 'wait for fire' ||
        stop === 'cover lost')
    ) {
      const soldier = (
        stop === 'duck back'
          ? duckBackEvent(b)
          : stop === 'under fire'
            ? underFireEvent(b)
            : stop === 'firing peek'
              ? firingPeekEvent(b)
              : crossingEvent(b, stop)
      )!
      showMap()
      inspect(soldier.side)
      selectUnit(soldier.s.id)
      camera.current = { x: soldier.x, y: screenY(b, soldier), zoom: 3.7 }
      reportMiss(undefined)
      requestReview((previous) => ({ tab: 'Intent', sequence: (previous?.sequence ?? 0) + 1 }))
      return
    }
    if (found && stop === 'glance') {
      showMap()
      camera.current = { x: subject.x, y: screenY(b, subject), zoom: 3.7 }
      reportMiss(undefined)
      requestReview((previous) => ({ tab: 'Contacts', sequence: (previous?.sequence ?? 0) + 1 }))
      return
    }
    if (found && stop === 'perimeter') {
      const guard = perimeterEvent(b, subject.side)!
      reset()
      setPerception(false)
      selectUnit(guard.s.id)
      inspect(guard.side)
      camera.current = { x: b.center.x, y: screenY(b, b.center), zoom: 2.55 }
      reportMiss(undefined)
      requestReview((previous) => ({ tab: 'Intent', sequence: (previous?.sequence ?? 0) + 1 }))
      return
    }
    if (found && stop === 'flare') {
      reset()
      camera.current = { x: 50, y: 25, zoom: b.bounds.zoom }
      reportMiss(undefined)
      return
    }
    if (found && stop === 'weather change') {
      reset()
      if (perception === 'hearing') setPerception(true)
      setMarkFront(true)
      reportMiss(undefined)
      return
    }
    if (found && stop === 'sound') {
      reportMiss(undefined)
      showHearing()
      return
    }
    if (found && terrainStop(stop)) {
      reportMiss(undefined)
      setPerception(false)
      track(terrainActor(b, stop)!)
      return
    }
    if (found && (stop === 'reload' || stop === 'malfunction')) {
      reviewWeapon(weaponStop(b, stop)!.soldier, b.tick)
      return
    }
    if (found && stop === 'collapse') {
      reviewCollapse(b.collapses.findIndex((e) => e.tick === b.tick))
      return
    }
    if (found && stop === 'breach') {
      const broken = b.rubble.find((r) => r.tick === b.tick)!
      const actor = b.units.find((u) => u.s.id === broken.shooter)!
      if (broken.charge) track(actor)
      else reviewHit(actor, broken.shot, broken.contact)
      return
    }
    if (found && medicalStops.includes(stop)) {
      const v = careEvent(b, stop)!
      setPerception(false)
      if (v.evacuatedAt == null) {
        track(v.compression ?? v)
        // Frame the firing lane and the destination as the pull starts.
        if (stop === 'rescue') camera.current.zoom = 5
      } else {
        reset()
        selectUnit(v.s.id)
        inspect(v.side)
      }
    }
    if (found && !triage && (stop === 'reaction' || medicalStops.includes(stop))) {
      requestReview((previous) => ({ tab: 'Intent', sequence: (previous?.sequence ?? 0) + 1 }))
    }
    if (found && (teamWide || stop === 'rally' || stop === 'shot')) {
      if (teamWide) choose(b.commander(subject.side)!)
      requestReview((previous) => ({
        tab:
          stop === 'shot'
            ? 'Shots'
            : stop === 'rally' && subject.squad.lastRally !== b.time
              ? 'Intent'
              : 'Team',
        sequence: (previous?.sequence ?? 0) + 1,
      }))
    }
    reportMiss(found ? undefined : { id: selected, tick: b.tick, stop })
    if (found && ['radio', 'request', 'support', 'bound', 'assist', 'handoff'].includes(stop)) {
      const t = subject.mind.team
      const id = t.log.find((id) => {
        const c = b.signals[id]
        if (stop === 'handoff')
          return c.returnedFor != null && c.sent === b.time && c.from === subject.s.id
        if (stop === 'assist') return c.id === t.duty
        if (stop === 'request' && c.kind !== 'Request') return false
        if (stop === 'bound')
          return c.recipients.some(
            (r) => r.to === subject.s.id && r.arrived === b.time && r.result === 'Moving',
          )
        if (stop === 'support' && c.kind !== 'Cover') return false
        return (
          c.sent === b.time ||
          c.recipients.some((r) => r.to === subject.s.id && r.arrived === b.time) ||
          (stop === 'radio' &&
            (c.recalled === b.time ||
              c.recipients[0].replyAt === b.time ||
              c.recipients[0].closeHeard === b.time))
        )
      })
      if (id != null) {
        trace(id)
        return
      }
    }
    if (
      !(found && medicalStops.includes(stop)) &&
      !focus &&
      camera.current.zoom > overview().zoom + 0.01
    )
      reset()
    update()
  }
  function command(order: Order) {
    if (order === 'Withdraw') {
      ask(true)
      return
    }
    if (b.command(order)) {
      checkpoint()
      update()
    }
  }
  function advance(n: number, capture = false) {
    for (let i = 0; i < n && !b.outcome; i++) {
      if (capture && i === n - 1) captureStep(b, hz)
      tick(b, initial.current)
    }
    if (b.tick >= furthest.current.tick) furthest.current = b
  }
  function skip() {
    scan(undefined)
    if (flight || collapse != null || plotted != null || signal != null) reset()
    advance(searchEnd() - b.tick)
    if (!b.outcome) pause(true)
    checkpoint()
    update()
  }
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  useEffect(() => {
    const el = canvas.current!
    const right = paired ? el.parentElement?.querySelector<HTMLCanvasElement>('canvas.otherFeed') : null
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey) return
      e.preventDefault()
      zoom(Math.exp(-e.deltaY * 0.0015))
    }
    function down(e: PointerEvent) {
      if (e.button !== 0 || !e.isPrimary) return
      const feed = e.currentTarget as HTMLCanvasElement
      feed.setPointerCapture(e.pointerId)
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
    }
    function move(e: PointerEvent) {
      const p = drag.current
      if (!p || p.id !== e.pointerId) return
      const dx = e.clientX - p.x,
        dy = e.clientY - p.y
      if (!p.moved && Math.hypot(dx, dy) < 5) return
      drag.current = { id: p.id, x: e.clientX, y: e.clientY, moved: true }
      if (cinema && style === 'Orbit') {
        if (right && e.currentTarget === right) {
          reverse.current = turn(reverse.current, b.time, -dx * 0.44, dy * 0.22)
          update()
        } else rotate(-dx * 0.44, dy * 0.22)
        return
      }
      const cam = camera.current
      const scale = Math.min(el.clientWidth / 100, el.clientHeight / 50) * cam.zoom
      opening.current = false
      film(false)
      follow(undefined)
      auto(false)
      cam.x -= dx / scale
      cam.y -= dy / scale
    }
    function up(e: PointerEvent) {
      const p = drag.current
      if (!p || p.id !== e.pointerId) return
      drag.current = null
      if (!p.moved && e.type === 'pointerup') {
        if (paired) {
          monitor(e.currentTarget === right)
          return
        }
        const unit = pick(
          b,
          camera.current,
          el,
          e.clientX,
          e.clientY,
          observer,
          displayedFloor,
          focus ?? (inspecting ? subject : undefined),
          squadView,
        )
        if (unit) {
          if (inspecting && !focus && camera.current.zoom < 4) choose(unit)
          else track(unit)
        }
      }
    }
    function keydown(e: KeyboardEvent) {
      if (
        confirm ||
        aiming ||
        (b.outcome &&
          ![
            'c',
            'v',
            'r',
            '0',
            'escape',
            'h',
            'o',
            'q',
            'e',
            '+',
            '=',
            '-',
            ',',
            '.',
            'b',
            'x',
            'j',
            'k',
          ].includes(e.key.toLowerCase())) ||
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target instanceof HTMLElement && e.target.matches('input,select,textarea,[contenteditable]'))
      )
        return
      const key = e.key.toLowerCase()
      if (cinema && reviewable && key === 'k' && !personal && !paired) {
        if (!e.repeat) nextRescue()
      } else if (cinema && reviewable && key === 'j' && gore && !personal && !paired) {
        if (!e.repeat) nextImpact()
      } else if (cinema && reviewable && key === 'b') {
        if (!e.repeat) togglePair()
      } else if (paired && key === 'x') {
        if (!e.repeat) monitor((v) => !v)
      } else if (cinema && reviewable && (key === ',' || key === '.')) {
        if (!e.repeat) seek(b.tick + (key === '.' ? 1 : -1))
      } else if (cinema && (key === 'h' || (key === 'escape' && clean))) {
        if (!e.repeat) hideControls((v) => !v)
      } else if (cinema && (key === 'q' || key === 'e')) {
        if (paired && listenRight) {
          reverse.current = turn(reverse.current, b.time, key === 'q' ? -15 : 15, 0)
          update()
        } else rotate(key === 'q' ? -15 : 15, 0)
      } else if (cinema && key === 'o') {
        if (!e.repeat && paired && focus) {
          angles.current = pairedAngles(focus)
          reverse.current = pairedAngles(paired, true)
          lens.current = 1
          update()
        } else if (!e.repeat) chooseCamera('Orbit')
      } else if (key === 'c' || (cinema && e.key === 'Escape')) {
        if (!e.repeat) toggleCinema()
      } else if (!reviewable && !cinema && !triage && key === 'r' && b.fieldCalls.length) {
        if (!e.repeat) tune((v) => !v)
      } else if (reviewable && e.key.toLowerCase() === 'r') {
        if (!e.repeat) replaySoldier()
      } else if (cinema && !paired && e.key.toLowerCase() === 'v') {
        if (!e.repeat) setPersonal((v) => !v)
      } else if (showFlare && !replay && b.canFlare && e.key.toLowerCase() === 'l') {
        if (!e.repeat) aimFlare()
      } else if (frontAvailable && e.key.toLowerCase() === 'w') {
        if (!e.repeat) setMarkFront((v) => !v)
      } else if (!cinema && inspecting && b.revision >= 18 && e.key.toLowerCase() === 'h') {
        if (!e.repeat) hearing ? showMap() : showHearing()
      } else if (canSelectFloor && e.key.toLowerCase() === 'f') {
        if (!e.repeat) setFloor(nextFloor)
      } else if (medical && e.key.toLowerCase() === 't') {
        if (!e.repeat) {
          if (triage) showTriage(false)
          else openCare()
        }
      } else if (e.key === '+' || e.key === '=') zoom(1.55)
      else if (e.key === '-') zoom(1 / 1.55)
      else if (e.key === '0') reset()
      else if (/^[1-5]$/.test(e.key)) setSpeed(playbackSpeeds[Number(e.key) - 1])
      else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        if (!e.repeat) {
          if (flight || plotted != null || (signal != null && watchUntil == null)) reset()
          pause((v) => !v)
          checkpoint()
        }
      } else return
      e.preventDefault()
    }
    const feeds = right ? [el, right] : [el]
    for (const feed of feeds) {
      feed.addEventListener('wheel', wheel, { passive: false })
      feed.onpointerdown = down
      feed.onpointermove = move
      feed.onpointerup = up
      feed.onlostpointercapture = up
    }
    window.addEventListener('keydown', keydown)
    return () => {
      for (const feed of feeds) {
        feed.removeEventListener('wheel', wheel)
        feed.onpointerdown = feed.onpointermove = feed.onpointerup = feed.onlostpointercapture = null
      }
      window.removeEventListener('keydown', keydown)
    }
  }, [
    confirm,
    aiming,
    showFlare,
    b,
    canSelectFloor,
    frontAvailable,
    hearing,
    displayedFloor,
    subject,
    observer,
    inspecting,
    focus,
    cinema,
    style,
    paired,
    listenRight,
    available,
    scanning,
    clean,
    gore,
    personal,
    director,
    plotted,
    signal,
    watchUntil,
    flight,
    triage,
    collapse,
  ])
  useEffect(() => {
    let frame = 0,
      t = performance.now(),
      acc = 0,
      interpolating = false,
      lastUI = -1000,
      saved = b.tick
    const watched = inspecting ? subject : undefined
    let previousCut: Cut | undefined
    let lastFrame = -1
    let lastDraw = '',
      refreshAt = 0
    function loop(now: number) {
      if (!cinema) delete camera.current.orbit
      if (!paused && !confirm && !document.hidden && !b.outcome) {
        acc += Math.min(0.15, (now - t) / 1000) * speed * hz
        const n = Math.floor(acc)
        acc -= n
        const before = b.time
        const steps = watchUntil == null ? n : Math.min(n, watchUntil - b.tick)
        if (steps > 0) interpolating = speed <= 1
        if (autoPause && !flight && watchUntil == null) {
          for (let i = 0; i < steps && !b.outcome; i++) {
            advance(1, interpolating && i === steps - 1)
            if (b.units.some((u) => !u.side && u.fell === b.time && needsAid(u))) {
              pause(true)
              inspect(0)
              openCare()
              checkpoint()
              update()
              break
            }
          }
        } else advance(steps, interpolating)
        if (watchUntil != null && (b.tick >= watchUntil || b.outcome)) {
          pause(true)
          mark({ tick: b.tick, id: selected, signal, collapse })
        }
        if (audio && b.time > before) {
          const ear = paired && listenRight ? paired : observer
          audio.listen(
            b,
            paired && listenRight && second.current ? second.current.camera : camera.current,
            ear ?? focus,
          )
          audio.play(b, before, ear, hearing, gore)
        }
        if (b.tick - saved > 2 * hz || b.outcome) {
          checkpoint()
          saved = b.tick
          if (b.outcome) update()
        }
      }
      // Keep the last landing at playback speed. Showing the results bar
      // mid-fall would resize both lenses and jump the subject up the frame.
      if (b.outcome && !flight && !paused && !document.hidden && tail.current < finishTime) {
        tail.current = Math.min(finishTime, tail.current + speed * clamp((now - t) / 1000, 0, 0.15))
        if (tail.current === finishTime) update()
      }
      t = now
      if (now - lastUI > 95 && ((!paused && !b.outcome) || lastUI < 0)) {
        update()
        lastUI = now
      }
      const cam = camera.current
      if (opening.current) {
        // The first few seconds show the actual moving point soldier. Any
        // camera input takes over immediately, including while paused.
        const leader = b.leader ?? b.units[0]
        const t = clamp((b.time - 3) / 2.5, 0, 1)
        const weight = 1 - t * t * (3 - 2 * t)
        cam.zoom = 1 + (closeZoom() - 1) * weight
        cam.x = 50 + (leader.x + Math.cos(leader.face) * 0.42 - 50) * weight
        cam.y = 25 + (screenY(b, leader, 0.96) - 25) * weight
        if (!weight || b.outcome) {
          opening.current = false
          cam.x = 50
          cam.y = 25
          cam.zoom = 1
        }
      }
      if (director && !aiming && b.cut && (!squadView || !b.cut.subject.side)) {
        const frame = composition(b, b.cut)
        const mix = previousCut !== b.cut ? 1 : 1 - Math.exp(-12 * Math.max(0, b.time - lastFrame))
        cam.x += (frame.x - cam.x) * mix
        cam.y += (frame.y - cam.y) * mix
        cam.zoom += (frame.zoom - cam.zoom) * mix
        previousCut = b.cut
        lastFrame = b.time
      }
      // Show the interval between the last two completed ticks. Pausing,
      // stepping or seeking always displays the exact selected tick.
      const between = interpolating && !paused && !b.outcome && !confirm && !document.hidden
      const renderTime = b.time + tail.current - (between ? (1 - acc) / hz : 0)
      if (cinema && focus && canvas.current) {
        shot.current.frame(
          b,
          focus,
          renderTime,
          cam,
          lens.current * closeZoom() * 1.13,
          style,
          personal,
          {
            angles: angles.current,
            lens: lens.current,
            rescue: !paired && patient.current === focus.s.id,
            cue: gore && !paired ? impact.current : undefined,
          },
        )
      }
      if (canvas.current && particles.current && hud.current) {
        const id = [
          b.tick,
          renderTime,
          cam.x,
          cam.y,
          cam.zoom,
          cam.orbit?.sx,
          cam.orbit?.sy,
          cam.orbit?.rise,
          cam.orbit?.z,
          paired && reverse.current.yaw,
          paired && reverse.current.tilt,
          canvas.current.clientWidth,
          canvas.current.clientHeight,
        ].join('/')
        if (lastDraw !== id || director || now >= refreshAt) {
          draw(
            canvas.current,
            particles.current,
            hud.current,
            figures.current,
            b,
            aiming ? { x: 50, y: 25, zoom: b.bounds.zoom } : cam,
            gore,
            aiming ? undefined : focus,
            renderTime,
            watched,
            observer,
            marked,
            plotted,
            signal,
            flight,
            collapse == null ? undefined : b.collapses[collapse],
            triage ? (lab && !drill ? side : 0) : undefined,
            cinema,
            displayedFloor,
            hearing,
            displayFront,
            squadView,
          )
          if (paired)
            second.current?.paint(
              renderTime,
              lens.current * closeZoom() * 1.13,
              lens.current,
              reverse.current,
              gore,
            )
          lastDraw = id
          refreshAt = now + 650
        }
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    const store = () => checkpoint(true)
    window.addEventListener('pagehide', store)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pagehide', store)
    }
  }, [
    speed,
    paused,
    aiming,
    confirm,
    focus,
    cinema,
    style,
    paired,
    listenRight,
    audio,
    director,
    gore,
    software,
    displayFront,
    hearing,
    displayedFloor,
    b,
    subject,
    inspecting,
    triage,
    autoPause,
    side,
    observer,
    marked,
    plotted,
    signal,
    watchUntil,
    collapse,
    flight,
  ])
  useEffect(
    () => () => {
      audio?.ctx.close()
    },
    [audio],
  )
  useEffect(() => {
    audio?.silence()
  }, [audio, observer, hearing, listening])
  const transmission =
    !cinema && !inspecting && !aiming && !confirm && !observer ? b.fieldCalls.at(-1) : undefined
  // Suppress stale traffic during the two-second lead-in to a selected call.
  const call =
    transmission && (!moment?.field || transmission.tick >= Math.round(moment.time * hz))
      ? transmission
      : undefined
  useEffect(() => {
    if (audio) {
      // Let the closing call through after the battlefield falls silent.
      audio.bus.gain.setTargetAtTime(b.outcome ? 0 : audio.level, audio.ctx.currentTime, 0.045)
      if ((paused || confirm || b.outcome) && !(b.outcome && call)) audio.ctx.suspend()
      else audio.ctx.resume()
    }
  }, [audio, paused, confirm, b.outcome, call])
  const treatment = focus && (focus.aid ?? b.units.find((v) => v.aid?.patient === focus)?.aid)
  const done = b.outcome
  const finishing = done && !paused && !flight && tail.current < finishTime
  const terrainMoment =
    paused &&
    focus &&
    !observer &&
    b.events.findLast((e) => e.terrain && e.time === b.time && e.subject === focus.s.id)
  // Only the subject's own state belongs in a personal view.
  const moraleAlert =
    b.revision >= 38 &&
    !done &&
    !cinema &&
    !terrainMoment &&
    !flight &&
    !collapse &&
    b.units.find((v) => {
      if (v.down || v.reserve || (observer ? v !== observer : !lab && v.side)) return false
      return fieldMessage(b, v)
    })
  const cue = b.voices.at(-1)
  const speaker =
    cue && b.time - cue.time < 1.85 && !flight && !collapse && (!observer || observer.side === cue.side)
      ? b.units.find((v) => v.s.id === cue.id && v.side === cue.side)
      : undefined
  const active = (side: number) => b.units.filter((u) => u.side === side && !u.down && !u.reserve).length
  const warning = deadlineWarning(b)
  return (
    <div
      className={
        (reviewable ? 'live labLive' : 'live') +
        (cinema ? ' cinema' : '') +
        (paired ? ' paired' : '') +
        (cinema && clean && !aiming && !confirm && (!done || finishing) ? ' cleanFilm' : '')
      }
    >
      <div className="liveHead">
        {leave && (
          <button className="icon" aria-label="Edit setup" title="Edit setup" onClick={leave}>
            <ArrowLeft />
          </button>
        )}
        <div>
          <label className="gold">
            {replay
              ? 'Replay'
              : done
                ? 'Ended'
                : paused
                  ? 'Paused'
                  : lab
                    ? 'Playground'
                    : 'Live operation'}
          </label>
          <h3>
            {b.plan.mission.name}
            {!lab && (
              <span
                className="sponsor"
                title={cable(b.plan.mission)}
                style={{ color: stations[b.plan.mission.client].color }}
              >
                {' '}
                / {b.plan.mission.client}
              </span>
            )}
          </h3>
        </div>
        <div className="timer">
          {clock(b.time)} <small>{b.timed ? '/ ' + clock(b.duration) : 'elapsed'}</small>
        </div>
        <span className="spacer" />
        <button
          className={'icon ' + (gore ? 'red' : '')}
          aria-pressed={gore}
          aria-label="Blood and limb loss"
          title={
            'Graphic injuries · blood, dismemberment, exposed organs and burns · ' +
            (gore ? 'On' : 'Off')
          }
          onClick={() => {
            violence(!gore)
            try {
              localStorage.setItem('blackridge.gore', gore ? 'off' : 'on')
            } catch {}
          }}
        >
          <Droplets />
        </button>
        {!done && (
          <>
            <button
              className="icon"
              title={audio ? 'Mute' : 'Enable battle sound'}
              aria-label={audio ? 'Mute' : 'Enable battle sound'}
              onClick={() => sound(audio ? undefined : new BattleAudio())}
            >
              {audio ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              className="icon"
              aria-label={paused ? 'Play' : 'Pause'}
              onClick={(e) => {
                e.currentTarget.blur()
                if (flight || plotted != null || (signal != null && watchUntil == null)) reset()
                pause(!paused)
                checkpoint()
              }}
            >
              {paused ? <Play /> : <Pause />}
            </button>
            <div className="segments">
              {playbackSpeeds.map((v, i) => (
                <button
                  key={v}
                  aria-keyshortcuts={String(i + 1)}
                  title={v + '× playback [' + (i + 1) + ']'}
                  className={speed === v ? 'on' : ''}
                  onClick={(e) => {
                    setSpeed(v)
                    e.currentTarget.blur()
                  }}
                >
                  {v}×
                </button>
              ))}
            </div>
            <button
              className="secondary"
              onClick={skip}
              title={
                canResolve ? 'Resolve battle' : 'Advance up to one minute and pause if still fighting'
              }
            >
              {canResolve ? 'Resolve' : '+' + skipSeconds + 's'}
            </button>
          </>
        )}
        {controls?.(snapshot, !cinema && !aiming && !confirm)}
        {(done || replay) && (
          <button className="primary" onClick={() => finish(b)}>
            {tape
              ? 'Back to tapes'
              : moment?.barracks
                ? 'Back to barracks'
                : moment?.outlook
                  ? moment.journal
                    ? 'Back to journal'
                    : 'Back to outlook'
                  : moment?.lesson
                    ? 'Back to training'
                    : moment
                      ? 'Back to results'
                      : replay
                        ? 'Exit replay'
                        : lab
                          ? 'Results'
                          : 'View report'}{' '}
            <ArrowRight />
          </button>
        )}
      </div>
      <div className="arena">
        <div className={aiming ? 'viewport aiming' : 'viewport'}>
          {aiming && canvas.current && (
            <FlareAim
              canvas={canvas.current}
              b={b}
              close={(p) => {
                aim(false)
                if (p && b.launchFlare(p.x, p.y)) {
                  if (!cinema) {
                    reset()
                    camera.current = { x: 50, y: 25, zoom: b.bounds.zoom }
                  }
                  recordChange()
                }
              }}
            />
          )}
          <canvas className="feed" aria-label="Battlefield" ref={canvas} />
          <canvas key={software ? 'cpu' : 'gl'} className="feed actorLayer" ref={actors} aria-hidden />
          <canvas className="feed actorLayer" ref={particles} aria-hidden />
          <canvas className="actorLayer" ref={hud} aria-hidden />
          <div className="viewfinder" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
          {paired && focus && (
            <>
              <PartnerCamera ref={second} b={b} u={paired} />
              <Channel
                b={b}
                u={focus}
                other={paired}
                right={false}
                listening={!listenRight}
                change={(v) => {
                  track(v)
                  angles.current = pairedAngles(v)
                }}
                monitor={() => monitor(false)}
              />
              <Channel
                b={b}
                u={paired}
                other={focus}
                right
                listening={listenRight}
                change={pair}
                monitor={() => monitor(true)}
              />
            </>
          )}
          {cinema && focus && !paired && (
            <CinemaSlate
              b={b}
              focus={focus}
              track={track}
              replay={reviewable ? replaySoldier : undefined}
              rescue={reviewable && !personal ? nextRescue : undefined}
              scanTime={scanTime}
              noRescues={!!furthest.current.outcome && !rescueCases(furthest.current).length}
              impact={reviewable && !personal && gore ? nextImpact : undefined}
              empty={!!furthest.current.outcome && !traumaCues(furthest.current).length}
              style={style}
              personal={personal}
              toggle={() => setPersonal((v) => !v)}
              choose={chooseCamera}
              rotate={rotate}
              angles={angles.current}
              toggleSweep={() => {
                angles.current = sweep(angles.current, b.time)
                update()
              }}
            />
          )}
          <small
            className="renderMode"
            title={'Simulation v' + b.rules + (software ? ' · Software 3D' : ' · WebGL 3D')}
          >
            {director && b.cut && (!squadView || !b.cut.subject.side) && (
              <b className="gold">
                {b.cut.label} · {last(b.cut.subject.s)}
              </b>
            )}
            {blackout && (
              <b className="powerState" data-alert={b.time >= blackout.siren && b.time < blackout.cut}>
                {b.time < blackout.siren
                  ? 'Blackout pending'
                  : b.time < blackout.cut
                    ? 'Air warning · Lights out in ' + Math.ceil(blackout.cut - b.time) + 's'
                    : b.environment?.lights.length
                      ? 'Blackout · ' + blackout.circuit + ' on generator'
                      : 'Blackout · Mains off'}
              </b>
            )}
            {b.environment
              ? b.environment.conditions.light +
                ' · ' +
                (front && b.time >= front.start + crossing
                  ? front.weather
                  : front && b.time >= front.start
                    ? 'Changing'
                    : b.environment.conditions.weather) +
                ' · ' +
                winds[b.environment.wind].label
              : b.rules !== currentRules && 'Legacy rules'}
          </small>
          {cinema && focus && !paired && !personal && reviewable && patient.current === focus.s.id && (
            <RescueMonitor b={b} end={furthest.current} u={focus} seek={seek} />
          )}
          {cinema && focus && !paired && personal && <PersonalReport b={b} u={focus} />}
          {showTracker && !terrainMoment && !moraleAlert && (
            <FrontTracker b={b} enabled={displayFront} toggle={() => setMarkFront((v) => !v)} />
          )}
          {cinema && personal && !paired && focus && reviewable && (
            <RouteMonitor key={focus.s.id} b={b} u={focus} seek={seek} />
          )}
          {moraleAlert && (
            <div className="terrainMoment moraleAlert" role="status">
              {b.name(moraleAlert)} · {fieldMessage(b, moraleAlert)}
            </div>
          )}
          {terrainMoment && (
            <div className="terrainMoment" role="status">
              {terrainMoment.text}
            </div>
          )}
          {call && (
            <FieldRadio
              key={call.tick + call.cue}
              call={call}
              plan={b.plan}
              ctx={audio?.ctx}
              recent={b.tick - call.tick < 4.5 * hz}
            />
          )}
          {speaker && cue && (
            <div className="battleCaption">
              <b className={speaker.side ? 'red' : 'gold'}>{last(speaker.s)}</b> {lines[cue.line]}
            </div>
          )}
          {!cinema && inspecting && (
            <div className="fieldMode">
              <button
                aria-pressed={!perception}
                onClick={() => {
                  if (flight || collapse != null || plotted != null || signal != null) reset()
                  setPerception(false)
                }}
              >
                <Eye size={14} />
                All units
              </button>
              <button
                aria-pressed={perception === true}
                onClick={showMap}
                title="Show the selected soldier’s field of view, contacts and route"
              >
                <ScanEye size={14} />
                Perception
              </button>
              {b.revision >= 18 && (
                <button
                  aria-pressed={hearing}
                  aria-keyshortcuts="H"
                  aria-label="Hearing"
                  title="Map the selected soldier’s footstep range [H]"
                  onClick={() => showHearing()}
                >
                  <Ear size={14} /> Hearing <kbd>H</kbd>
                </button>
              )}
            </div>
          )}
          {collapse != null && (
            <button className="endPlot" onClick={reset}>
              <CrosshairIcon size={13} /> Close collapse view
            </button>
          )}
          {flight && (
            <button className="endPlot" onClick={reset}>
              <CrosshairIcon size={13} /> Close shot map
            </button>
          )}
          {signal != null && (
            <button className="endPlot" onClick={reset}>
              <Radio size={13} />
              {watchUntil != null ? 'End replay' : 'Close radio map'}
            </button>
          )}
          {plotted != null && (
            <button className="endPlot" onClick={reset}>
              #{String(plotted).padStart(2, '0')} · Close evidence map
            </button>
          )}
          {inspecting && miss?.id === selected && miss.tick === b.tick && (
            <div className="missedStop" role="status">
              {!b.outcome && (!subject.down || fieldEvent(miss.stop) || miss.stop === 'command') ? (
                'No ' + miss.stop + ' found · Search again to continue'
              ) : fieldEvent(miss.stop) ? (
                'No later ' + miss.stop + ' · Battle ended'
              ) : (
                <>
                  No later {miss.stop} for{' '}
                  {miss.stop === 'command' ? (subject.side ? 'Red' : 'Gold') : last(subject.s)} ·{' '}
                  {subject.down && miss.stop !== 'command' ? 'Soldier down' : 'Battle ended'}
                </>
              )}
            </div>
          )}
          {!cinema && focus && !inspecting && !triage && (
            <div className="focusCard">
              <div className="profile">
                <Avatar s={focus.s} />
                <div>
                  <b className={focus.side ? 'red' : 'gold'}>{focus.s.name}</b>
                  <small>
                    {weapons[focus.s.gun].name}
                    {roleSuffix(b, focus)} · {focus.trait} · {focus.down ? focus.state : focus.stance}
                    {focus.preparation && (
                      <span>
                        {' '}
                        · {focus.preparation.pace} pace · {focus.preparation.fire} fire
                      </span>
                    )}
                  </small>
                </div>
              </div>
              <div className="telemetry">
                <span>Blood {Math.round(focus.blood)}%</span>
                <span>Stress {Math.round(focus.stress)}%</span>
                <span>Pain {focus.dead ? '—' : Math.round(focus.pain) + '%'}</span>
                <span>Alertness {focus.dead ? 0 : Math.round(focus.conscious)}%</span>
              </div>
              {b.revision >= 12 && !focus.dead && (
                <>
                  <div className="telemetry">
                    <span>Shock {Math.round(focus.human.shock)}%</span>
                    <span>Fear {Math.round(focus.human.fear)}%</span>
                    <span>Adrenaline {Math.round(focus.human.adrenaline)}%</span>
                    <span>Exhaustion {Math.round(focus.human.exhaustion)}%</span>
                  </div>
                  {!focus.down && (focus.human.response || tunnelVision(focus) > 0) && (
                    <small className="gold">
                      {[focus.human.response?.kind, tunnelVision(focus) > 0 ? 'Tunnel vision' : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  )}
                </>
              )}
              {!focus.down && (
                <small>
                  {focus.state} ·{' '}
                  {focus.source
                    ? focus.source + ' contact · ' + (b.time - focus.memoryTime).toFixed(1) + ' s ago'
                    : 'Searching'}
                  {focus === b.commander(focus.side) ? ' · Leader' : ''}
                </small>
              )}
              {focus.wounds.length > 0 && (
                <div className="careReadout">
                  <b className={focus.dead || focus.bleeding > 0.05 ? 'red' : 'green'}>
                    {condition(focus)}
                  </b>
                  <span>
                    {focus.lost
                      ? 'Lost ' + lostLimbText(focus)
                      : b.revision >= 58
                        ? focus.wounds.map(woundSummary).join(' · ')
                        : [...new Set(focus.wounds.map(injuryName))].join(' · ')}
                  </span>
                </div>
              )}
              {treatment && (
                <div className="aidProgress">
                  <small>{treatment.started ? 'Applying dressing' : 'Moving to casualty'}</small>
                  <div className="meter">
                    <i style={{ width: (100 * treatment.elapsed) / treatment.duration + '%' }} />
                  </div>
                </div>
              )}
            </div>
          )}
          {canSelectFloor && (
            <div className="floorSwitch" role="group" aria-label="Building floor" aria-keyshortcuts="F">
              <span>
                Floor <kbd>F</kbd>
              </span>
              {floors.map((mode) => (
                <button
                  key={mode}
                  aria-pressed={floor === mode}
                  title={
                    mode === 'Auto'
                      ? 'Follow the selected soldier’s floor [F]'
                      : mode === 'Ground'
                        ? 'Show ground floors [F]'
                        : 'Show upper floors [F]'
                  }
                  onClick={(e) => {
                    setFloor(mode)
                    e.currentTarget.blur()
                  }}
                >
                  {mode}
                </button>
              ))}
            </div>
          )}
          {cinema && clean && (
            <button className="restoreFilm" onClick={() => hideControls(false)}>
              Show controls <kbd>H</kbd>
            </button>
          )}
          <div className="zoom">
            {(paired || available) && (
              <button
                className="icon director pairButton"
                aria-label="Paired view"
                aria-keyshortcuts="B"
                aria-pressed={!!paired}
                title="Follow two squadmates on one recording [B]"
                onClick={(e) => {
                  e.currentTarget.blur()
                  togglePair()
                }}
              >
                <Columns2 />
                {paired ? 'Single view' : 'Paired view'}
                <kbd>B</kbd>
              </button>
            )}
            {paired && (
              <button
                className="icon director"
                aria-label="Switch monitor"
                aria-keyshortcuts="X"
                title="Switch battle audio between soldiers"
                onClick={(e) => {
                  e.currentTarget.blur()
                  monitor((v) => !v)
                }}
              >
                <Ear />
                Audio {listenRight ? 'B' : 'A'}
                <kbd>X</kbd>
              </button>
            )}
            {cinema && (
              <button
                className="icon director"
                aria-keyshortcuts="H"
                title="Hide controls · H or Esc to restore"
                onClick={(e) => {
                  e.currentTarget.blur()
                  hideControls(true)
                }}
              >
                Clean view <kbd>H</kbd>
              </button>
            )}
            <button
              className={'icon director ' + (cinema ? 'gold' : '')}
              aria-pressed={cinema}
              aria-keyshortcuts="C"
              title="Cinematic soldier camera [C]"
              onClick={(e) => {
                e.currentTarget.blur()
                toggleCinema()
              }}
            >
              <Clapperboard />
              Cinema <kbd>C</kbd>
            </button>
            <button
              className={'icon director singleControl ' + (focus && !cinema ? 'gold' : '')}
              aria-pressed={!!focus && !cinema}
              title="Follow a soldier up close"
              onClick={() => {
                film(false)
                camera.current.zoom = closeZoom()
                const soldier =
                  focus ??
                  (inspecting ? subject : undefined) ??
                  b.units.find((u) => u.side === side && !u.reserve && !u.down) ??
                  b.leader ??
                  b.units[0]
                track(soldier)
              }}
            >
              <UserRound />
              Soldier
            </button>
            <button
              className={'icon director singleControl ' + (director ? 'gold' : '')}
              aria-pressed={director}
              aria-label="Director camera"
              title="Follow key events"
              onClick={() => {
                if (director) reset()
                else {
                  opening.current = false
                  film(false)
                  follow(undefined)
                  setPerception(false)
                  setFloor('Auto')
                  auto(true)
                }
              }}
            >
              <Video />
              Director
            </button>
            <button className="icon" aria-label="Zoom in" title="Zoom in [+]" onClick={() => zoom(1.55)}>
              <ZoomIn />
            </button>
            <button
              className="icon"
              aria-label="Zoom out"
              title="Zoom out [−]"
              onClick={() => zoom(1 / 1.55)}
            >
              <ZoomOut />
            </button>
            <button
              className="icon director overview"
              aria-label="Reset camera"
              title="Whole battlefield [0]"
              aria-keyshortcuts="0"
              onClick={reset}
            >
              <Maximize />
              <span>Map</span>
            </button>
            {paired && <span className="pairKeys">Drag to turn · Q / E rotate · O reset</span>}
            {showFlare && <FlareControl b={b} replay={replay} aim={aimFlare} />}
          </div>
          {done && !flight && (
            <div className="outcome">
              <h2>
                {rescue ? rescueTitle(b) : drill ? drillResult(b) : lab ? b.playgroundResult : done}
              </h2>
              {reviewable && !cinema && <ReplaySoldier start={replaySoldier} />}
              <button className="primary" onClick={() => finish(b)}>
                {moment?.barracks
                  ? 'Back to barracks'
                  : moment?.outlook
                    ? moment.journal
                      ? 'Back to journal'
                      : 'Back to outlook'
                    : moment?.lesson
                      ? 'Back to training'
                      : moment
                        ? 'Back to results'
                        : replay
                          ? 'Exit replay'
                          : lab
                            ? 'Battle summary'
                            : 'After-action report'}{' '}
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
        <div className={reviewable || medical ? 'labRail' : 'campaignRail'}>
          {(reviewable || medical) && (
            <div className={medical ? 'railTabs withCare' : 'railTabs'}>
              <button
                aria-pressed={!inspecting && !triage}
                onClick={() => {
                  if (flight || collapse != null || plotted != null || signal != null) reset()
                  showTriage(false)
                  openInspector(false)
                  setPerception(false)
                }}
              >
                <Users size={15} />
                Roster
              </button>
              {medical && (
                <button
                  aria-pressed={triage}
                  aria-keyshortcuts="T"
                  className={b.allies.some(needsAid) ? 'alert' : ''}
                  title="Triage [T]"
                  onClick={(e) => {
                    e.currentTarget.blur()
                    openCare()
                  }}
                >
                  Triage {b.allies.filter(needsAid).length || '[T]'}
                </button>
              )}
              {reviewable && (
                <button
                  aria-pressed={inspecting}
                  onClick={() => {
                    showTriage(false)
                    openInspector(true)
                    if (focus) selectUnit(focus.s.id)
                  }}
                >
                  <Brain size={16} />
                  Inspector
                </button>
              )}
            </div>
          )}
          {triage ? (
            <TriagePanel
              b={b}
              side={lab && !drill ? side : 0}
              switchTeam={inspect}
              prioritize={replay ? undefined : prioritize}
              divert={
                replay
                  ? undefined
                  : (route) => {
                      if (b.divert(route)) recordChange()
                    }
              }
              track={track}
              autoPause={autoPause}
              setAutoPause={setAutoPause}
            />
          ) : inspecting ? (
            <Inspector
              reviewSound={(tick) => {
                const snapshot = seek(tick)
                const listener = snapshot?.units.find((v) => v.s.id === selected)
                if (listener && snapshot) showHearing(listener, snapshot.time)
              }}
              reviewCollapse={reviewCollapse}
              collapse={collapse}
              reviewHit={reviewHit}
              reviewWeapon={reviewWeapon}
              mapShot={mapShot}
              flight={flight}
              followRound={(shot) => {
                const until = searchEnd()
                while (!b.outcome && b.tick < until && shot.endTick == null) advance(1)
                seek(b.tick)
              }}
              review={review}
              b={b}
              u={subject}
              choose={choose}
              seek={seek}
              perception={!!perception}
              showMap={showMap}
              marked={marked}
              plotted={plotted}
              plot={plot}
              showRoute={showRoute}
              signal={signal}
              trace={trace}
            />
          ) : (
            <div className="intel">
              <section className="capture">
                <label>{objectiveTitle(b)}</label>
                {b.plan.operation && !b.war?.closing && (
                  <>
                    <small className="routeHint">{routeHint(b)}</small>
                    {warning ? (
                      <small className="routeHint warning">{warning}</small>
                    ) : (
                      accessBlocked(b) && (
                        <small className="routeHint">Blocked · Get within a 9 m walk</small>
                      )
                    )}
                  </>
                )}
                {!exercise &&
                  b.progress.map((n, i) =>
                    b.plan.elimination ? (
                      <div key={i} className={i ? 'red' : 'gold'}>
                        <span>{i ? 'Red' : 'Gold'}</span>
                        <span className="meter">
                          <i
                            style={{
                              width:
                                (active(i) * 100) / b.units.filter((u) => u.side === i).length + '%',
                            }}
                          />
                        </span>
                        {active(i)}
                      </div>
                    ) : (b.plan.mission.task
                        ? !b.plan.operation && timedDefense(b.plan.mission.task)
                        : b.plan.mission.defend) && !i ? (
                      <div key={0} className="gold">
                        <span>Hold</span>
                        <span className="meter">
                          <i style={{ width: (100 * b.time) / b.duration + '%' }} />
                        </span>
                        {Math.ceil(b.duration - b.time)}s
                      </div>
                    ) : (
                      <div key={i} className={i ? 'red' : 'gold'}>
                        <span>{lab ? (i ? 'Red' : 'Gold') : i ? b.plan.mission.enemy : 'PMC'}</span>
                        <span className="meter">
                          <i style={{ width: (100 * n) / b.captureSeconds + '%' }} />
                        </span>
                        {b.plan.operation
                          ? routeProgress(b, i)
                          : i === 0 && b.plan.mission.task === 'Evacuation'
                            ? (Math.min(b.captureSeconds, n) * 2).toFixed(1)
                            : Math.min(b.captureSeconds, n).toFixed(1)}
                        s
                      </div>
                    ),
                  )}
                {b.plan.mission.front?.closedThrough && (
                  <div className="gold">
                    Road +{cash(clearancePay)} · {clearanceTeam(b) ? 'Win to clear' : 'Enter zone'}
                  </div>
                )}
              </section>
              <section className="squad">
                <div className="teamTabs">
                  <button onClick={() => inspect(0)} className={side === 0 ? 'gold' : ''}>
                    {lab ? 'Gold' : 'PMC'} · {active(0)}
                  </button>
                  {!drill && !squadView && (
                    <button onClick={() => inspect(1)} className={side === 1 ? 'red' : ''}>
                      {lab ? 'Red' : b.plan.mission.enemy} · {active(1)}
                    </button>
                  )}
                </div>
                {b.units
                  .filter((u) => u.side === side)
                  .map((u) => (
                    <button
                      disabled={u.reserve}
                      title={
                        u.reserve ? 'In reserve' : focus === u ? 'Stop following' : 'Follow ' + last(u.s)
                      }
                      key={u.s.id}
                      onClick={() => {
                        if (focus === u) reset()
                        else track(u)
                      }}
                      className={'row ' + (u === focus ? 'watch' : '')}
                    >
                      <Avatar s={u.s} />
                      <div className="name">
                        <b>
                          {last(u.s)}
                          {roleSuffix(b, u)}
                        </b>
                        <small className={u.down ? 'red' : ''}>
                          {u.state}
                          {u.reserve &&
                            !u.side &&
                            b.plan.reserveTrigger &&
                            ' · ' + b.plan.reserveTrigger}
                          {u.lost
                            ? ' · Lost ' + lostLimbText(u)
                            : sightLabel(u)
                              ? ' · ' + sightLabel(u)
                              : u.wounds.length && !u.dead
                                ? ' · ' + injuryName(u.wounds.at(-1)!)
                                : ''}
                        </small>
                      </div>
                      <span className="spacer" />
                      {!u.down && (
                        <div className="ammo">
                          {u.mag} / {u.ammo}
                          {Math.round(u.stress) > 0 && <small>Stress {Math.round(u.stress)}%</small>}
                        </div>
                      )}
                    </button>
                  ))}
              </section>
              <section className="events">
                {!reviewable && !!b.fieldCalls.length ? (
                  <header className="fieldLogSwitch">
                    <button aria-pressed={!radioLog} onClick={() => tune(false)}>
                      Field log
                    </button>
                    <button aria-pressed={radioLog} onClick={() => tune(true)}>
                      Radio [R]
                    </button>
                  </header>
                ) : (
                  <label>Field log</label>
                )}
                {radioLog
                  ? b.fieldCalls
                      .slice()
                      .reverse()
                      .map((c, i) => (
                        <div key={i} className="netLine">
                          <time>{clock(c.tick / hz)}</time>
                          <span>
                            <b>
                              {sender(b.plan.mission, c, b.plan.team)} {c.detail && ' · ' + c.detail}
                            </b>
                            {fieldLines[c.cue][1]}
                          </span>
                        </div>
                      ))
                  : b.events
                      .slice()
                      .reverse()
                      .map((e, i) => (
                        <div key={i}>
                          <time>{clock(e.time)}</time>
                          <span className={e.tone === 'bad' ? 'red' : e.tone === 'good' ? 'green' : ''}>
                            {e.text}
                          </span>
                        </div>
                      ))}
              </section>
            </div>
          )}
        </div>
      </div>
      <div className="orders">
        {moment ? (
          <div className="radio">
            <Video size={16} />
            <span className="gold">{clock(moment.time)}</span>
            <span>{moment.text}</span>
          </div>
        ) : lab ? (
          <div className="radio">
            <CrosshairIcon size={18} />
            {rescue ? (
              <span>
                {b.plan.mission.name} · {b.pickup} pickup
              </span>
            ) : drill ? (
              <span>Evacuate both casualties · 60s</span>
            ) : (
              <>
                <span>Seed {b.plan.mission.seed}</span>
                <span className="gold">Gold · {b.order}</span>
                <span className="red">Red · {b.plan.adversary?.start}</span>
              </>
            )}
          </div>
        ) : (
          <div className="radio">
            <Radio size={19} />
            <span>
              {b.pending
                ? b.pending.order + ' · ' + ((b.pending.due - b.tick) / hz).toFixed(1) + 's'
                : (b.leader ? last(b.leader.s) : 'Team') + ' · ' + b.order}
            </span>
          </div>
        )}
        <span className="spacer" />
        {cinema && reviewable && (
          <CinemaTimeline
            b={b}
            end={furthest.current}
            reviewTrauma={gore && !paired && !personal ? replayTrauma : undefined}
            personal={personal}
            focus={subject}
            partner={paired}
            recordedEnd={recordedEnd}
            seek={seek}
            restart={() => {
              seek(0)
              pause(false)
            }}
          />
        )}
        {!cinema && (inspecting || (triage && reviewable)) && (
          <StudyControls
            key={triage ? 'triage' : 'inspector'}
            medical={triage}
            b={b}
            u={subject}
            seek={seek}
            next={next}
            hasFlare={
              !!b.environment?.flare || initial.current.commands.some((c) => c.order === 'Flare')
            }
            furthest={furthest.current.tick}
          />
        )}
        {!done && !replay && !lab && (
          <>
            {[...modes, 'Reinforce', 'Withdraw'].map((o) => {
              const order = o as Order
              if (order === 'Reinforce' && !b.allies.some((u) => u.reserve)) return null
              return (
                <button
                  key={order}
                  title={
                    rescue && order === 'Withdraw'
                      ? 'Return with payment for completed handoffs'
                      : explanation[order]
                  }
                  className={
                    'secondary ' + (order === b.order ? 'current' : order === 'Withdraw' ? 'red' : '')
                  }
                  disabled={!!b.war?.closing || !!b.pending || b.order === order}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    command(order)
                  }}
                >
                  {order}
                </button>
              )
            })}
          </>
        )}
        {replay && !inspecting && !moment && <small>Recorded orders</small>}
      </div>
      {confirm && (
        <Modal title="Order withdrawal?" close={() => ask(false)}>
          <p>
            {rescue
              ? 'Only completed evacuations earn payment.'
              : 'Survivors will return to base without a payout.'}{' '}
            Radio delay still applies.{' '}
            {b.war &&
              'After acknowledgment your squad can come under fire for up to eight seconds while falling back.'}
          </p>
          <div className="actions">
            <button className="secondary" onClick={() => ask(false)}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                b.command('Withdraw')
                checkpoint()
                ask(false)
                pause(false)
              }}
            >
              Confirm withdrawal
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
