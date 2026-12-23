import { mix, offset, swapProgress, type Vec } from './body'
import { weaponFamily, clamp } from './model'
import type { Unit } from './sim'

function ease(t: number, from: number, to: number) {
  const s = clamp((t - from) / (to - from), 0, 1)
  return s * s * (3 - 2 * s)
}

// Settle onto the magazine before removal and lift the rifle as the hand
// comes back to the fore-end. Use elapsed action time, even after a stun.
export function actionWeight(u: Unit) {
  if (u.swap) return ease(u.swap.duration - u.reload, 0, 0.32) * ease(u.reload, 0, 0.24)
  return u.jam ? ease(u.jam, 0, 0.24) : 1
}

// Use the action clock shared with the feed simulation. A paused swap or
// stoppage must stay on the same frame, even if the camera keeps moving.
export function charging(u: Unit) {
  const t = u.jam ? 1 - u.jam / 0.9 : u.swap && !u.chamber ? (swapProgress(u) - 2 / 3) * 3 : 0
  const reach = ease(t, 0.04, 0.36) * (1 - ease(t, 0.72, 1))
  const pull = ease(t, 0.36, 0.63) * (1 - ease(t, 0.66, 0.75))
  return { reach, pull }
}

export function boltTravel(u: Unit, time: number) {
  const recoil = clamp((time - u.lastShot) / 0.095, 0, 1)
  return 0.079 * Math.max(recoil < 1 ? Math.sin(Math.PI * recoil) : 0, charging(u).pull)
}

export function carriedMagazine(u: Unit) {
  if (u.swap?.phase !== 'Inserting') return
  const t = swapProgress(u)
  if (t >= 0.51) return u.swap.next
  if (t < 0.49 && u.swap.stow) return u.spares.at(-1)?.id
}

// The support hand first clears the lip of the well, then arcs across
// the chest to the belt. A retained round skips the charging stroke.
export function workingHand(u: Unit, barrel: (x: number, z?: number) => Vec, hip: Vec, prone: number) {
  const grip = barrel(0.46, -0.057)
  const well = offset(barrel(0.402, -0.113), 0, -0.038, 0)
  const t = swapProgress(u)
  let hand = grip
  if (u.swap) {
    const pouch = offset(hip, 0.23 + 0.16 * prone, -0.18, 0.085)
    const away = ease(t, 1 / 3, 0.49) * (1 - ease(t, 0.51, 2 / 3))
    const path = offset(
      mix(well, pouch, away),
      0,
      -Math.sin(away * Math.PI) * 0.036,
      -Math.sin(away * Math.PI) * 0.076 * (1 - prone),
    )
    hand = mix(grip, path, ease(t, 0.04, 0.26) * (1 - ease(t, 0.71, u.chamber ? 0.95 : 0.86)))
  } else if (u.jam) {
    hand = mix(grip, well, ease(u.jam, 0.48, 0.84))
  }
  const { reach, pull } = charging(u)
  if (!reach) return hand
  const rear = weaponFamily(u.s.gun) === 1
  const handle = offset(
    barrel((rear ? 0.21 : 0.4) - 0.079 * pull, rear ? 0.045 : 0.018),
    0,
    rear ? -0.042 : 0.055,
    0,
  )
  return offset(
    mix(hand, handle, reach),
    0,
    -0.09 * Math.sin(Math.PI * reach),
    0.028 * Math.sin(Math.PI * reach),
  )
}

export function weaponStatus(u: Unit) {
  if (u.jam) return charging(u).reach > 0 ? 'Clearing jam' : (u.fault ?? 'Jammed')
  if (!u.swap) return u.reload ? 'Reloading' : u.mag + ' rounds'
  if (u.swap.phase === 'Removing') return 'Removing mag'
  if (u.swap.phase === 'Inserting')
    return swapProgress(u) < 0.5 && u.swap.stow ? 'Stowing mag' : 'Loading mag'
  return u.chamber ? 'Readying' : 'Chambering'
}
