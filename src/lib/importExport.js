import * as XLSX from '@e965/xlsx'
import { normalizeWorkspace } from '../data/demoData.js'
import { createNameResolver, fullName, getCorrespondentStatus, hostCapacity, isStudentEnrollmentComplete, normalizeSchool } from './compatibility.js'
import { calculateClassMovementDetails } from './classBalance.js'
import { getScenarioDecision } from './scenarioParticipation.js'

const yes = (value) => value === true || ['OUI', 'YES', '1', 'VRAI'].includes(String(value || '').trim().toUpperCase())
const clean = (value) => String(value ?? '').trim()
const no = (value) => value === false || clean(value).toUpperCase() === 'NON'
const hostingCapacityColumn = 'Nombre maximal de correspondants à héberger'
const gender = (value) => {
  const normalized = clean(value).toLowerCase()
  if (['f', 'fille', 'female', 'féminin', 'feminin'].includes(normalized)) return 'female'
  if (['g', 'm', 'garçon', 'garcon', 'male', 'masculin'].includes(normalized)) return 'male'
  return 'unspecified'
}

const participation = (value, canHost) => {
  const normalized = clean(value).toLowerCase()
  if (normalized === 'host_only' || /ne veut pas|ne voyage pas|accueille uniquement/.test(normalized)) return 'host_only'
  if (normalized === 'travel_no_host' || /ne peut (?:pas )?accueillir|accueil impossible|sans (?:pouvoir )?accueillir/.test(normalized) || no(canHost)) return 'travel_no_host'
  return 'exchange_and_host'
}

const conditionType = (value) => {
  const normalized = clean(value).toLowerCase()
  if (normalized === 'regular_only' || normalized.includes('correspondant uniquement') || normalized.includes('correspondant actuel uniquement')) return 'regular_only'
  if (normalized === 'different_only' || normalized.includes('autre personne')) return 'different_only'
  if (normalized === 'named_only' || normalized.includes('personne précise') || normalized.includes('personne precise')) return 'named_only'
  return 'none'
}

const valueFrom = (row, ...keys) => keys.map((key) => row[key]).find((value) => value !== undefined && value !== '') ?? ''

const studentFromModernRow = (row) => {
  const name = clean(valueFrom(row, 'Nom et prénom', 'Élève'))
  if (!name) return null
  const schoolValue = clean(valueFrom(row, 'Établissement', 'Filière'))
  const className = clean(row.Classe)
  const side = ['VP', 'VG', 'Bercher'].includes(schoolValue) || /^11V[PG]/i.test(className) ? 'bercher' : 'brugg'
  const normalizedParticipation = participation(row.Participation, row['Peut accueillir'])
  const normalizedCondition = conditionType(valueFrom(row, 'Condition partenaire', 'Condition'))
  const groupCondition = clean(valueFrom(row, 'Condition de groupe', 'Groupe indispensable')).toUpperCase().match(/(?:GROUPE\s*)?([AB])\b/)?.[1] || ''
  const normalizedGender = gender(row.Genre)
  const student = {
    id: crypto.randomUUID(),
    side,
    name,
    firstName: '',
    lastName: '',
    school: normalizeSchool(schoolValue, className, side),
    className,
    gender: normalizedGender,
    participation: normalizedParticipation,
    conditionType: normalizedCondition,
    namedPartner: clean(valueFrom(row, 'Personne demandée', 'Personne précise')),
    regularCorrespondents: clean(valueFrom(row, 'Correspondants habituels', 'Correspondant actuel')),
    canHost: normalizedParticipation !== 'travel_no_host',
    hostCapacity: row[hostingCapacityColumn],
    acceptsOtherGender: yes(row['Autre sexe accepté']),
    requiredRotation: groupCondition,
    otherInfo: clean(row['Autres infos utiles']),
    notes: '',
    animals: '',
    groupPreference: '',
    studentPhone: clean(row['Téléphone élève']),
    parentPhone: clean(row['Téléphone parents']),
    address: clean(row.Adresse),
    domicile: clean(row.Domicile),
    sharePhones: true,
    status: 'review',
  }
  return { ...student, status: isStudentEnrollmentComplete(student) ? 'complete' : 'review' }
}

