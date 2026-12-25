import { places } from './model'

// Four exposures on the same roll. The date identifies the archived frame,
// not the current state of the ground or a live sighting.
const frames = [
  'Trucks on the Orna bridge',
  'Fuel wagons and the station yard',
  'Radar dome on the ridge',
  'Timber yard by the mill pond',
]
export function Recon({ map }: { map: number }) {
  return (
    <>
      <div
        key={map}
        role="img"
        className="exposure"
        aria-label={frames[map] + ' · ' + places[map]}
        style={{ backgroundPosition: 'center ' + (map * 100) / 3 + '%' }}
      />
      <span className="photoRef">Air photo 14 Mar 86</span>
      <span className="filmTarget" aria-hidden="true" />
    </>
  )
}
