import { fullName } from './compatibility.js'

const collator = new Intl.Collator('fr-CH', { numeric: true, sensitivity: 'base' })
const classOf = (student) => student.className?.trim() || 'Sans classe'
const compareClasses = (a, b) => Number(a === 'Sans classe') - Number(b === 'Sans classe') || collator.compare(a, b)
export const byStudentName = (a, b) => collator.compare(fullName(a), fullName(b))

const searchable = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
export const matchesStudent = (student, query) => searchable(fullName(student) + ' ' + classOf(student)).includes(searchable(query))

export function studentsByClass(students) {
  const groups = new Map()
  for (const student of students) {
    const name = classOf(student)
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(student)
  }
  return [...groups].sort(([a], [b]) => compareClasses(a, b))
    .map(([name, members]) => [name, members.sort(byStudentName)])
}

// Sort copies only. The saved order is also used to determine the default host class.
export function pairingRows(pairings, students, evaluate) {
  const byId = new Map(students.map((student) => [student.id, student]))
  return pairings.map((pairing) => {
    const members = pairing.memberIds.map((id) => byId.get(id)).filter(Boolean)
    const sideMembers = (side) => members.filter((student) => student.side === side)
      .sort((a, b) => compareClasses(classOf(a), classOf(b)) || byStudentName(a, b))
    return {
      pairing, members, bercher: sideMembers('bercher'), brugg: sideMembers('brugg'),
      result: evaluate(pairing.memberIds, pairing.rotation),
    }
  })
}

export function groupPairingRows(rows, side) {
  const groups = new Map()
  for (const row of rows) {
    // A trio spanning two classes gets a single, explicit heading and is counted once.
    const classes = [...new Set(row[side].map(classOf))]
    const label = classes.join(' + ') || 'Sans classe'
    if (!groups.has(label)) groups.set(label, [])
    groups.get(label).push(row)
  }
  const other = side === 'bercher' ? 'brugg' : 'bercher'
  const names = (row) => [...row[side], ...row[other]].map(fullName).join(' · ')
  return [...groups].sort(([a], [b]) => compareClasses(a, b))
    .map(([label, items]) => [label, items.sort((a, b) => collator.compare(names(a), names(b)))])
}

export function pairingCount(rows) {
  const pairs = rows.filter(({ pairing }) => pairing.memberIds.length === 2).length
  const trios = rows.filter(({ pairing }) => pairing.memberIds.length === 3).length
  const other = rows.length - pairs - trios
  const count = (n, name) => n + ' ' + name + (n > 1 ? 's' : '')
  return [pairs && count(pairs, 'binôme'), trios && count(trios, 'trinôme'), other && count(other, 'groupe')]
    .filter(Boolean).join(' · ') || '0 binôme'
}
