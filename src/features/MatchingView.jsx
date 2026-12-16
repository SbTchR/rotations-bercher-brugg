import {
  AlertTriangle,
  CalendarDays,
  CalendarRange,
  Luggage,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  CircleX,
  House,
  Link2,
  Lock,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import MatchingDiscussion, { DiscussionButton } from '../components/MatchingDiscussion'
import PairingBoard from '../components/PairingBoard'
import StudentRail from '../components/StudentRail'
import { matchesStudent, pairingRows } from '../lib/pairingDisplay'
import MatchingReviewModal from '../components/MatchingReviewModal'
import ScenarioModal from '../components/ScenarioModal'
import StudentDrawer from '../components/StudentDrawer'
import { useWorkspace } from '../context/WorkspaceContext'
import { accountLabel } from '../lib/accounts'
import { calculateClassBalances } from '../lib/classBalance'
import {
  createPairingEvaluator,
  findStudentByName,
  fullName,
  getCorrespondentStatus,
  getTrackLabel,
  hostCapacity,
  schoolLabel,
  scenarioStats,
} from '../lib/compatibility'
import { canAppendPairings, canConfirmPairing } from '../lib/pairingBatch'
import { getMatchingComments } from '../lib/matchingComments'
import { getScenarioDecision, isMaintainedInScenario, scenarioDecisionLabels } from '../lib/scenarioParticipation'

const genderSymbol = { female: '♀', male: '♂', unspecified: '•' }
const genderLabel = { female: 'Fille', male: 'Garçon', unspecified: 'Genre non renseigné' }

const conditionLabels = {
  none: 'Aucune personne imposée',
  regular_only: 'Un correspondant habituel uniquement',
  different_only: 'Aucun correspondant habituel',
  named_only: 'Une personne précise uniquement',
}

function GenderMark({ gender }) {
  const label = genderLabel[gender] || genderLabel.unspecified
  return <span className={`gender-mark ${gender || 'unspecified'}`} role="img" aria-label={label} title={label}>{genderSymbol[gender] || genderSymbol.unspecified}</span>
}

function InspectorDisclosure({ label, children }) {
  return (
    <details className="inspector-disclosure">
      <summary>{label}<ChevronDown size={15} aria-hidden="true" /></summary>
      {children}
    </details>
  )
}

const conditionMarkers = {
  pass: { Icon: Check, label: 'Condition respectée' },
  fail: { Icon: X, label: 'Condition non respectée' },
  review: { Icon: CircleHelp, label: 'Condition à vérifier' },
}

function StudentConditionCard({ icon: Icon, title, tone, value, status, children }) {
  const marker = status && conditionMarkers[status]
  const color = status === 'pass' ? 'clear' : status ? 'attention' : tone

  return (
    <div className={'student-condition-card ' + color}>
      <span className="condition-icon"><Icon aria-hidden="true" /></span>
      <div>
        <small>{title}</small>
        {children || <strong>{value}</strong>}
      </div>
      {marker && <span className={'condition-marker ' + status} role="img" aria-label={marker.label} title={marker.label}><marker.Icon size={14} aria-hidden="true" /></span>}
    </div>
  )
}

function StudentInspector({ student, students, scenario, result, onClose, onDecisionChange, onEdit, onDiscuss }) {
  const correspondent = getCorrespondentStatus(student, students)
  const requested = student.conditionType === 'named_only'
    ? findStudentByName(student.namedPartner, students, student.side === 'bercher' ? 'brugg' : 'bercher')
    : null
  const places = hostCapacity(student)
  const canTravel = student.participation !== 'host_only'
  const participationLabel = !canTravel ? 'Accueille sans voyager'
    : places ? 'Voyage et accueille' : 'Voyage sans accueillir'
  const hostingSufficient = result && (canTravel
    ? Object.values(result.hosting).every(({ sufficient }) => sufficient)
    : places > 0 && result.hosting[student.side]?.sufficient)
  const participationStatus = result ? (hostingSufficient ? 'pass' : 'fail') : null
  const participation = [
    participationLabel,
    places === 1 ? '1 place' : places > 1 ? `${places} places` : null,
    participationStatus === 'fail' ? 'Accueil du groupe insuffisant' : null,
  ].filter(Boolean).join(' · ')
  const decision = getScenarioDecision(student, scenario)
  const decisionStatus = result ? { maintained: 'pass', declined: 'fail' }[decision] : null
  const checks = result?.memberConditions[student.id] || {}
  const freeStatus = result ? 'pass' : null
  const freePartner = !student.conditionType || student.conditionType === 'none'
  const otherInfo = student.otherInfo || [student.animals, student.groupPreference, student.notes].filter(Boolean).join('\n')
  const correspondentNeedsReview = correspondent.candidates.length || correspondent.missingNames.length
    || correspondent.matches.some(({ method }) => method === 'approximate')

  return (
    <aside className="pairing-inspector student-inspector" aria-label={'Fiche de ' + fullName(student)}>
      <header>
        <div><h2>Conditions de l’élève</h2><small className="school-name" data-school={student.school}>{schoolLabel(student.school)} · {student.className || 'Sans classe'}</small></div>
        <span className="student-inspector-actions">
          <button type="button" className="icon-button" onClick={() => onEdit(student.id)} aria-label="Modifier la fiche" title="Modifier la fiche"><Pencil size={16} /></button>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fermer"><X /></button>
        </span>
      </header>
      <div className="student-inspector-title"><GenderMark gender={student.gender} /><div><strong>{fullName(student)}</strong><small>{getTrackLabel(student)}</small></div></div>
      <section className="student-condition-grid" aria-label="Résumé visuel des conditions">
        <StudentConditionCard icon={CalendarRange} title="Groupe" tone={student.requiredRotation ? 'attention' : 'clear'} status={student.requiredRotation ? checks.rotation : freeStatus} value={student.requiredRotation ? 'Groupe ' + student.requiredRotation + ' indispensable' : 'Aucune condition'} />
        <StudentConditionCard icon={Link2} title="Partenaire" tone={freePartner ? 'clear' : 'attention'} status={freePartner ? freeStatus : checks.partner} value={student.conditionType === 'named_only' ? 'Personne imposée : ' + (student.namedPartner || 'à renseigner') : conditionLabels[student.conditionType] || 'Libre'} />
        <StudentConditionCard icon={UsersRound} title="Genre" tone={student.acceptsOtherGender ? 'clear' : 'attention'} status={student.acceptsOtherGender ? freeStatus : checks.gender} value={student.acceptsOtherGender ? 'Autre sexe accepté' : 'Même sexe uniquement'} />
        <StudentConditionCard icon={places ? House : Luggage} title="Participation" tone={canTravel && places ? 'clear' : 'attention'} status={participationStatus} value={participation} />
        <StudentConditionCard icon={decision === 'declined' ? AlertTriangle : decision === 'pending' ? CircleHelp : CheckCircle2} title="Décision du scénario" tone={decision === 'pending' ? 'pending' : decision === 'declined' ? 'attention' : 'clear'} status={decisionStatus}>
          <select aria-label="Maintien dans ce scénario" value={decision} onChange={(event) => onDecisionChange(student, event.target.value)}>
            {Object.entries(scenarioDecisionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </StudentConditionCard>
      </section>
      <section className={'correspondent-card ' + (correspondentNeedsReview ? 'missing' : correspondent.state)}>
        <Link2 aria-hidden="true" />
        <div>
          <span>Correspondants habituels</span><strong>{correspondent.name || 'Non renseignés'}</strong>
          {correspondentNeedsReview && correspondent.matches.length > 0 && <small>Retrouvés · {correspondent.matches.map(({ student: match, method }) => fullName(match) + (method === 'approximate' ? ' (nom proche)' : '')).join(', ')}</small>}
          {correspondent.candidates.length > 0 && <small>À préciser · {correspondent.candidates.map(fullName).join(', ')}</small>}
          {correspondent.missingNames.length > 0 && <small>Fiches introuvables · {correspondent.missingNames.join(', ')}</small>}
        </div>
      </section>
      {student.conditionType === 'named_only' && (
        <section className={'correspondent-card ' + (requested ? 'found' : 'missing')}>
          <UserPlus aria-hidden="true" /><div><span>Personne demandée</span><strong>{student.namedPartner || 'Non renseignée'}</strong>{requested && <small>{fullName(requested)} · {requested.className}</small>}</div>
        </section>
      )}
      {otherInfo && <section className="student-extra-details"><h3>Autres infos utiles</h3><p>{otherInfo}</p></section>}
      <DiscussionButton count={getMatchingComments(student).length} onClick={() => onDiscuss(student.id)} />
    </aside>
  )
}

const conditionStatuses = [
  { state: 'fail', title: 'Non respectées', label: 'non respectée', Icon: CircleX },
  { state: 'review', title: 'À vérifier', label: 'à vérifier', Icon: AlertTriangle },
  { state: 'pass', title: 'Respectées', label: 'respectée', Icon: CheckCircle2 },
]

function GroupConditionSummary({ group, result }) {
  const items = [...result.conditions.indispensable, ...result.conditions.optional]
  if (Object.values(result.hosting).every(({ sufficient }) => sufficient)) {
    items.push({ state: 'pass', label: 'Les places d’accueil sont suffisantes dans les deux écoles.' })
  }
  const groups = conditionStatuses.map((status) => ({
    ...status,
    items: items.filter(({ state }) => status.state === state),
  })).filter((status) => status.items.length)
  const firstIssue = groups.find(({ state }) => state !== 'pass')?.items[0]

  return (
    <section className="student-group-conditions" aria-label="Conditions dans le groupe">
      <header><h3>Dans ce groupe</h3><small>{group.rotation ? 'Groupe ' + group.rotation : 'Groupe à décider'}</small></header>
      <div className="condition-statuses">
        {groups.map(({ state, label, Icon, items: entries }) => (
          <span key={state} className={'condition-status ' + state}>
            <Icon size={14} aria-hidden="true" />{entries.length} {label}{state !== 'review' && entries.length > 1 ? 's' : ''}
          </span>
        ))}
      </div>
      {firstIssue && <p className={'group-leading-condition ' + firstIssue.state}>{firstIssue.label}</p>}
      <InspectorDisclosure label="Détail des conditions">
        {groups.map(({ state, title, items: entries, Icon }) => (
          <section className={'condition-detail ' + state} key={state}>
            <h4>{title}</h4>
            <ul>{entries.map(({ label }, index) => <li key={index}><Icon size={13} aria-hidden="true" /><span>{label}</span></li>)}</ul>
          </section>
        ))}
      </InspectorDisclosure>
    </section>
  )
}

function GroupInspector({ pairing, students, evaluate, scenarioId, onClose, onRemove, onRotate, onDiscuss }) {
  const { actions } = useWorkspace()
  const result = evaluate(pairing.memberIds, pairing.rotation)
  const canValidate = canConfirmPairing(result, pairing.rotation)
  const members = pairing.memberIds.map((id) => students.find((student) => student.id === id)).filter(Boolean)
  const hostClasses = (side) => [...new Set(members.filter((student) => student.side === side).map((student) => student.className).filter(Boolean))]
  const bercherClasses = hostClasses('bercher')
  const bruggClasses = hostClasses('brugg')
  const hostControl = (label, key, classes) => <label className="host-class-control">{label}<select value={pairing[key] || classes[0] || ''} onChange={(event) => actions.updatePairing(scenarioId, pairing.id, { [key]: event.target.value })}>{classes.map((className) => <option key={className}>{className}</option>)}</select></label>

  return (
    <aside className="pairing-inspector group-inspector" aria-label="Informations du groupe">
      <header><h2>Groupe</h2><button className="icon-button" onClick={onClose} aria-label="Fermer"><X /></button></header>
      <p className="group-inspector-members">{members.map(fullName).join(' · ') || 'Élèves introuvables'}</p>
      <GroupConditionSummary group={pairing} result={result} />
      <DiscussionButton count={getMatchingComments(pairing).length} onClick={() => onDiscuss(pairing.id)} />
      <label className="rotation-control">Rotation<select value={pairing.rotation || ''} onChange={(event) => onRotate(pairing.id, event.target.value)}><option value="">À décider</option><option value="A">Groupe A</option><option value="B">Groupe B</option></select></label>
      <InspectorDisclosure label="Classes d’accueil et note de travail">
        <div className="host-class-grid">
          {hostControl('Classe d’accueil à Bercher', 'bercherHostClass', bercherClasses)}
          {hostControl('Classe d’accueil à Brugg', 'bruggHostClass', bruggClasses)}
          <label className="host-class-control">Note de travail<textarea rows="3" value={pairing.notes || ''} onChange={(event) => actions.updatePairing(scenarioId, pairing.id, { notes: event.target.value })} /></label>
        </div>
      </InspectorDisclosure>
      <div className="inspector-actions">
        <button className="primary-button" disabled={!canValidate && !pairing.locked} onClick={() => actions.updatePairing(scenarioId, pairing.id, { locked: !pairing.locked })}>{pairing.locked ? <Unlock size={17} /> : <Lock size={17} />}{pairing.locked ? 'Déverrouiller' : 'Valider le groupe'}</button>
        <button className="danger-button" onClick={() => onRemove(pairing.id)}><Trash2 size={17} /> Retirer</button>
      </div>
    </aside>
  )
}

function Inspector({ student, pairing, students, scenario, evaluate, onClose, onDecisionChange, onRemove, onRotate, onEditStudent, onDiscussStudent, onDiscussPairing }) {
  if (student) {
    const group = pairing || scenario.pairings.find(({ memberIds }) => memberIds.includes(student.id))
    const result = group ? evaluate(group.memberIds, group.rotation) : null
    return <StudentInspector key={student.id} student={student} students={students} scenario={scenario} result={result} onClose={onClose} onDecisionChange={onDecisionChange} onEdit={onEditStudent} onDiscuss={onDiscussStudent} />
  }
  if (pairing) return <GroupInspector key={pairing.id} pairing={pairing} students={students} evaluate={evaluate} scenarioId={scenario.id} onClose={onClose} onRemove={onRemove} onRotate={onRotate} onDiscuss={onDiscussPairing} />
  return null
}

function BalanceValue({ value, net = false }) {
  const label = net && value > 0 ? `+${value}` : value || '—'
  return <span className={net ? value > 0 ? 'net-positive' : value < 0 ? 'net-negative' : 'net-zero' : ''}>{label}</span>
}

function ClassBalancePanel({ scenario, students }) {
  const [half, setHalf] = useState('first')
  const { balances, undecidedPairings } = useMemo(() => calculateClassBalances(scenario, students), [scenario, students])
  const groups = balances.reduce((map, row) => {
    if (!map.has(row.school)) map.set(row.school, [])
    map.get(row.school).push(row)
    return map
  }, new Map())
  return (
    <section className="class-balance-panel" data-half={half}>
      <header><div><h2>Présence dans les classes</h2><p>Le solde correspond aux arrivées moins les départs. Les élèves qui accueillent sans voyager restent dans leur classe.</p></div></header>
      {undecidedPairings > 0 && <div className="balance-warning"><AlertTriangle /> {undecidedPairings} groupe{undecidedPairings > 1 ? 's ne sont' : ' n’est'} pas encore compté{undecidedPairings > 1 ? 's' : ''}, car le groupe A ou B reste à décider.</div>}
      <div className="balance-switch" role="group" aria-label="Période de présence">
        <button aria-pressed={half === 'first'} onClick={() => setHalf('first')}>Samedi au mercredi</button>
        <button aria-pressed={half === 'second'} onClick={() => setHalf('second')}>Mercredi au dimanche</button>
      </div>
      <div className="balance-table-wrapper"><table className="balance-table">
        <thead><tr><th rowSpan="2">Classe</th><th colSpan="3">Samedi au mercredi</th><th colSpan="3">Mercredi au dimanche</th></tr><tr><th>Partent</th><th>Arrivent</th><th>Solde</th><th>Partent</th><th>Arrivent</th><th>Solde</th></tr></thead>
        {[...groups.entries()].map(([school, rows]) => <tbody key={school}><tr className="balance-school-row" data-school={school}><th colSpan="7">{school}</th></tr>{rows.map((row) => <tr key={row.key}><th>{row.className}</th><td><BalanceValue value={row.first.outgoing} /></td><td><BalanceValue value={row.first.incoming} /></td><td><BalanceValue value={row.first.net} net /></td><td><BalanceValue value={row.second.outgoing} /></td><td><BalanceValue value={row.second.incoming} /></td><td><BalanceValue value={row.second.net} net /></td></tr>)}</tbody>)}
      </table></div>

    </section>
  )
}

export default function MatchingView() {
  const { workspace } = useWorkspace()
  const [groupBy, setGroupBy] = useState('bercher')
  const scenario = workspace.scenarios.find((item) => item.id === workspace.activeScenarioId) || workspace.scenarios[0]
  return scenario ? <ScenarioWorkspace key={scenario.id} scenario={scenario} groupBy={groupBy} setGroupBy={setGroupBy} /> : null
}

function ScenarioWorkspace({ scenario, groupBy, setGroupBy }) {
  const { workspace, actions, user } = useWorkspace()
  const [view, setView] = useState('groups')
  const [query, setQuery] = useState('')
  const [alertsOnly, setAlertsOnly] = useState(false)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [selectedStudentId, setSelectedStudentId] = useState(null)
  const [editingStudentId, setEditingStudentId] = useState(null)
  const [discussionTarget, setDiscussionTarget] = useState(null)
  const [selectedPairingId, setSelectedPairingId] = useState(null)
  const [newGroupRotation, setNewGroupRotation] = useState('A')
  const [suggestionMessage, setSuggestionMessage] = useState('')
  const [removedGroup, setRemovedGroup] = useState(null)
  const [reviewInput, setReviewInput] = useState(null)
  const [scenarioModalOpen, setScenarioModalOpen] = useState(false)
  const activeTab = useRef(null)
  useEffect(() => {
    activeTab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [])
  useEffect(() => {
    if ((!selectedPairingId && !selectedStudentId) || editingStudentId || discussionTarget || reviewInput || scenarioModalOpen) return
    const escape = (event) => {
      if (event.key === 'Escape') {
        setSelectedStudentId(null)
        setSelectedPairingId(null)
      }
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [selectedPairingId, selectedStudentId, editingStudentId, discussionTarget, reviewInput, scenarioModalOpen])
  const assigned = useMemo(() => new Map(scenario.pairings.flatMap((pairing) =>
    pairing.memberIds.map((id) => [id, pairing]))), [scenario.pairings])
  const evaluate = useMemo(() => createPairingEvaluator(workspace.students, scenario), [workspace.students, scenario])
  const rows = useMemo(() => pairingRows(scenario.pairings, workspace.students, evaluate), [scenario.pairings, workspace.students, evaluate])
  const stats = useMemo(() => scenarioStats(scenario, workspace.students, evaluate), [scenario, workspace.students, evaluate])
  const filteredRows = rows.filter(({ members, result, pairing }) =>
    (!alertsOnly || !canConfirmPairing(result, pairing.rotation))
    && (!query.trim() || members.some((student) => matchesStudent(student, query))))
  const selectedPairing = selectedStudentId ? assigned.get(selectedStudentId) : scenario.pairings.find((pairing) => pairing.id === selectedPairingId)
  const selectedStudent = workspace.students.find((student) => student.id === selectedStudentId)
  const editingStudent = workspace.students.find((student) => student.id === editingStudentId)
  const discussionStudent = discussionTarget?.studentId
    ? workspace.students.find(({ id }) => id === discussionTarget.studentId)
    : null
  const discussionGroup = discussionTarget?.scenarioId === scenario.id
    ? scenario.pairings.find(({ id }) => id === discussionTarget.pairingId)
    : null
  const discussionEntity = discussionStudent || discussionGroup
  const discussStudent = (studentId) => setDiscussionTarget({ studentId })
  const discussPairing = (pairingId) => setDiscussionTarget({ scenarioId: scenario.id, pairingId })
  const selectStudent = (student) => {
    if (!selectedIds.has(student.id) && (assigned.has(student.id) || !isMaintainedInScenario(student, scenario))) return
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(student.id)) next.delete(student.id)
      else next.add(student.id)
      return next
    })
  }
  const selectPairing = (id) => { setSelectedPairingId(id); setSelectedStudentId(null) }
  const inspectPairMember = (id, pairingId) => { setSelectedStudentId(id); setSelectedPairingId(pairingId) }
  const closeInspector = () => { setSelectedStudentId(null); setSelectedPairingId(null) }
  const changeView = (next) => {
    closeInspector()
    setView(next)
  }
  const showGroups = () => {
    setAlertsOnly(false)
    setQuery('')
    changeView('groups')
  }
  const changeStudentDecision = (student, decision) => {
    if (decision === 'declined' && assigned.has(student.id)
      && !window.confirm(`Retirer ${fullName(student)} de son groupe dans « ${scenario.name} » ?`)) return
    actions.setScenarioStudentDecision(scenario.id, student, decision)
    if (decision === 'declined') {
      setSelectedIds((current) => { const next = new Set(current); next.delete(student.id); return next })
    }
  }
  const createGroup = () => {
    const members = [...selectedIds]
    if (!canAppendPairings(scenario, [{ memberIds: members }], workspace.students)) return
    const selectedStudents = members.map((id) => workspace.students.find((student) => student.id === id)).filter(Boolean)
    const pairingId = actions.addPairing(scenario.id, members, newGroupRotation, {
      bercherHostClass: selectedStudents.find((student) => student.side === 'bercher' && hostCapacity(student))?.className || '',
      bruggHostClass: selectedStudents.find((student) => student.side === 'brugg' && hostCapacity(student))?.className || '',
    })
    setSelectedIds(new Set())
    showGroups()
    selectPairing(pairingId)
    setSuggestionMessage('Appairage créé dans le groupe ' + newGroupRotation + '.')
    requestAnimationFrame(() => document.querySelector('.pairing-row.selected')?.scrollIntoView({ block: 'nearest' }))
    setRemovedGroup(null)
  }
  const applyReview = (pairings) => {
    if (reviewInput.scenario !== scenario || reviewInput.students !== workspace.students
      || !canAppendPairings(scenario, pairings, workspace.students, true)) {
      return 'Le scénario a changé. Rouvrez l’appairage automatique pour recalculer les propositions.'
    }
    actions.addPairings(scenario.id, pairings, reviewInput.scenario, reviewInput.students)
    setReviewInput(null)
    setRemovedGroup(null)
    setSelectedIds(new Set())
    showGroups()
    setSuggestionMessage(`${pairings.length} ${pairings.length === 1 ? 'groupe validé' : 'groupes validés'}.`)
  }
  const removeGroup = (id) => {
    const index = scenario.pairings.findIndex((pairing) => pairing.id === id)
    if (index === -1) return
    setRemovedGroup({ scenarioId: scenario.id, pairing: scenario.pairings[index], index })
    actions.removePairing(scenario.id, id)
    if (selectedPairingId === id) closeInspector()
    setSuggestionMessage('Appairage retiré. Les fiches sont conservées.')
  }
  const restoreGroup = () => {
    if (!canAppendPairings(scenario, [removedGroup.pairing], workspace.students)) {
      setSuggestionMessage('Le groupe ne peut plus être rétabli. Vérifiez que ses élèves sont disponibles.')
    } else {
      actions.restorePairing(scenario.id, removedGroup.pairing, removedGroup.index)
      setSuggestionMessage('Groupe rétabli.')
    }
    setRemovedGroup(null)
  }
  const newScenario = () => setScenarioModalOpen(true)
  const canCreate = canAppendPairings(scenario, [{ memberIds: [...selectedIds] }], workspace.students)
  const rotatePairing = (id, rotation) => {
    const pairing = scenario.pairings.find((item) => item.id === id)
    if (!pairing || pairing.rotation === rotation) return
    const unlock = pairing.locked && !canConfirmPairing(evaluate(pairing.memberIds, rotation), rotation)
    actions.updatePairing(scenario.id, id, { rotation, ...(unlock ? { locked: false } : {}) })
  }
  const restored = removedGroup && scenario.pairings.some(({ id }) => id === removedGroup.pairing.id)
  const placing = view === 'place'
  const selection = workspace.students.filter(({ id }) => selectedIds.has(id))
  const selectionChanged = selection.some((student) => assigned.has(student.id) || !isMaintainedInScenario(student, scenario))
  const preview = canCreate ? evaluate([...selectedIds], newGroupRotation) : null
  const tabs = [
    ['groups', 'Groupes A et B', UsersRound],
    ['place', 'Placer les élèves', UserPlus],
    ['balance', 'Présence par classe', CalendarDays],
  ]
  return (
    <div className="view matching-view">
      <div className="view-heading">
        <h1>Appairages</h1>
        <div className="button-row">
          <button className="secondary-button" onClick={newScenario}><Plus size={18} /> Nouveau scénario</button>
          <button className="primary-button" onClick={() => setReviewInput({ scenario, students: workspace.students })}><Sparkles size={18} /> Appairage automatique</button>
        </div>
      </div>
      <div className="scenario-overview">
        <div className="scenario-tabs" role="group" aria-label="Scénarios">
          {workspace.scenarios.map((item) => (
            <button key={item.id} ref={item.id === scenario.id ? activeTab : null} className={item.id === scenario.id ? 'active' : ''} aria-pressed={item.id === scenario.id}
              onClick={() => { if (item.id !== scenario.id) actions.setActiveScenario(item.id) }}>
              <span className="scenario-tab-copy"><strong>{item.name}</strong><small>{item.createdBy ? 'Créé par ' + item.createdBy : 'Créateur non indiqué'}</small></span>
              {item.status === 'validated' && <Lock size={14} aria-label="Validé" />}
            </button>
          ))}
        </div>
        <div className="scenario-totals">
          <button onClick={showGroups}><UsersRound />{stats.assigned} apparié{stats.assigned > 1 ? 's' : ''}</button>
          <button onClick={() => changeView('place')}><UserPlus />{stats.unassigned} à placer</button>
          <button className={stats.alertCount ? 'has-alerts' : ''} title="Appairages qui ne peuvent pas être validés"
            aria-pressed={view === 'groups' && alertsOnly} onClick={() => {
              setQuery('')
              setAlertsOnly(view !== 'groups' || !alertsOnly)
              changeView('groups')
            }}><AlertTriangle />{stats.alertCount} alerte{stats.alertCount > 1 ? 's' : ''}</button>
        </div>
      </div>
      <div className="matching-toolbar">
        <div className="matching-tabs" role="group" aria-label="Vue du scénario">
          {tabs.map(([key, label, Icon]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => changeView(key)}>
              <Icon size={18} aria-hidden="true" />{label}
            </button>
          ))}
        </div>
        {view === 'groups' && <div className="pair-filters">
          <label className="search-field"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Rechercher un élève ou une classe dans les groupes"
            placeholder="Élève ou classe" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <select value={groupBy} onChange={(event) => setGroupBy(event.target.value)} aria-label="Regrouper les appairages par classe" title="Regrouper les appairages par classe">
            <option value="bercher">Classes de Bercher</option><option value="brugg">Classes de Brugg</option>
          </select>
        </div>}
      </div>
      {suggestionMessage && !restored && <div className="suggestion-result"><span role="status">{suggestionMessage}</span>
        {removedGroup && <button className="text-button" onClick={restoreGroup}>Annuler la suppression</button>}
        <button className="icon-button small" onClick={() => { setSuggestionMessage(''); setRemovedGroup(null) }} aria-label="Fermer le résultat"><X /></button>
      </div>}
      {view === 'groups' && <>
        {(query.trim() || alertsOnly) && <div className="filter-summary">
          <span role="status">{alertsOnly ? 'Validation impossible · ' : ''}{filteredRows.length} sur {rows.length} appairage{rows.length > 1 ? 's' : ''}</span>
          <button className="text-button" onClick={showGroups}><X size={15} />Tout afficher</button>
        </div>}
        <PairingBoard rows={filteredRows} filtered={!!query.trim() || alertsOnly} groupBy={groupBy}
          selectedPairingId={selectedPairingId} onSelect={selectPairing} onInspectStudent={inspectPairMember}
          onRemove={removeGroup} onDiscuss={discussPairing} onDiscussStudent={discussStudent} onRotate={rotatePairing}
          onPlace={(rotation) => { setNewGroupRotation(rotation); changeView('place') }} />
      </>}
      <div className="placement-view" hidden={!placing}>
        <div className="placement-strip">
          <div className="placement-selection">
            {!selection.length ? <strong>Cochez au moins un élève de chaque école.</strong> :
              selection.map((student) => <button key={student.id} onClick={() => selectStudent(student)} aria-label={'Désélectionner ' + fullName(student)}>
                {fullName(student)} <X size={14} /></button>)}
            {selection.length > 0 && !canCreate && <span>{selectionChanged ? 'Désélectionnez les élèves déjà placés ou refusés.' : 'Choisissez un élève de l’autre école.'}</span>}
          </div>
          <div className="new-group-controls">
            <select aria-label="Placer dans le groupe" value={newGroupRotation} onChange={(event) => setNewGroupRotation(event.target.value)}>
              <option value="A">Groupe A · Brugg d’abord</option><option value="B">Groupe B · Bercher d’abord</option>
            </select>
            <button className="primary-button" disabled={!canCreate} onClick={createGroup}><Plus size={16} />Créer</button>
          </div>
          {preview && <div className="placement-check" role="status">
            {canConfirmPairing(preview, newGroupRotation) ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            {preview.score} % · {preview.conflicts[0] || preview.warnings[0] || 'Conditions respectées'}
          </div>}
        </div>
        <div className="placement-lists">
          {['bercher', 'brugg'].map((side) => <StudentRail key={side} side={side} title={side === 'bercher' ? 'Bercher' : 'Brugg'}
            students={workspace.students.filter((student) => student.side === side)} scenario={scenario} assigned={assigned}
            selectedIds={selectedIds} inspectedId={selectedStudentId} onSelect={selectStudent}
            onDiscuss={discussStudent} onInspect={(id) => inspectPairMember(id, assigned.get(id)?.id || null)} />)}
        </div>
      </div>
      {view === 'balance' && <ClassBalancePanel scenario={scenario} students={workspace.students} />}
      <Inspector student={selectedStudent} pairing={selectedPairing} students={workspace.students} scenario={scenario} evaluate={evaluate}
        onClose={closeInspector} onDecisionChange={changeStudentDecision} onEditStudent={setEditingStudentId}
        onDiscussStudent={discussStudent} onDiscussPairing={discussPairing} onRemove={removeGroup} onRotate={rotatePairing} />
      {editingStudent && <StudentDrawer student={editingStudent} students={workspace.students} onClose={() => setEditingStudentId(null)} onSave={(student) => {
        actions.updateStudent(student)
        setEditingStudentId(null)
      }} />}
      {discussionEntity && (
        <MatchingDiscussion
          subject={discussionStudent ? fullName(discussionStudent) : discussionGroup.memberIds.map((id) => fullName(workspace.students.find((student) => student.id === id))).filter(Boolean).join(' · ') || 'Groupe'}
          comments={getMatchingComments(discussionEntity)}
          onAdd={(text) => actions.addMatchingComment(discussionTarget, text)}
          onRemove={discussionStudent ? (id) => actions.deleteStudentComment(discussionStudent.id, id) : undefined}
          onClose={() => setDiscussionTarget(null)}
        />
      )}
      {reviewInput && <MatchingReviewModal students={reviewInput.students} scenario={reviewInput.scenario} onClose={() => setReviewInput(null)} onApply={applyReview} />}
      {scenarioModalOpen && <ScenarioModal initialName={`Proposition ${workspace.scenarios.length + 1}`} initialCreatedBy={accountLabel(user?.email)} onClose={() => setScenarioModalOpen(false)} onSave={({ name, createdBy }) => { actions.addScenario(name, createdBy); setScenarioModalOpen(false) }} />}
    </div>
  )
}
