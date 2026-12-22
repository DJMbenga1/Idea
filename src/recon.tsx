import { places } from './model'

// Four exposures on the same roll. The date identifies the archived frame,
// not the current state of the ground or a live sighting.
const frames = [
  ['0540', 'Trucks on the Orna bridge'],
  ['0544', 'Fuel wagons and the station yard'],
  ['0549', 'Radar dome on the ridge'],
  ['0556', 'Timber yard by the mill pond'],
]
export function Recon({ map }: { map: number }) {
  const [time, subject] = frames[map]
  return (
    <>
      <div
        key={map}
        role="img"
        className="exposure"
        aria-label={subject + ' · ' + places[map]}
        style={{ backgroundPosition: 'center ' + (map * 100) / 3 + '%' }}
      />
      <span className="photoRef">
        AIR PHOTO {String(map + 1).padStart(2, '0')} / 14 MAR 86 &nbsp; {time}Z
      </span>
      <span className="filmTarget" aria-hidden="true" />
    </>
  )
}
