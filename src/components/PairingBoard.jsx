import {
  AlertTriangle, CheckCircle2, ChevronRight, CircleHelp, CircleX, Info, Link2, Link2Off, Lock, Unlock, X,
} from 'lucide-react'
import { useState } from 'react'
import { canConfirmPairing, fullName } from '../lib/compatibility'
import { getMatchingComments } from '../lib/matchingComments'
import { groupPairingRows, pairingCount } from '../lib/pairingDisplay'
import HostingCue from './HostingCue'
import { DiscussionBadge } from './MatchingDiscussion'

const links = {
  mutual: [Link2, 'Habituels', 'Les correspondants habituels se reconnaissent mutuellement.'],
  different: [Link2Off, 'Autres', 'Un correspondant habituel identifié se trouve hors du groupe.'],
  partial: [Link2, 'Partiel', 'Lien habituel reconnu dans un seul sens ou pour une partie du groupe.'],
  ambiguous: [CircleHelp, 'À préciser', 'Plusieurs élèves peuvent correspondre au nom saisi.'],
  unknown: [CircleHelp, 'Inconnu', 'Il manque un nom ou une fiche pour établir le lien habituel.'],
}

function PairMember({ student, onInspect, onDiscuss }) {
  const count = getMatchingComments(student).length
  const name = fullName(student)
  return (
    <div className="pair-member-line">
      <button type="button" className="pair-member" onClick={() => onInspect(student.id)} title={'Conditions de ' + name}>
        <strong>{name}</strong>
        <span className="pair-member-cues">
          <span className="school-name" data-school={student.school}>{student.className || 'Sans classe'}</span>
          <HostingCue student={student} />
        </span>
      </button>
      {count > 0 && (
        <button type="button" className="member-discussion-badge" aria-label={'Messages de ' + name} draggable={false} onClick={() => onDiscuss(student.id)}>
          <DiscussionBadge count={count} />
        </button>
      )}
    </div>
  )
}

function PairingRow({ row, selected, onSelect, onInspectStudent, onRemove, onDiscuss, onDiscussStudent, onDragStart, onDragEnd }) {
  const { pairing, result, members } = row
  const missing = pairing.memberIds.length - members.length
  const blocked = !canConfirmPairing(result, pairing.rotation)
  const validation = blocked ? 'À revoir' : pairing.locked ? 'Validé' : 'À valider'
  const status = result.conflicts.length ? 'conflict' : blocked ? 'warning' : result.warnings.length ? 'advisory' : 'success'
  const ScoreIcon = { conflict: CircleX, warning: AlertTriangle, advisory: Info, success: CheckCircle2 }[status]
  const shortages = Object.entries(result.hosting).filter(([, capacity]) => !capacity.sufficient)
  const issue = missing > 0 ? 'Fiche introuvable' : !shortages.length && blocked
    ? result.conditions.indispensable.find(({ state }) => state !== 'pass')?.label || 'Choisir le groupe A ou B.'
    : null
  const [LinkIcon, linkLabel, hint] = links[result.usualStatus] || links.unknown
  const groupNames = members.map(fullName).join(', ')
  const commentCount = getMatchingComments(pairing).length
  const open = () => onSelect(pairing.id)
  const renderMembers = (side) => (
    <div className={'pair-side ' + side}>
      {row[side].map((student) => <PairMember key={student.id} student={student}
        onInspect={(id) => onInspectStudent(id, pairing.id)} onDiscuss={onDiscussStudent} />)}
      {!row[side].length && <span className="missing-member">Élève manquant</span>}
    </div>
  )

  return (
    <article className={'pairing-row ' + status + (selected ? ' selected' : '')} aria-label={groupNames || 'Appairage incomplet'}
      draggable onDragStart={(event) => onDragStart(event, pairing.id)} onDragEnd={onDragEnd}>
      {renderMembers('bercher')}
      <button className={'pair-link ' + result.usualStatus} type="button" title={hint} onClick={open} aria-label={'Correspondants · ' + hint}>
        <LinkIcon size={18} aria-hidden="true" />{linkLabel}
      </button>
      {renderMembers('brugg')}
      <button className="pairing-score" type="button" onClick={open}
        title={issue || result.conflicts[0] || result.warnings[0] || 'Voir les conditions'}
        aria-label={`Compatibilité de ${groupNames} · ${result.score} % · ${validation}`}>
        <strong><ScoreIcon size={16} aria-hidden="true" />{result.score} %</strong>
        <small>{pairing.locked ? <Lock size={13} /> : <Unlock size={13} />}{validation}</small>
      </button>
      <div className="pair-actions">
        {commentCount > 0 && <button type="button" className="pairing-discussion-badge" aria-label={'Messages du groupe · ' + groupNames}
          draggable={false} onClick={() => onDiscuss(pairing.id)}><DiscussionBadge count={commentCount} /></button>}
        <button type="button" className="pairing-open" aria-label={'Ouvrir les détails du groupe de ' + groupNames}
          title="Détails et changement de groupe" onClick={open}><ChevronRight size={18} /></button>
        <button type="button" className="pairing-remove" aria-label={'Retirer le groupe de ' + groupNames}
          title="Retirer cet appairage" draggable={false} onClick={() => onRemove(pairing.id)}><X size={16} /></button>
      </div>
      {(issue || shortages.length > 0) && (
        <div className="pair-issues">
          {issue && <span><AlertTriangle size={14} />{issue}</span>}
          {shortages.map(([side, { required, available }]) => (
            <span key={side}><AlertTriangle size={14} />À {side === 'bercher' ? 'Bercher' : 'Brugg'} · {available} place{available > 1 ? 's' : ''} pour {required} visiteur{required > 1 ? 's' : ''}</span>
          ))}
        </div>
      )}
    </article>
  )
}

