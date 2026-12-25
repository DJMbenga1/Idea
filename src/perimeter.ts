import { searching } from './momentum'
import { clear, distance, radius, sight, type Box, type Point } from './arena'
import { protects, stops } from './cover'
import { knownDown } from './cooperation'
import { bearing } from './perception'
import { inObjective } from './routeBattle'
import type { Ally } from './temperament'
import type { Battle, Unit } from './sim'

// The eight approaches are relative to the checkpoint, so two people at
// opposite ends of a wall can distinguish a shared lane from a crossfire.
export type Post = {
  center: Point
  lane: number
  point: Point
  stop: Point
  box?: Box
  since: number
  review: number
  relief?: number
  reason: string
}

export type WatchReport = {
  center: Point
  lane: number
  stop: Point
  name: string
  close: boolean
  seen: number
  busy?: Ally['busy']
}

// Called only on a successful visual observation. A missing teammate is
// not a casualty report. Remember the last lane briefly while looking away.
export function observePost(b: Battle, u: Unit, mate: Unit, ally: Ally) {
  const reports = u.mind.posts
  const id = ally.id
  const post = mate.mind.perimeter
  if (ally.busy) {
    const last = reports.get(id)
    if (last && b.time - last.seen < 6 && last.center === b.center) last.busy = ally.busy
  } else if (post && post.center === b.center && !mate.target) {
    // Only count the guard once visibly watching the assigned approach.
    const facing = Math.atan2(post.point.y - ally.y, post.point.x - ally.x)
    if (distance(ally, post.stop) > 0.5 || Math.cos(ally.face - facing) < 0.84) return
    reports.set(id, {
      center: post.center,
      lane: post.lane,
      stop: post.stop,
      name: ally.name,
      close: (ally.bond ?? 0) >= 60,
      seen: b.time,
    })
  } else reports.delete(id)
}

function localPosts(b: Battle, u: Unit) {
  const covered = new Map<number, number>()
  const gaps = new Map<number, WatchReport & { id: number }>()
  for (const [id, r] of u.mind.posts) {
    if (r.center !== b.center || b.time - r.seen >= 6) {
      u.mind.posts.delete(id)
      continue
    }
    if (r.busy || knownDown(u, id)) gaps.set(r.lane, { ...r, id })
    else covered.set(r.lane, Math.min(covered.get(r.lane) ?? Infinity, id))
  }
  for (const lane of covered.keys()) gaps.delete(lane)
  return { covered, gaps }
}

// Only short, walkable adjustments. A guard must remain able to contest
// the checkpoint for the entire step, including behind a wall on a route.
function positions(b: Battle, u: Unit, keep?: Post) {
  const here = { x: u.x, y: u.y }
  const occupied =
    keep?.box && b.boxes.includes(keep.box) && distance(u, keep.stop) < 0.25 ? keep.box : undefined
  const choices: { stop: Point; box?: Box }[] = [{ stop: here }]
  if (occupied) choices.push({ stop: here, box: occupied })
  if (b.mode(u) !== 'Balanced' || (u.mind.yieldSince >= 0 && b.time - u.mind.yieldSince > 0.8))
    return choices
  const reserved = [...u.mind.posts.values()]
  const canMove = (p: Point) => {
    const length = distance(u, p)
    if (
      length > 5 ||
      length < 0.25 ||
      distance(p, b.center) > radius - 0.6 ||
      !b.bounds.contains(p) ||
      !clear(b.boxes, u, p, 0, 0.44) ||
      !inObjective(b, p) ||
      u.mind.allies.some((a) => distance(a, p) < 1.8) ||
      reserved.some((r) => distance(r.stop, p) < 1.8)
    )
      return false
    if ((b.plan.operation?.revision ?? 0) >= 3) {
      for (let i = 1; i < length; i++) {
        if (
          !inObjective(b, { x: u.x + ((p.x - u.x) * i) / length, y: u.y + ((p.y - u.y) * i) / length })
        )
          return false
      }
    }
    return true
  }
  for (const box of b.boxes) {
    if (box.upper || box.part === 'deck' || box.part === 'door' || box.part === 'lintel' || box.h < 0.75)
      continue
    // Check both sides. A wall west of the marker can face an approach from the east.
    for (const side of [-1, 1]) {
      const corner = { x: box.x + box.w / 2 + side, y: box.y + box.d / 2 + side }
      for (const stop of stops(u, box, corner, 5)) if (canMove(stop)) choices.push({ stop, box })
    }
  }
  if (u.mind.allies.some((a) => distance(a, u) < 2.2)) {
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4
      const stop = { x: u.x + Math.cos(angle) * 2.8, y: u.y + Math.sin(angle) * 2.8 }
      if (canMove(stop)) choices.push({ stop })
    }
  }
  return choices
}

