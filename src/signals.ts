import { mix, offset, type Vec } from './body'
import { clamp } from './model'
import type { Unit } from './sim'

type Order = NonNullable<Unit['squad']['order']>
export interface Signal {
  at: number
  from: number
  formation: Order['formation']
  sent: number
  local: boolean
  misheard: boolean
  repeated: boolean
}

// Keep display cues local to one playback. A pending call is invisible to
// the recipient until the simulation has actually delivered it.
const calls = new WeakMap<Unit, Signal[]>()
export const signals = (u: Unit): readonly Signal[] => calls.get(u) ?? []
export function recordSignal(u: Unit, at: number, order: Order, local: boolean) {
  const history = calls.get(u) ?? []
  const prev = history.at(-1)
  // Don't animate every routine refresh of the same formation.
  if (
    prev &&
    prev.formation === order.formation &&
    prev.from === order.from &&
    !order.repeated &&
    !order.misheard &&
    !prev.misheard &&
    at - prev.at < 8
  )
    return
  history.push({
    at,
    from: order.from,
    sent: order.sent,
    formation: order.formation,
    misheard: order.misheard,
    repeated: !!order.repeated,
    local,
  })
  calls.set(u, history)
}

export function signalLabel(u: Unit, s: Signal) {
  if (s.misheard) return 'Misheard direction'
  if (s.repeated) return 'Repeat understood · ' + s.formation
  const issuing = s.from === u.s.id
  return (
    (s.local
      ? issuing
        ? 'Hand signal'
        : 'Signal received'
      : issuing
        ? 'Radio order'
        : 'Order received') +
    ' · ' +
    s.formation
  )
}

function smooth(t: number) {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

// The support hand is only available when it isn't needed for the
// weapon, a casualty or balance. Use simulation time for pause and seek.
export function gesture(u: Unit, time: number) {
  const s = signals(u).at(-1)
  if (
    !s ||
    u.down ||
    u.reserve ||
    u.stair ||
    u.aid?.started ||
    u.drag?.linked ||
    u.jam ||
    u.reload ||
    u.human.surrendered ||
    u.human.response ||
    u.target ||
    time < u.stunnedUntil ||
    time < u.panickedUntil ||
    time - u.lastShot < 0.35 ||
    u.lost === 'left arm'
  )
    return
  const issuing = s.from === u.s.id
  const age = time - s.at
  const span = issuing ? 1.18 : 0.86
  if (age <= 0 || age >= span) return
  const t = age / span
  const weight = smooth(t / 0.29) * smooth((1 - t) / 0.33)
  const wave = Math.sin((t - 0.24) * Math.PI * 2)
  const nod = issuing ? -0.05 : -0.17 * Math.sin(Math.PI * 2 * t)
  return { s, issuing, weight, wave, nod: nod * weight }
}

export function signalHand(
  c: NonNullable<ReturnType<typeof gesture>>,
  grip: Vec,
  shoulder: Vec,
  head: Vec,
  prone: number,
) {
  const { s, issuing, weight, wave } = c
  if (s.local && !issuing) return grip
  const spread = s.formation === 'Line' || s.formation === 'Wedge'
  const push = s.formation === 'Column' ? 0.18 * (1 - wave) : 0
  const reach: Vec = s.local
    ? offset(
        shoulder,
        0.17 + push + 0.13 * prone,
        spread ? -0.38 - 0.11 * wave : -0.16,
        (spread ? 0.14 + 0.1 * wave : 0.42 - push * 0.83) * (1 - 0.7 * prone),
      )
    : offset(head, 0.012, -0.158, 0.012 + 0.009 * wave)
  // Arc around the receiver on the way to the ear or the raised palm.
  const lift = Math.sin(weight * Math.PI)
  return offset(mix(grip, reach, weight), 0, -0.128 * lift, 0.037 * lift)
}