const studentFromLegacy = (row, side, start) => {
  const name = clean(row[start + 1])
  if (!name) return null
  const parts = name.split(/\s+/)
  return {
    id: crypto.randomUUID(),
    side,
    name,
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' '),
    school: normalizeSchool(side === 'bercher' ? '' : clean(row[start + 2]), clean(row[start + 2]), side),
    className: clean(row[start + 2]),
    gender: gender(row[start]),
    participation: 'exchange_and_host',
    conditionType: 'none',
    namedPartner: '',
    regularCorrespondents: clean(row[start + 3]),
    canHost: true,
    acceptsOtherGender: yes(row[start + 5]),
    animals: '',
    requiredRotation: '',
    legacyRotation: clean(row[start + 8]).toUpperCase(),
    groupPreference: '',
    notes: clean(row[start + 6]),
    studentPhone: '',
    parentPhone: '',
    address: '',
    domicile: '',
    sharePhones: true,
    status: 'review',
    assignmentHint: clean(row[start + 7]),
    legacyImport: true,
  }
}

const normalizedName = (student) => fullName(student).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

export async function importLegacyWorkbook(file, currentWorkspace) {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  const modernRows = XLSX.utils.sheet_to_json(sheet, { defval: '' })
  const exchangeDecisions = {}
  const modernStudents = modernRows.map((row) => {
    const student = studentFromModernRow(row)
    if (student) {
      const value = row['Échange maintenu']
      if (yes(value)) exchangeDecisions[student.id] = 'maintained'
      else if (no(value)) exchangeDecisions[student.id] = 'declined'
    }
    return student
  }).filter(Boolean)
  if (modernStudents.length) {
    const stamp = new Date().toISOString()
    const scenarioId = crypto.randomUUID()
    return normalizeWorkspace({
      ...currentWorkspace,
      students: modernStudents,
      scenarios: [{ id: scenarioId, name: 'Import Excel', status: 'draft', createdAt: stamp, updatedAt: stamp, pairings: [], exchangeDecisions }],
      activeScenarioId: scenarioId,
      activity: [{ id: crypto.randomUUID(), at: stamp, text: `${modernStudents.length} élèves importés depuis le nouveau format Excel.` }],
    })
  }
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
  const imported = []
  for (const row of rows.slice(3)) {
    const bercher = studentFromLegacy(row, 'bercher', 2)
    const brugg = studentFromLegacy(row, 'brugg', 14)
    if (bercher) imported.push(bercher)
    if (brugg) imported.push(brugg)
  }
  if (!imported.length) throw new Error('Aucun élève reconnu. Le fichier attendu contient les deux tableaux à partir de la ligne 4.')

  const byName = new Map(imported.map((student) => [normalizedName(student), student]))
  const paired = new Set()
  const pairings = []
  for (const source of imported) {
    if (!source.assignmentHint || paired.has(source.id)) continue
    const key = source.assignmentHint.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
    const target = byName.get(key)
    if (!target || target.side === source.side || paired.has(target.id)) continue
    pairings.push({
      id: crypto.randomUUID(),
      memberIds: [source.id, target.id],
      rotation: source.legacyRotation || target.legacyRotation || '',
      locked: false,
      notes: 'Importé du classeur — à valider.',
    })
    paired.add(source.id)
    paired.add(target.id)
  }

  const stamp = new Date().toISOString()
  return normalizeWorkspace({
    ...currentWorkspace,
    students: imported,
    scenarios: [{ id: crypto.randomUUID(), name: 'Import Excel', status: 'draft', createdAt: stamp, updatedAt: stamp, pairings }],
    activeScenarioId: null,
    activity: [{ id: crypto.randomUUID(), at: stamp, text: `${imported.length} élèves importés; ${pairings.length} appairages exacts récupérés.` }],
  })
}

const download = (blob, filename) => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 0)
}

