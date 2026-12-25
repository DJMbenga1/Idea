import {
  arena,
  separated,
  building,
  elevation,
  durability,
  intersect,
  piece,
  type Bank,
  type Box,
  type Placement,
} from './arena'
import { outskirts } from './outskirts'
import { generateBattlefield } from './battlefield'
import { fieldBounds } from './bounds'
import {
  campaignRules,
  expandedFields,
  type Rules,
  random,
  rank,
  type Mission,
  type Plan,
} from './model'
import { generateSite, type Landscape } from './siteTerrain'

// Level sets the initial footprint. Complex objectives add a band once the
// company has experience. Routine patrols grow only slightly, even at rank 5.
export function missionTier(m: Mission, rep: number) {
  const experience = rank(rep) - 1
  const multi =
    m.stage === 2 ||
    m.task === 'Convoy escort' ||
    m.task === 'Recovery' ||
    m.task === 'Demolition raid' ||
    m.task === 'Road interception' ||
    m.rescue
  return Math.min(
    6,
    1 + m.level + Math.floor((experience * (m.level + 1)) / 4) + Number(!!multi && experience > 0),
  )
}

export function fieldSpec(
  seed: number,
  map: number,
  tier: number,
  inherited = false,
  site = 0,
  rules: Rules = campaignRules,
  ground = 0,
): NonNullable<Plan['field']> {
  return {
    seed:
      (seed ^
        Math.imul(map + 1, 0x85ebca6b) ^
        Math.imul(site, 0xc2b2ae35) ^
        Math.imul(ground, 0x27d4eb2f)) >>>
      0,
    tier,
    inherited,
    ...(tier && expandedFields(rules) ? { expanded: true } : {}),
    ...(tier && site && ground ? { ground } : {}),
  }
}

export function playable(plan: Plan) {
  const { field } = plan
  return fieldBounds(plan.mission.map, field?.tier, field?.expanded, !!field?.ground)
}

export function canBuild(boxes: Box[], box: Box, plan: Plan, land?: Landscape) {
  const { x, y, w, d } = box
  const bounds = playable(plan)
  return (
    x >= bounds.left + 8 &&
    x + w <= bounds.right - 8 &&
    y >= bounds.top + 2 &&
    y + d <= bounds.bottom - 2 &&
    [27, 50].every((cx) => intersect({ x: cx, y: 35 }, 0, 0, box, 2) === Infinity) &&
    separated(boxes, box) &&
    ![...(land?.water ?? []), ...(land?.bridges ?? [])].some(
      (o) => x < o.x + o.w && x + w > o.x && y < o.y + o.d && y + d > o.y,
    )
  )
}