export function planPerimeter(b: Battle, u: Unit, previous?: Post): Post | undefined {
  const m = u.mind,
    t = m.team,
    mode = b.mode(u)
  if (
    b.revision < 41 ||
    !b.war ||
    b.war.closing ||
    searching(b) ||
    b.plan.elimination ||
    b.droppedFilm ||
    u.down ||
    u.reserve ||
    u.post ||
    u.lift ||
    u.stair ||
    u.breach ||
    u.human.rally ||
    u.aid ||
    u.drag ||
    u.pinned ||
    u.reload ||
    u.jam ||
    !u.mag ||
    m.refuge ||
    u.target ||
    m.contacts.length ||
    m.recheck ||
    u.suppression ||
    u.panickedUntil > b.time ||
    u.stunnedUntil > b.time ||
    t.requests.length ||
    t.requesting != null ||
    t.covering != null ||
    t.duty != null ||
    t.support != null ||
    (mode === 'Advance' && distance(u, u.goal) > 1.6) ||
    (previous?.center !== b.center &&
      mode === 'Balanced' &&
      distance(u, b.center) > radius - 2 &&
      distance(u, u.goal) > 1) ||
    !inObjective(b, u)
  )
    return
  const { covered, gaps } = localPosts(b, u)
  const keep = previous?.center === b.center ? previous : undefined
  // A duplicate sector goes to one guard only. Recheck when a new gap
  // opens, but don't keep swapping positions on successive scans.
  if (
    keep &&
    keep.review > b.time &&
    (covered.get(keep.lane) ?? Infinity) > u.s.id &&
    // Hand the lane back as soon as the original guard is seen covering it.
    (keep.relief != null
      ? gaps.get(keep.lane)?.id === keep.relief
      : !gaps.size || b.time - keep.since < 0.75) &&
    (!keep.box || (b.boxes.includes(keep.box) && protects(b, keep.box, keep.stop, keep.point))) &&
    (mode === 'Balanced' || distance(u, keep.stop) < 0.14) &&
    (m.yieldSince < 0 || b.time - m.yieldSince < 0.8) &&
    clear(b.boxes, u, keep.stop, 0, 0.38) &&
    sight(b.boxes, b.terrain, keep.stop, keep.point, 1.6, 1.25)
  )
    return keep
  const choices = positions(b, u, keep)
  const watchful = u.trait === 'Watchful'
  const protective = u.trait === 'Protective'
  const cautious = u.trait === 'Cautious'
  const cooperation = (u.social?.values.Cooperation ?? 50) / 100
  let best: Post | undefined
  let high = -Infinity
  for (let i = 0; i < 8; i++) {
    const lane = (i + u.slot + (u.side ? 4 : 0)) % 8
    const angle = (lane * Math.PI) / 4,
      dx = Math.cos(angle),
      dy = Math.sin(angle)
    const forward = dx * (u.side ? -1 : 1)
    const gap = gaps.get(lane)
    const priority =
      forward * (u.trait === 'Assertive' ? 14 : 6) +
      (watchful ? Math.abs(dy) * 10 : 0) +
      (u.trait === 'Methodical' && keep?.lane === lane ? 5 : 0) +
      (gap ? 22 + (protective ? 9 : 0) + (gap.close ? 10 : 0) : 0) -
      (covered.has(lane) ? 25 + cooperation * 20 : 0) -
      (covered.has((lane + 1) % 8) || covered.has((lane + 7) % 8) ? 7 * cooperation : 0)
    for (const { stop, box } of choices) {
      const length = distance(u, stop)
      // Prefer room to move and a clear line past visible teammates.
      const crowd = m.allies.some((a) => distance(a, stop) < 2.1)
      for (const reach of [20, 13]) {
        const point = { x: b.center.x + dx * reach, y: b.center.y + dy * reach }
        if (!b.bounds.contains(point) || !sight(b.boxes, b.terrain, stop, point, 1.6, 1.25)) continue
        if (box && !protects(b, box, stop, point)) continue
        const crosses = m.allies.some((a) => {
          const x = point.x - stop.x,
            y = point.y - stop.y
          const along = ((a.x - stop.x) * x + (a.y - stop.y) * y) / (x * x + y * y)
          return (
            along > 0 &&
            along < 1 &&
            distance(a, { x: stop.x + x * along, y: stop.y + y * along }) < 1.15
          )
        })
        const score =
          priority +
          (keep?.lane === lane ? 2 : 0) +
          reach * (u.trait === 'Methodical' ? 0.9 : 0.4) +
          (box ? (cautious ? 19 : 12) : 0) -
          length * 1.5 -
          (crowd ? 9 : 0) -
          (crosses ? 17 : 0) +
          ((stop.x - b.center.x) * dx + (stop.y - b.center.y) * dy) * 0.85
        if (score > high) {
          high = score
          const direction = bearing(b.center, point)
          const reason = gap
            ? 'Take over the ' +
              direction +
              ' approach for ' +
              gap.name +
              (gap.close ? ' (close friend)' : '') +
              '.'
            : 'Watch the ' + direction + ' approach to ' + b.war.current.zone + '.'
          best = {
            center: b.center,
            lane,
            point,
            stop,
            box,
            relief: gap?.id,
            since: keep?.lane === lane && keep.relief === gap?.id ? keep.since : b.time,
            review: b.time + (watchful ? 3.5 : 5) + length / 2,
            reason:
              reason +
              (box
                ? ' Use nearby cover and keep the lane in sight.'
                : crowd
                  ? ' Hold the checkpoint.'
                  : ' Keep a clear field of fire.'),
          }
        }
        break
      }
    }
  }
  return best
}
