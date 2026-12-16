import { House, HousePlus, Luggage } from 'lucide-react'
import { hostCapacity } from '../lib/compatibility'

export default function HostingCue({ student, full = false }) {
  const places = hostCapacity(student)
  const only = student.participation === 'host_only'
  const capacity = places + (places > 1 ? ' places' : ' place')
  const Icon = !places ? Luggage : places > 1 ? HousePlus : House
  const label = only ? 'Accueille sans voyager · ' + capacity
    : places ? 'Voyage et accueille · ' + capacity : 'Voyage sans accueillir'
  const short = only ? 'Accueil seul' + (places !== 1 ? ' · ' + capacity : '') : places ? capacity : 'Sans accueil'
  return (
    <span className={'hosting-cue ' + (only ? 'host-only' : places ? 'can-host' : 'no-host')} title={label}>
      <Icon size={14} aria-hidden="true" />
      <span>{full ? label : short}</span>
    </span>
  )
}