// Seed the entire district first, then survey the part used by this order.
// Destructible structures stay in the common core, where persistent damage
// can always be restored. Outer woods and slopes extend across field edges.
export function terrainFor(
  plan: Plan,
  living = true,
): { boxes: Box[]; banks?: Bank[]; land?: Landscape } {
  const { map } = plan.mission
  const field = plan.field
  if (!field) return { boxes: arena(map, plan.placements, living), banks: undefined }
  const { expanded, seed } = field
  if (field.ground && plan.mission.site) {
    const survey = generateBattlefield(map, plan.mission.site, seed, playable(plan))
    addPlacements(survey.boxes, plan, survey.land)
    return survey
  }
  const bounds = expanded ? fieldBounds(map, 6, true) : playable(plan)
  function finish(boxes: Box[], banks: Bank[], land?: Landscape) {
    const survey = expanded
      ? outskirts(map, seed, playable(plan), boxes, banks, land)
      : { boxes, banks, land }
    addPlacements(survey.boxes, plan)
    return survey
  }
  if (plan.mission.site) {
    const site = plan.mission.site as 1 | 2 | 3
    const { boxes, banks, land } = generateSite(map, site, field.seed, bounds)
    return finish(boxes, banks, land)
  }
  const rand = random(field.seed)
  const boxes = arena(map, [], true).filter(
    (o) => field.inherited || o.shell || (map === 3 && o.kind === 'masonry'),
  )
  // Central compounds stay recognizable. Survey the outlying farms,
  // cabins and sheds separately so the buildings can change the routes.
  if (!field.inherited) {
    const survey = random(field.seed ^ 0x4b1a31f)
    for (const [i, home] of boxes.entries()) {
      if (!home.shell) continue
      const cy = home.y + home.d / 2
      if (Math.abs(cy - 35) < 15) continue
      const west = home.x + home.w / 2 < 50
      for (let attempt = 0; attempt < 16; attempt++) {
        const x = Math.round(11 + survey() * 30)
        const y = Math.round(5 + survey() * 11)
        const site = building(map, west ? x : 100 - x, cy < 35 ? y : 70 - y, home.w, home.d)
        if (
          !separated(
            boxes.filter((o) => o !== home),
            site,
          )
        )
          continue
        if (
          [site.x, site.x + site.w / 2, site.x + site.w].some((x) =>
            [site.y, site.y + site.d / 2, site.y + site.d].some((y) => elevation({ map }, x, y) > 0.25),
          )
        )
          continue
        boxes[i] = site
        break
      }
    }
  }
  const banks: Bank[] = []
  const industrial = map === 1 || map === 3
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo)
  const full = fieldBounds(map, 6)
  for (let i = 0; i < 26; i++) {
    const x = between(full.left + 3, full.right - 3),
      y = between(full.top + 3, full.bottom - 3)
    const w = between(6, 12),
      d = between(5, 10)
    // Gentle farmland, steep pass shoulders, flatter loading yards.
    if (industrial && y > 13 && y < 57) continue
    if (field.inherited && x + w > 0 && x - w < 100 && y + d > 0 && y - d < 70) continue
    if (boxes.some((o) => o.shell && intersect({ x, y }, 0, 0, o, Math.max(w, d)) !== Infinity)) continue
    banks.push([x, y, w, d, between(0.7, map === 2 ? 2.9 : industrial ? 1.25 : 1.9)])
  }
  // Wider contracts expose the long banks that border the rail line,
  // the valley field boundaries and the high shoulders of the pass.
  const edge = random(field.seed ^ 0x4f12b73)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = -6 + i * 37 + edge() * 12
      const y = 35 + side * (43 + edge() * 9)
      const h = [1.65, 1.25, 3.6, 1.45][map]
      banks.push([x, y, 12 + edge() * 7, 7, h])
    }
  }
  // Keep the two objectives, the handoff points, beacons and the alternate
  // objective approaches usable. A wide gap around every prop admits a walker.
  function add(o: Box) {
    if (!bounds.contains(o, 2) || !bounds.contains({ x: o.x + o.w, y: o.y + o.d }, 2)) return
    if (o.x < bounds.left + 5 || o.x + o.w > bounds.right - 5) return
    if (o.x < 31 && o.x + o.w > 9 && o.y < 49 && o.y + o.d > 21) return
    if (o.x < 55 && o.x + o.w > 45 && [12, 16, 35, 54, 58].some((y) => o.y < y + 2 && o.y + o.d > y - 2))
      return
    if (separated(boxes, o)) boxes.push(o)
  }
  if (!field.inherited) {
    for (let i = 0; i < (industrial ? 30 : 20); i++) {
      const x = Math.round(between(4, 96)),
        y = Math.round(between(3, 67))
      const shape: Placement['shape'] =
        rand() < (industrial ? 0.55 : 0.24)
          ? 'crate'
          : rand() < (map === 1 ? 0.76 : 0.45)
            ? 'horizontal'
            : 'vertical'
      const o = piece({ x, y, shape })
      if (map === 3 && shape !== 'crate' && rand() < 0.55) {
        o.kind = 'masonry'
        o.h = 2.45
        o.integrity = durability(o.kind)
      }
      add(o)
      if (industrial && shape === 'crate') add(piece({ x: x + 4, y, shape }))
    }
  }
  // Orchard rows, shelter belts along the tracks, irregular mountain pine
  // copses and sparse timber lots. Draw the same samples at every scale.
  for (let i = 0; i < [19, 11, 35, 10][map]; i++) {
    const cx = between(full.left + 4, full.right - 4),
      cy = between(full.top + 3, full.bottom - 3)
    for (let j = 0; j < (map === 2 ? 5 : 4); j++) {
      const x = map === 2 ? cx + between(-6, 6) : cx + j * 3.6
      const y = map === 2 ? cy + between(-6, 6) : cy + (map === 0 ? 0 : between(-1, 1))
      if (field.inherited && x > -1 && x < 101 && y > -1 && y < 71) continue
      add({ x, y, w: 0.75, d: 0.75, h: map === 2 ? 5 : 4.4, kind: 'tree' })
    }
  }
  return finish(boxes, banks)
}

function addPlacements(boxes: Box[], plan: Plan, land?: Landscape) {
  for (const entry of plan.placements?.slice(0, 16) ?? []) {
    const box = piece(entry)
    if (canBuild(boxes, box, plan, land)) boxes.push(box)
  }
}
