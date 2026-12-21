import { soldier, missions } from '../src/model'
import { Battle } from '../src/sim'
for (const [n, level, mode] of [
  [2, 0, 'Balanced'],
  [2, 0, 'Advance'],
  [2, 0, 'Hold'],
  [2, 1, 'Balanced'],
  [4, 1, 'Balanced'],
  [6, 2, 'Balanced'],
  [8, 2, 'Advance'],
] as const) {
  let t = 0,
    k = 0,
    w = 0,
    s = 0,
    nwins = 0,
    timeout = 0
  const count = 32
  for (let i = 1; i <= count; i++) {
    const plan = {
      mission: missions(i, 0, 43217 * i)[level],
      team: Array.from({ length: n }, (_, i) => soldier(i)),
      reserve: 0,
      start: mode,
      route: 'Center' as const,
    }
    const b = new Battle(plan)
    while (!b.outcome) b.step()
    t += b.time
    k += b.allies.filter((x) => x.dead).length
    w += b.allies.filter((x) => x.injury).length
    s += b.allies.reduce((a, u) => a + u.shots, 0)
    nwins += +(b.outcome === 'Secured')
    timeout += +(b.outcome === 'Timed out')
  }
  console.log(
    { n, level, mode },
    'time',
    t / count,
    'dead',
    k / count,
    'wounds',
    w / count,
    'shots',
    s / count,
    'wins',
    nwins / count,
    'timeout',
    timeout / count,
  )
}
