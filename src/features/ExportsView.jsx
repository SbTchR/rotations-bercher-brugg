import { ContactRound, Download, FileJson, FileSpreadsheet, Upload, UsersRound, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useWorkspace } from '../context/WorkspaceContext'

export default function ExportsView() {
  const { workspace, actions } = useWorkspace()
  const jsonRef = useRef(null)
  const [scenarioExport, setScenarioExport] = useState('idle')
  const [scenarioId, setScenarioId] = useState(workspace.activeScenarioId || workspace.scenarios[0]?.id || '')
  useEffect(() => {
    if (!workspace.scenarios.some((scenario) => scenario.id === scenarioId)) setScenarioId(workspace.activeScenarioId || workspace.scenarios[0]?.id || '')
  }, [workspace.scenarios, workspace.activeScenarioId, scenarioId])
  const scenario = workspace.scenarios.find((item) => item.id === scenarioId) || workspace.scenarios[0]
  const downloadScenario = async () => {
    setScenarioExport('working')
    try {
      const { exportScenarioXlsx } = await import('../lib/importExport')
      await exportScenarioXlsx(workspace, scenario)
      setScenarioExport('idle')
    } catch {
      setScenarioExport('error')
    }
  }
  return (
    <div className="view exports-view">
      <div className="view-heading"><div><h1>Exports</h1><p>Préparez les listes de travail et conservez une sauvegarde complète hors ligne.</p></div></div>
      <div className="export-list">
        <article><span className="export-icon"><FileSpreadsheet /></span><div><h2>Inscriptions complètes</h2><p>Toutes les fiches et coordonnées, avec les décisions du scénario actif dans Appairages.</p></div><button className="secondary-button" onClick={async () => { const { exportStudentsXlsx } = await import('../lib/importExport'); exportStudentsXlsx(workspace) }}><Download size={17} /> Excel</button></article>
        <div className="scenario-export"><label>Scénario à exporter<select value={scenario?.id || ''} onChange={(event) => setScenarioId(event.target.value)}>{workspace.scenarios.map((item) => <option key={item.id} value={item.id}>{item.name}{item.createdBy ? ` — créé par ${item.createdBy}` : ''}</option>)}</select></label></div>
        <article className="scenario-export"><span className="export-icon"><ContactRound /></span><div><h2>Scénario d’appairage</h2><p>Une feuille par groupe et une ligne par élève, avec les coordonnées et les conditions de participation dans des colonnes distinctes.</p>{scenarioExport === 'error' && <p role="alert">L’export Excel a échoué. Réessayez dans un instant.</p>}</div><button className="secondary-button" onClick={downloadScenario} disabled={!scenario || scenarioExport === 'working'}><Download size={17} /> {scenarioExport === 'working' ? 'Préparation…' : 'Excel'}</button></article>
        <article className="scenario-export"><span className="export-icon"><UsersRound /></span><div><h2>Mouvements des classes</h2><p>Départs, arrivées et solde par classe pour chaque partie de la semaine.</p></div><button className="secondary-button" onClick={async () => { const { exportClassBalanceXlsx } = await import('../lib/importExport'); exportClassBalanceXlsx(workspace, scenario) }} disabled={!scenario}><Download size={17} /> Excel</button></article>
        <article><span className="export-icon"><FileJson /></span><div><h2>Sauvegarde de tous les scénarios et des fiches</h2><p>Copie complète et réimportable de l’espace de travail. À conserver dans un emplacement privé.</p><input ref={jsonRef} hidden type="file" accept="application/json,.json" onChange={async (event) => { const file = event.target.files?.[0]; event.target.value = ''; if (!file) return; const { importJson } = await import('../lib/importExport'); const next = await importJson(file); if (window.confirm('Remplacer l’espace actuel par cette sauvegarde JSON ?')) actions.replaceWorkspace(next, `Sauvegarde restaurée: ${file.name}`) }} /></div><div className="button-row"><button className="secondary-button" onClick={() => jsonRef.current?.click()}><Upload size={17} /> Restaurer</button><button className="secondary-button" onClick={async () => { const { exportJson } = await import('../lib/importExport'); exportJson(workspace) }}><Download size={17} /> JSON</button></div></article>
      </div>
      <div className="warning-box privacy-export"><ShieldCheck /><div><strong>Attention aux données personnelles</strong><p>Les fichiers téléchargés quittent l’espace sécurisé. Ne les placez pas dans le dépôt GitHub Pages et partagez-les uniquement par les canaux scolaires prévus.</p></div></div>
    </div>
  )
}