function RotationBlock({ rotation, rows, groupBy, selectedPairingId, filtered, onPlace, onDrop, onDragHover, dropTarget, ...rowActions }) {
  const [first, second] = rotation === 'A' ? ['Brugg', 'Bercher'] : ['Bercher', 'Brugg']
  const opposite = rotation === 'A' ? 'B' : 'A'
  const titleId = 'rotation-' + (rotation || 'undecided')
  return (
    <section className={'rotation-block ' + titleId + (dropTarget ? ' drop-target' : '')} aria-labelledby={titleId}
      onDragOver={(event) => { event.preventDefault(); onDragHover(rotation) }} onDrop={(event) => onDrop(event, rotation)}>
      <div className="rotation-heading">
        <header className="rotation-header">
          <h2 id={titleId}>{rotation ? 'Groupe ' + rotation : 'À décider'}</h2>
          <strong>{pairingCount(rows)}</strong>
          {rotation && <ul className="rotation-schedule">
            <li><b>À {first}</b> du samedi au mercredi</li>
            <li><b>À {second}</b> du mercredi au dimanche</li>
          </ul>}
          {rotation && <button type="button" className="jump-rotation" aria-label={'Aller au groupe ' + opposite}
            onClick={() => document.getElementById('rotation-' + opposite).closest('section').scrollIntoView({ block: 'start' })}>
            Voir {opposite} {rotation === 'A' ? '↓' : '↑'}
          </button>}
        </header>
        {rows.length > 0 && <div className="pair-columns" aria-hidden="true"><span>Bercher</span><span>Lien</span><span>Brugg</span><span>Score</span></div>}
      </div>
      <div className="pairing-stack">
        {groupPairingRows(rows, groupBy).map(([label, items]) => (
          <section className="pair-class" key={label}>
            <h3>{label}</h3>
            {items.map((row) => <PairingRow key={row.pairing.id} row={row} selected={row.pairing.id === selectedPairingId} {...rowActions} />)}
          </section>
        ))}
        {!rows.length && <div className="empty-block">{filtered ? 'Aucun appairage correspondant.' :
          <><span>Aucun appairage dans le groupe {rotation}.</span><button className="text-button" onClick={() => onPlace(rotation)}>Placer des élèves</button></>}</div>}
      </div>
    </section>
  )
}

export default function PairingBoard({ rows, groupBy, filtered, onRotate, ...actions }) {
  const [dropTarget, setDropTarget] = useState(null)
  const [dragging, setDragging] = useState(null)
  const start = (event, id) => {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', id)
    setDragging(id)
  }
  const end = () => { setDragging(null); setDropTarget(null) }
  const drop = (event, rotation) => {
    event.preventDefault()
    if (dragging) onRotate(dragging, rotation)
    end()
  }
  const rotations = ['A', 'B']
  const pending = rows.filter(({ pairing }) => !rotations.includes(pairing.rotation))
  const block = (rotation, items) => (
    <RotationBlock key={rotation} rotation={rotation} rows={items} groupBy={groupBy} filtered={filtered} {...actions}
      onDrop={drop} onDragStart={start} onDragEnd={end} onDragHover={setDropTarget} dropTarget={!!dragging && dropTarget === rotation} />
  )
  return (
    <div className="rotation-block-grid">
      {pending.length > 0 && block('', pending)}
      {rotations.map((rotation) => block(rotation, rows.filter(({ pairing }) => pairing.rotation === rotation)))}
    </div>
  )
}
