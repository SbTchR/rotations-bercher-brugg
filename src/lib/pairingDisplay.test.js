import { describe, expect, it } from 'vitest'
import { createPairingEvaluator, scenarioStats } from './compatibility.js'
import { groupPairingRows, matchesStudent, pairingCount, pairingRows, studentsByClass } from './pairingDisplay.js'

const students = [
  ['a', 'Zoé', '11VP2'], ['b', 'Élise', '11VP2'], ['c', 'Max', '11VP10'], ['d', 'Ari', ''],
  ['e', 'Reto', 'B1'], ['f', 'Léon', 'B2'], ['g', 'André', 'B1'], ['h', 'Jan', 'B3'],
].map(([id, name, className], i) => ({ id, name, className, side: i < 4 ? 'bercher' : 'brugg' }))
const pairings = [['f', 'c'], ['e', 'a'], ['h', 'b', 'g']].map((memberIds, id) => ({ id, memberIds, rotation: 'A' }))
const rows = pairingRows(pairings, students, createPairingEvaluator(students))

describe('Présentation des appairages', () => {
  it('classe naturellement puis par nom et conserve l’ordre enregistré', () => {
    const before = structuredClone({ students, pairings })
    const groups = groupPairingRows(rows, 'bercher')
    expect(groups.map(([label]) => label)).toEqual(['11VP2', '11VP10'])
    expect(groups[0][1].map(({ pairing }) => pairing.id)).toEqual([2, 1])
    expect(studentsByClass(students.slice(0, 4)).map(([k, list]) => [k, list.map(s => s.name)])).toEqual([
      ['11VP2', ['Élise', 'Zoé']], ['11VP10', ['Max']], ['Sans classe', ['Ari']],
    ])
    expect({ students, pairings }).toEqual(before)
  })
  it('montre un trinôme de deux classes une seule fois, avec les deux classes', () => {
    const groups = groupPairingRows(rows, 'brugg')
    expect(groups.map(([label]) => label)).toEqual(['B1', 'B1 + B3', 'B2'])
    expect(groups.flatMap(([, list]) => list)).toHaveLength(3)
    expect(rows[2].brugg.map(s => s.name)).toEqual(['André', 'Jan'])
    expect(pairingCount(rows)).toBe('2 binômes · 1 trinôme')
  })
  it('retrouve une ligne entière par le nom ou la classe de chaque partenaire', () => {
    for (const term of ['ANDRE', 'b 3', 'Éli', 'Jan']) {
      const filtered = rows.filter(({ members }) => members.some(s => matchesStudent(s, term)))
      expect(filtered).toEqual([rows[2]])
    }
  })
  it('garde visibles les groupes incomplets sans classe ou fiche', () => {
    const broken = pairingRows([{ memberIds: ['missing', 'e'] }], students, createPairingEvaluator(students))
    expect(groupPairingRows(broken, 'bercher')).toEqual([['Sans classe', broken]])
    expect(broken[0].result.conflicts.length).toBeGreaterThan(0)
  })
})

it('compte les appairages impossibles à valider même si le seul obstacle est l’accueil ou la rotation', () => {
  const pupils = students.map(s => ({ ...s, acceptsOtherGender: true, canHost: s.id !== 'a' }))
  const scenario = { pairings: [
    { memberIds: ['a', 'e'], rotation: 'A' },
    { memberIds: ['b', 'f'], rotation: '' },
    { memberIds: ['c', 'g'], rotation: 'B' },
  ] }
  expect(scenarioStats(scenario, pupils).alertCount).toBe(2)
})
