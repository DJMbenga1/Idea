import { useEffect, useRef, useState } from 'react'
import { Radio } from 'lucide-react'
import { fieldClip, fieldLines, liaisonCall, sender, type FieldCall } from './fieldNet'
import { stations } from './liaison'
import { clock, type Plan } from './model'
import { receive } from './fieldAudio'
import { hz } from './sim'
import { Insignia } from './liaisonTelex'
import { Avatar } from './ui'
import './fieldRadio.css'

export function FieldRadio({
  plan,
  call,
  ctx,
  recent,
}: {
  plan: Plan
  call: FieldCall
  ctx?: AudioContext
  recent: boolean
}) {
  const { team, mission } = plan
  const station = liaisonCall(call.cue)
  const operator = team.find((s) => s.id === call.subject)
  const level = useRef<HTMLElement>(null)
  // At 4x the game clock can run past the caption while the speaker is
  // still talking. A new transmission takes priority on this channel.
  const [broadcasting, setBroadcasting] = useState<AudioContext>()
  const visible = recent || (!!ctx && broadcasting === ctx)
  useEffect(() => {
    if (!ctx || !visible) return
    setBroadcasting(ctx)
    return receive(ctx, fieldClip(call.cue), null, () => setBroadcasting(undefined), level.current)
  }, [call, ctx, visible])
  if (!visible) return null
  return (
    <div
      className="fieldRadio"
      role="status"
      style={{ color: station ? stations[mission.client].color : '#afe9ca' }}
    >
      {station ? (
        <Insignia side={mission.client} />
      ) : operator ? (
        <Avatar s={operator} />
      ) : (
        <Radio size={26} />
      )}
      <div>
        <header>
          <b>RX · {sender(mission, call, team)}</b>
          {call.detail && <span>{call.detail}</span>}
          {ctx && <i ref={level} className="signalBars" aria-hidden="true" />}
          <time>{clock(call.tick / hz)}</time>
        </header>
        <div>{fieldLines[call.cue][1]}</div>
      </div>
    </div>
  )
}
