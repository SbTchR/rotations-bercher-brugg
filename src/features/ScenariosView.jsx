import { AlertTriangle, ChevronRight, Copy, Lock, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import ScenarioModal from '../components/ScenarioModal'
import { useWorkspace } from '../context/WorkspaceContext'
import { accountLabel } from '../lib/accounts'
import { scenarioStats } from '../lib/compatibility'

export default function ScenariosView({ onNavigate }) {
  const { workspace, actions, user } = useWorkspace()
  const [modal, setModal] = useState(null)
  const create = () => setModal({ mode: 'create' })
  const clone = (scenario) => setModal({ mode: 'clone', scenario })
  const remove = (scenario) => {
    if (workspace.scenarios.length === 1) {
      window.alert('Il faut conserver au moins un scénario.')
      return
    }
    if (window.confirm(`Supprimer le scénario « ${scenario.name} » ?\n\nVous pourrez encore annuler cette action depuis la barre du haut.`)) actions.removeScenario(scenario.id)
  }
  const saveScenario = ({ name, createdBy }) => {
    if (modal?.mode === 'clone') actions.cloneScenario(modal.scenario.id, name, createdBy)
    else actions.addScenario(name, createdBy)
    setModal(null)
  }
  return (
    <div className="view scenarios-view">
      <div className="view-heading"><div><h1>Scénarios</h1><p>Les appairages et les décisions de participation sont propres à chaque scénario. Les fiches élèves sont partagées.</p></div><button className="primary-button" onClick={create}><Plus size={18} /> Nouveau scénario</button></div>
      <section className="scenario-list">
        <header><span>Nom</span><span>Progression</span><span>Appairages</span><span>État</span><span /></header>
        {workspace.scenarios.map((scenario) => {
          const stats = scenarioStats(scenario, workspace.students)
          return <article key={scenario.id} className={workspace.activeScenarioId === scenario.id ? 'active' : ''}>
            <div><strong>{scenario.name}</strong><small>{scenario.createdBy ? 'Créé par ' + scenario.createdBy : 'Créateur non indiqué'} · modifié {new Date(scenario.updatedAt).toLocaleDateString('fr-CH')}</small></div>
            <div className="scenario-progress"><i><b style={{ width: `${stats.assigned / Math.max(stats.assigned + stats.unassigned, 1) * 100}%` }} /></i><span>{stats.assigned} placé{stats.assigned > 1 ? 's' : ''} · {stats.unassigned} à placer</span></div>
            <span className="rotation-totals"><span>Groupe A · {stats.groupA}</span><span>Groupe B · {stats.groupB}</span>{stats.undecided > 0 && <span>À décider · {stats.undecided}</span>}</span>
            <span className={`status-label ${scenario.status === 'validated' ? 'success' : stats.alertCount ? 'warning' : ''}`}>{scenario.status === 'validated' ? <><Lock /> Validé</> : stats.alertCount ? <><AlertTriangle /> {stats.alertCount} alerte{stats.alertCount > 1 ? 's' : ''}</> : 'Brouillon'}</span>
            <div className="row-actions"><button className="icon-button" onClick={() => clone(scenario)} title="Dupliquer" aria-label={'Dupliquer '+scenario.name}><Copy /></button><button className="icon-button danger-icon" onClick={() => remove(scenario)} title="Supprimer" aria-label={`Supprimer ${scenario.name}`}><Trash2 /></button><button className="secondary-button compact" onClick={() => { if (workspace.activeScenarioId !== scenario.id) actions.setActiveScenario(scenario.id); onNavigate('matching') }}>Ouvrir <ChevronRight size={16} /></button></div>
          </article>
        })}
      </section>
      {modal && <ScenarioModal title={modal.mode === 'clone' ? 'Dupliquer le scénario' : 'Nouveau scénario'} initialName={modal.mode === 'clone' ? `${modal.scenario.name} — copie` : `Proposition ${workspace.scenarios.length + 1}`} initialCreatedBy={accountLabel(user?.email)} onClose={() => setModal(null)} onSave={saveScenario} />}
    </div>
  )
}
