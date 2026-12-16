import * as XLSX from '@e965/xlsx'
import { describe, expect, it } from 'vitest'
import { createBlankWorkspace } from '../data/demoData.js'
import { buildClassBalanceWorkbook, buildScenarioWorkbook, buildStudentsWorkbook, importJson, importLegacyWorkbook } from './importExport.js'

describe('modern Excel import', () => {
  it('imports detailed conditions from one row per pupil', async () => {
    const sheet = XLSX.utils.json_to_sheet([
      {
        'Nom et prénom': 'Léa Martin',
        Établissement: 'VP',
        Classe: '11VP1',
        Genre: 'Fille',
        Participation: 'Aimerait participer mais ne peut pas accueillir',
        'Autre sexe accepté': 'NON',
        'Correspondants habituels': 'Nora Keller, Zoé Weber, Léa Müller',
        'Condition partenaire': 'Personne précise uniquement',
        'Personne demandée': 'Nora Keller',
        'Condition de groupe': 'B',
        'Autres infos utiles': 'Allergie aux chats',
        'Échange maintenu': 'OUI',
      },
    ])
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, sheet, 'Inscriptions')
    const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })
    const file = { arrayBuffer: async () => bytes }
    const result = await importLegacyWorkbook(file, createBlankWorkspace())
    expect(result.students).toHaveLength(1)
    expect(result.students[0]).toMatchObject({
      name: 'Léa Martin',
      school: 'VP',
      gender: 'female',
      participation: 'travel_no_host',
      canHost: false,
      hostCapacity: 0,
      acceptsOtherGender: false,
      conditionType: 'named_only',
      namedPartner: 'Nora Keller',
      regularCorrespondents: 'Nora Keller, Zoé Weber, Léa Müller',
      requiredRotation: 'B',
      otherInfo: 'Allergie aux chats',
      status: 'complete',
    })
    expect(result.scenarios[0].exchangeDecisions).toEqual({ [result.students[0].id]: 'maintained' })
    expect(result.students[0]).not.toHaveProperty('active')
  })

  it('preserves hosting places in Excel and JSON and defaults old enrolling families to one place', async () => {
    const workspace = createBlankWorkspace()
    workspace.students = [
      { id: 'b1', side: 'bercher', name: 'Léa Martin', school: 'VP', className: '11VP1', gender: 'female', hostCapacity: 3 },
      { id: 'r1', side: 'brugg', name: 'Nora Keller', school: 'Bezirksschule', className: 'B1', gender: 'female' },
      { id: 'r2', side: 'brugg', name: 'Zoé Weber', school: 'Sekundarschule', className: 'S1', gender: 'female', participation: 'travel_no_host' },
    ]
    const workbook = buildStudentsWorkbook(workspace)
    const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })
    const excel = await importLegacyWorkbook({ arrayBuffer: async () => bytes }, createBlankWorkspace())
    const json = await importJson({ text: async () => JSON.stringify(workspace) })
    expect(excel.students.map(({ hostCapacity }) => hostCapacity)).toEqual([3, 1, 0])
    expect(json.students.map(({ hostCapacity }) => hostCapacity)).toEqual([3, 1, 0])
    expect(json.students.map(({ id }) => id)).toEqual(['b1', 'r1', 'r2'])
  })

  it('écrit des feuilles filtrables avec une ligne par élève et conserve les groupes à décider', async () => {
    const workspace = createBlankWorkspace()
    workspace.students = [
      { id: 'b1', side: 'bercher', name: 'Léa Martin', school: 'VP', className: '11VP1', gender: 'female', participation: 'host_only', hostCapacity: 2, acceptsOtherGender: false, requiredRotation: 'A', studentPhone: '079 111 11 11', parentPhone: '+41 79 222 22 22', address: 'Rue du Lac 1', domicile: 'Bercher', otherInfo: 'Chien à la maison' },
      { id: 'r1', side: 'brugg', name: 'Nora Keller', school: 'Bezirksschule', className: 'B1', gender: 'female', participation: 'travel_no_host', conditionType: 'named_only', namedPartner: 'Léa Martin' },
      { id: 'r2', side: 'brugg', name: 'Zoé Weber', school: 'Bezirksschule', className: 'B2', gender: 'female' },
    ]
    const scenario = { name: 'Essai A-B', exchangeDecisions: { b1: 'maintained' }, pairings: [
      { memberIds: ['r1', 'b1', 'r2'], rotation: 'A', locked: true, bruggHostClass: 'B2', notes: 'Arrivée à confirmer' },
      { memberIds: ['absent'], rotation: '' },
    ] }
    const before = structuredClone({ workspace, scenario })
    const bytes = await buildScenarioWorkbook(workspace, scenario)
    const read = XLSX.read(bytes, { type: 'array', bookFiles: true })
    expect(read.SheetNames).toEqual(['Groupe A', 'Groupe B', 'À décider'])
    const sheet = read.Sheets['Groupe A']
    const rows = XLSX.utils.sheet_to_json(sheet, { range: 2 })
    expect(rows.map((row) => [row.Appairage, row['Nom et prénom']])).toEqual([
      ['A1', 'Léa Martin'], ['A1', 'Nora Keller'], ['A1', 'Zoé Weber'],
    ])
    expect(rows[0]).toMatchObject({
      'Souhaite voyager': 'Non', 'Peut accueillir': 'Oui', 'Places d’accueil': 2,
      'Autre sexe accepté': 'Non', 'Groupe imposé': 'A', 'Décision dans le scénario': 'Maintenu',
      'Autres infos utiles': 'Chien à la maison', 'Note d’appairage': 'Arrivée à confirmer',
      'Téléphone élève': '079 111 11 11', 'Téléphone parents': '+41 79 222 22 22',
      Adresse: 'Rue du Lac 1', Domicile: 'Bercher', Validé: 'Oui',
    })
    expect(rows[1]).toMatchObject({
      'Souhaite voyager': 'Oui', 'Peut accueillir': 'Non', 'Places d’accueil': 0,
      'Personne demandée': 'Léa Martin', 'Classe d’accueil': 'B2',
    })
    expect(sheet['!autofilter'].ref).toBe('A3:W6')
    expect(read.Sheets['Groupe B'].A3.v).toBe('Appairage')
    expect(read.Sheets['À décider'].B4.v).toBe('Fiche élève introuvable')
    const sheetXml = new TextDecoder().decode(read.files['xl/worksheets/sheet1.xml'].content)
    expect(sheetXml).toMatch(/<pane\b[^>]*xSplit="2"[^>]*>/)
    expect(sheetXml).toMatch(/<pane\b[^>]*ySplit="3"[^>]*>/)
    expect({ workspace, scenario }).toEqual(before)
  })

  it('construit un export des mouvements avec les noms des élèves', () => {
    const workspace = createBlankWorkspace()
    workspace.students = [
      { id: 'b1', side: 'bercher', name: 'Léa Martin', school: 'VP', className: '11VP1', gender: 'female' },
      { id: 'r1', side: 'brugg', name: 'Nora Keller', school: 'Bezirksschule', className: 'B1', gender: 'female' },
    ]
    const workbook = buildClassBalanceWorkbook(workspace, { name: 'Essai A-B', pairings: [{ id: 'p1', memberIds: ['b1', 'r1'], rotation: 'A' }] })
    const sheet = workbook.Sheets['Mouvements des classes']
    expect(sheet.C4.v).toContain('Léa Martin')
    expect(sheet.G4.v).toContain('Nora Keller')
    expect(sheet.C4.v).not.toContain('11VP1')
    expect(sheet.G4.v).not.toContain('B1')
    expect(sheet.E4.v).toBe('-1 élève')
  })
})
