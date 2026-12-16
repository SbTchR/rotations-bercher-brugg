import { AlertTriangle, CalendarDays, CircleX, Link2, Link2Off, ListFilter, Search, UserRoundCheck, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { fullName, hostCapacity, schoolLabel } from '../lib/compatibility'
import { matchesStudent, studentsByClass } from '../lib/pairingDisplay'
import { getScenarioDecision, isMaintainedInScenario } from '../lib/scenarioParticipation'
import { getMatchingComments } from '../lib/matchingComments'
import { DiscussionBadge } from './MatchingDiscussion'
import HostingCue from './HostingCue'

const requests = {
  regular_only: [Link2, 'Avec un correspondant habituel'],
  different_only: [Link2Off, 'Sans son correspondant habituel'],
  named_only: [UserRoundCheck, 'Avec'],
}

function StudentRow({ student, decision, pairing, selected, inspected, onSelect, onInspect, onDiscuss }) {
  const declined = decision === 'declined'
  const count = getMatchingComments(student).length
  const name = fullName(student)
  const [Icon, request] = requests[student.conditionType] || []
  const partner = student.conditionType === 'named_only' ? student.namedPartner : student.regularCorrespondents
  return (
    <div className={'student-row' + (selected ? ' selected' : '') + (inspected ? ' inspected' : '')}>
      {!pairing && !declined && <input type="checkbox" aria-label={'Sélectionner ' + name} checked={selected} onChange={() => onSelect(student)} />}
      <button type="button" className="student-info" onClick={() => onInspect(student.id)} title={'Voir les conditions de ' + name}>
        <strong>{name}</strong>
        <span className="student-cues">
          <span>{student.gender === 'female' ? 'Fille' : student.gender === 'male' ? 'Garçon' : 'Genre non renseigné'}</span>
          <HostingCue student={student} full />
          {pairing && <span className="placed">{pairing.rotation ? 'Groupe ' + pairing.rotation : 'Groupe à décider'}</span>}
          {declined && <span className="declined"><CircleX />Échange refusé</span>}
          {student.requiredRotation && <span className="requirement"><CalendarDays />Groupe {student.requiredRotation} uniquement</span>}
          {!student.acceptsOtherGender && <span className="requirement"><UsersRound />Même sexe uniquement</span>}
          {request && <span className="requirement"><Icon />{request} · {partner || 'Nom à préciser'}</span>}
          {student.status === 'review' && <span className="requirement"><AlertTriangle />Fiche à vérifier</span>}
        </span>
      </button>
      {count > 0 && <button className="member-discussion-badge" aria-label={'Messages de ' + name} onClick={() => onDiscuss(student.id)}><DiscussionBadge count={count} /></button>}
    </div>
  )
}

export default function StudentRail({ title, side, students, scenario, assigned, selectedIds, inspectedId, onSelect, onInspect, onDiscuss }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('unassigned')
  const [school, setSchool] = useState('all')
  const [hosting, setHosting] = useState('all')
  const [gender, setGender] = useState('all')
  const [freePartner, setFreePartner] = useState(false)
  const [sameGenderOnly, setSameGenderOnly] = useState(false)
  const criterionCount = Number(hosting !== 'all') + Number(gender !== 'all') + Number(freePartner) + Number(sameGenderOnly)
  const items = students.filter((student) => {
    const matchText = matchesStudent(student, query)
    const declined = !isMaintainedInScenario(student, scenario)
    const capacity = hostCapacity(student)
    const matchFilter = filter === 'all' || (filter === 'unassigned' ? !assigned.has(student.id) && !declined : student.status === 'review' || student.otherInfo || student.notes || declined || !capacity)
    const matchSchool = school === 'all' || student.school === school
    const matchHosting = hosting === 'all' || (hosting === 'only' ? student.participation === 'host_only' : (hosting === '0' ? capacity === 0 : capacity >= Number(hosting)))
    return matchText && matchFilter && matchSchool && matchHosting
      && (gender === 'all' || student.gender === gender)
      && (!freePartner || (!student.conditionType || student.conditionType === 'none'))
      && (!sameGenderOnly || !student.acceptsOtherGender)
  })
  const grouped = studentsByClass(items)
  return (
    <section className="student-rail" aria-label={title}>
      <header><h2>{title}</h2><select value={school} onChange={(event) => setSchool(event.target.value)} aria-label={`Filière de ${title}`}><option value="all">Toutes les filières</option>{side === 'bercher' ? <><option value="VP">VP · Bercher</option><option value="VG">VG · Bercher</option></> : <><option value="Bezirksschule">Bez · Brugg</option><option value="Sekundarschule">Sek · Brugg</option></>}</select></header>
      <label className="search-field"><Search size={16} aria-hidden="true" /><input type="search" aria-label={`Rechercher à ${title}`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher…" /></label>
      <div className="mini-tabs" role="group" aria-label={`État des élèves de ${title}`}>
        {[['all', 'Tous'], ['unassigned', 'À placer'], ['attention', 'Attention']].map(([value, label]) => (
          <button key={value} type="button" aria-pressed={filter === value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}</button>
        ))}
      </div>
      <details className="rail-filters">
        <summary><ListFilter size={15} aria-hidden="true" /> Critères {criterionCount > 0 && <b>{criterionCount}</b>}</summary>
        <div role="group" aria-label={`Critères à ${title}`}>
          <label className="rail-select-filter">Accueil
            <select aria-label="Accueil" value={hosting} onChange={(event) => setHosting(event.target.value)}>
              <option value="all">Toutes capacités</option>
              <option value="0">Voyage sans accueillir</option>
              <option value="only">Accueille sans voyager</option>
              <option value="1">Peut accueillir</option>
              <option value="2">Au moins 2 places</option>
            </select>
          </label>
          <label className="rail-select-filter">Genre
            <select aria-label="Genre" value={gender} onChange={(event) => setGender(event.target.value)}>
              <option value="all">Tous les genres</option>
              <option value="female">Filles</option>
              <option value="male">Garçons</option>
            </select>
          </label>
          <label><input type="checkbox" checked={freePartner} onChange={(event) => setFreePartner(event.target.checked)} /> Partenaire indifférent</label>
          <label><input type="checkbox" checked={sameGenderOnly} onChange={(event) => setSameGenderOnly(event.target.checked)} /> Même sexe uniquement</label>
          {criterionCount > 0 && <button className="text-button" onClick={() => { setHosting('all'); setGender('all'); setFreePartner(false); setSameGenderOnly(false) }}>Effacer les critères</button>}
        </div>
      </details>
      <div className="student-list">{grouped.map(([className, classStudents]) => <section className="rail-class-group" data-school={classStudents[0].school} key={className}><header><strong>{className} · {schoolLabel(classStudents[0].school)}</strong><span>{classStudents.length}</span></header>{classStudents.map((student) => <StudentRow key={student.id} student={student} decision={getScenarioDecision(student, scenario)} pairing={assigned.get(student.id)} selected={selectedIds.has(student.id)} inspected={inspectedId === student.id} onSelect={onSelect} onInspect={onInspect} onDiscuss={onDiscuss} />)}</section>)}{!items.length && <p className="empty-note">Aucun élève dans ce filtre.</p>}</div>
      <footer>{items.length} élève{items.length > 1 ? 's' : ''} · {grouped.length} classe{grouped.length > 1 ? 's' : ''}</footer>
    </section>
  )
}