export function exportJson(workspace) {
  download(new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' }), `rotations-${workspace.meta.schoolYear}.json`)
}

export async function importJson(file) {
  return normalizeWorkspace(JSON.parse(await file.text()))
}

export function buildStudentsWorkbook(workspace) {
  const scenario = workspace.scenarios.find((item) => item.id === workspace.activeScenarioId) || workspace.scenarios[0]
  const resolveName = createNameResolver(workspace.students)
  const decisionLabels = { maintained: 'OUI', declined: 'NON', pending: '' }
  const labels = {
    exchange_and_host: 'Participe — accueil possible',
    travel_no_host: 'Participe — accueil impossible',
    host_only: 'Ne voyage pas — peut accueillir',
  }
  const rows = workspace.students.map((student) => ({
    'Nom et prénom': fullName(student),
    Établissement: schoolLabelForExport(student.school),
    Classe: student.className,
    Genre: student.gender,
    Participation: labels[student.participation],
    'Peut accueillir': hostCapacity(student) > 0 ? 'OUI' : 'NON',
    [hostingCapacityColumn]: hostCapacity(student),
    'Autre sexe accepté': student.acceptsOtherGender ? 'OUI' : 'NON',
    'Correspondant actuel': student.regularCorrespondents,
    'Correspondant ajouté': getCorrespondentStatus(student, workspace.students, resolveName).state === 'found' ? 'OUI' : 'NON',
    'Condition partenaire': conditionLabelForExport(student.conditionType),
    'Personne demandée': student.namedPartner,
    'Condition de groupe': student.requiredRotation || '',
    'Échange maintenu': decisionLabels[getScenarioDecision(student, scenario)],
    'Scénario de la décision': scenario?.name || '',
    'Autres infos utiles': student.otherInfo || [student.animals && `Animaux : ${student.animals}`, student.groupPreference && `Souhait de regroupement : ${student.groupPreference}`, student.notes].filter(Boolean).join('\n'),
    'Téléphone élève': student.studentPhone,
    'Téléphone parents': student.parentPhone,
    Adresse: student.address,
    Domicile: student.domicile,
  }))
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Inscriptions')
  return workbook
}

export function exportStudentsXlsx(workspace) {
  XLSX.writeFile(buildStudentsWorkbook(workspace), `inscriptions-${workspace.meta.schoolYear}.xlsx`)
}

const schoolLabelForExport = (school) => school === 'Bezirksschule' ? 'Bez' : school === 'Sekundarschule' ? 'Sek' : school

const conditionLabelForExport = (condition) => ({
  none: 'Libre',
  regular_only: 'Correspondant actuel uniquement',
  different_only: 'Autre personne que le correspondant',
  named_only: 'Personne précise uniquement',
}[condition] || 'Libre')

const genderLabelForExport = (genderValue) => ({ female: 'Fille', male: 'Garçon' }[genderValue] || 'Non renseigné')
const safeFilename = (value) => clean(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scenario'
const namesForExport = (students) => students.length ? students.map(fullName).join('\n') : '—'

const titleStyle = { font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 14 }, fill: { fgColor: { rgb: '117A8B' } }, alignment: { horizontal: 'center', vertical: 'center' } }
const sectionStyle = { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: '1E91A0' } }, alignment: { horizontal: 'center', vertical: 'center' } }
const secondarySectionStyle = { font: { bold: true, color: { rgb: '843D29' } }, fill: { fgColor: { rgb: 'FFE9E2' } }, alignment: { horizontal: 'center', vertical: 'center' } }
const headerStyle = { font: { bold: true, color: { rgb: '334967' } }, fill: { fgColor: { rgb: 'EAF3F7' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true } }
const cellStyle = { alignment: { vertical: 'top', wrapText: true } }

const applyStyle = (sheet, range, style) => {
  const decoded = XLSX.utils.decode_range(range)
  for (let row = decoded.s.r; row <= decoded.e.r; row += 1) {
    for (let column = decoded.s.c; column <= decoded.e.c; column += 1) {
      const address = XLSX.utils.encode_cell({ r: row, c: column })
      if (!sheet[address]) sheet[address] = { t: 's', v: '' }
      sheet[address].s = style
    }
  }
}

const scenarioColumns = [
  ['Appairage', 13],
  ['Nom et prénom', 29],
  ['École', 13],
  ['Filière', 12],
  ['Classe', 12],
  ['Genre', 16],
  ['Souhaite voyager', 20],
  ['Peut accueillir', 18],
  ['Places d’accueil', 19],
  ['Autre sexe accepté', 23],
  ['Groupe imposé', 18],
  ['Condition de partenaire', 30],
  ['Personne demandée', 28],
  ['Correspondants habituels', 34],
  ['Décision dans le scénario', 28],
  ['Adresse', 30],
  ['Domicile', 24],
  ['Téléphone élève', 22],
  ['Téléphone parents', 22],
  ['Autres infos utiles', 46],
  ['Classe d’accueil', 18],
  ['Validé', 12],
  ['Note d’appairage', 40],
]

const rotationSheets = [
  { rotation: 'A', title: 'Groupe A', schedule: 'Brugg du samedi au mercredi · Bercher du mercredi au dimanche', prefix: 'A', color: '#087681' },
  { rotation: 'B', title: 'Groupe B', schedule: 'Bercher du samedi au mercredi · Brugg du mercredi au dimanche', prefix: 'B', color: '#973D0C' },
  { title: 'À décider', schedule: 'Groupe A ou B à attribuer', prefix: 'D', color: '#475B74' },
]

const yesNo = (value) => value === true ? 'Oui' : value === false ? 'Non' : ''
const decisionLabel = { maintained: 'Maintenu', declined: 'Refusé', pending: 'À décider' }

function scenarioMemberRow(code, member, pairing, members, scenario) {
  if (!member) return [code, 'Fiche élève introuvable']
  const capacity = hostCapacity(member)
  const bercher = member.side === 'bercher'
  const hostClass = (bercher ? pairing.bercherHostClass : pairing.bruggHostClass)
    || members.find((student) => student?.side === member.side)?.className || ''
  return [
    code, fullName(member), bercher ? 'Bercher' : 'Brugg', schoolLabelForExport(member.school),
    member.className, genderLabelForExport(member.gender),
    yesNo(member.participation !== 'host_only'), yesNo(capacity > 0), capacity,
    yesNo(member.acceptsOtherGender), member.requiredRotation, conditionLabelForExport(member.conditionType),
    member.namedPartner, member.regularCorrespondents, decisionLabel[getScenarioDecision(member, scenario)],
    member.address, member.domicile, clean(member.studentPhone), clean(member.parentPhone),
    member.otherInfo || [member.animals && `Animaux : ${member.animals}`, member.groupPreference && `Souhait de regroupement : ${member.groupPreference}`, member.notes].filter(Boolean).join('\n'),
    hostClass, yesNo(Boolean(pairing.locked)), pairing.notes,
  ]
}

export async function buildScenarioWorkbook(workspace, scenario) {
  const { default: writeExcelFile } = await import('write-excel-file/universal-single-thread')
  const byId = new Map(workspace.students.map((student) => [student.id, student]))
  const sheets = []

  for (const { rotation, title, schedule, prefix, color } of rotationSheets) {
    const pairings = scenario.pairings.filter((pairing) => rotation
      ? pairing.rotation === rotation : !['A', 'B'].includes(pairing.rotation))
    if (!rotation && !pairings.length) continue

    const data = [
      [{ value: title, columnSpan: 2, textColor: color, fontWeight: 'bold', fontSize: 14, height: 25 },
        null, { value: scenario.name, columnSpan: 6, textColor: color, fontWeight: 'bold' }],
      [null, null, { value: schedule, columnSpan: 6, textColor: '#475B74', height: 20 }],
      scenarioColumns.map(([value]) => ({
        value, fontWeight: 'bold', textColor: '#FFFFFF', backgroundColor: color, alignVertical: 'center', wrap: true, height: 29,
      })),
    ]

    for (const [index, pairing] of pairings.entries()) {
      const code = prefix + (index + 1)
      const members = pairing.memberIds.map((id) => byId.get(id))
      const ordered = [
        ...members.filter((member) => member?.side === 'bercher'),
        ...members.filter((member) => member?.side === 'brugg'),
        ...members.filter((member) => !['bercher', 'brugg'].includes(member?.side)),
      ]
      for (const [memberIndex, member] of ordered.entries()) {
        const values = scenarioMemberRow(code, member, pairing, members, scenario)
        const lineCount = Math.max(...values.map((value, column) =>
          String(value ?? '').split(/\r?\n/).reduce((total, line) =>
            total + Math.max(1, Math.ceil(line.length / (scenarioColumns[column][1] - 4))), 0)))
        const height = Math.min(408, 8 + 15 * lineCount)
        data.push(scenarioColumns.map((_, column) => ({
          value: values[column] ?? '',
          fontWeight: column < 2 ? 'bold' : undefined,
          backgroundColor: index % 2 === 0 ? '#F0F4F7' : undefined,
          topBorderColor: memberIndex === 0 && index > 0 ? '#D0DCE4' : undefined,
          wrap: true,
          alignVertical: 'center',
          height,
        })))
      }
    }

    sheets.push({
      sheet: title,
      data,
      columns: scenarioColumns.map(([, width]) => ({ width })),
      stickyColumnsCount: 2,
      stickyRowsCount: 3,
      showGridLines: false,
      autoFilter: { from: { row: 3, column: 1 }, to: { row: data.length, column: scenarioColumns.length } },
    })
  }
  return writeExcelFile(sheets, { fontFamily: 'Calibri', fontSize: 11 }).toArrayBuffer()
}

export async function exportScenarioXlsx(workspace, scenario) {
  const bytes = await buildScenarioWorkbook(workspace, scenario)
  download(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${safeFilename(scenario.name)}.xlsx`)
}

export function buildClassBalanceWorkbook(workspace, scenario) {
  const { classes, undecidedPairings } = calculateClassMovementDetails(scenario, workspace.students)
  const rows = [[`Mouvements des classes — ${scenario.name}`, '', '', '', '', '', '', ''], ['', '', '1re partie de la semaine', '', '', '2e partie de la semaine', '', ''], ['Établissement', 'Classe', 'Élèves absents', 'Élèves supplémentaires', 'Solde', 'Élèves absents', 'Élèves supplémentaires', 'Solde']]
  for (const row of classes) {
    rows.push([
      schoolLabelForExport(row.school),
      row.className,
      namesForExport(row.first.outgoing),
      namesForExport(row.first.incoming),
      row.first.net > 0 ? `+${row.first.net} élève${row.first.net > 1 ? 's' : ''}` : row.first.net < 0 ? `${row.first.net} élève${row.first.net < -1 ? 's' : ''}` : '0 élève',
      namesForExport(row.second.outgoing),
      namesForExport(row.second.incoming),
      row.second.net > 0 ? `+${row.second.net} élève${row.second.net > 1 ? 's' : ''}` : row.second.net < 0 ? `${row.second.net} élève${row.second.net < -1 ? 's' : ''}` : '0 élève',
    ])
  }
  if (undecidedPairings) rows.push(['', '', `Attention : ${undecidedPairings} groupe${undecidedPairings > 1 ? 's ne sont' : ' n’est'} pas compté${undecidedPairings > 1 ? 's' : ''} car le bloc A/B n’est pas défini.`, '', '', '', '', ''])
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  sheet['!merges'] = [XLSX.utils.decode_range('A1:H1'), XLSX.utils.decode_range('C2:E2'), XLSX.utils.decode_range('F2:H2')]
  sheet['!cols'] = [{ wch: 20 }, { wch: 15 }, { wch: 31 }, { wch: 31 }, { wch: 14 }, { wch: 31 }, { wch: 31 }, { wch: 14 }]
  sheet['!rows'] = [{ hpt: 26 }, { hpt: 22 }, { hpt: 32 }, ...Array.from({ length: Math.max(rows.length - 3, 1) }, () => ({ hpt: 44 }))]
  sheet['!autofilter'] = { ref: `A3:H${Math.max(rows.length, 3)}` }
  applyStyle(sheet, 'A1:H1', titleStyle)
  applyStyle(sheet, 'C2:E2', sectionStyle)
  applyStyle(sheet, 'F2:H2', secondarySectionStyle)
  applyStyle(sheet, 'A3:H3', headerStyle)
  applyStyle(sheet, `A4:H${Math.max(rows.length, 4)}`, cellStyle)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'Mouvements des classes')
  return workbook
}

export function exportClassBalanceXlsx(workspace, scenario) {
  XLSX.writeFile(buildClassBalanceWorkbook(workspace, scenario), `${safeFilename(scenario.name)}-mouvements-classes.xlsx`)
}
