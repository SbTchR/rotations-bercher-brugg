import { isMaintainedInScenario } from './scenarioParticipation.js'

const blankHalf = () => ({ outgoing: 0, incoming: 0, net: 0 })

const classKey = (student) => `${student.side}|${student.school}|${student.className}`

const naturalCompare = (left, right) => left.localeCompare(right, 'fr-CH', { numeric: true, sensitivity: 'base' })

export function calculateClassBalances(scenario, students) {
  const byId = new Map(students.map((student) => [student.id, student]))
  const rows = new Map()
  const ensureStudentClass = (student) => {
    if (!student?.className) return null
    const key = classKey(student)
    if (!rows.has(key)) rows.set(key, {
      key,
      side: student.side,
      school: student.school,
      className: student.className,
      first: blankHalf(),
      second: blankHalf(),
    })
    return rows.get(key)
  }
  students.forEach(ensureStudentClass)

  let undecidedPairings = 0
  for (const pairing of scenario?.pairings || []) {
    if (!pairing.rotation) {
      undecidedPairings += 1
      continue
    }
    const members = pairing.memberIds.map((id) => byId.get(id)).filter((student) => student && isMaintainedInScenario(student, scenario))
    const bercher = members.filter((student) => student.side === 'bercher')
    const brugg = members.filter((student) => student.side === 'brugg')
    if (!bercher.length || !brugg.length) continue

    const bercherHostClass = pairing.bercherHostClass || bercher[0].className
    const bruggHostClass = pairing.bruggHostClass || brugg[0].className
    const bercherHostStudent = bercher.find((student) => student.className === bercherHostClass) || bercher[0]
    const bercherHost = rows.get(`${bercherHostStudent.side}|${bercherHostStudent.school}|${bercherHostClass}`) || ensureStudentClass(bercherHostStudent)
    const bruggHostStudent = brugg.find((student) => student.className === bruggHostClass) || brugg[0]
    const bruggHost = rows.get(`${bruggHostStudent.side}|${bruggHostStudent.school}|${bruggHostClass}`) || ensureStudentClass(bruggHostStudent)

    const bercherTravelHalf = pairing.rotation === 'A' ? 'first' : 'second'
    const bruggTravelHalf = pairing.rotation === 'A' ? 'second' : 'first'
    const bercherTravelers = bercher.filter((student) => student.participation !== 'host_only')
    const bruggTravelers = brugg.filter((student) => student.participation !== 'host_only')

    for (const [travelers, half] of [[bercherTravelers, bercherTravelHalf], [bruggTravelers, bruggTravelHalf]]) {
      for (const student of travelers) {
        const row = ensureStudentClass(student)
        if (row) row[half].outgoing += 1
      }
    }
    if (bruggHost) bruggHost[bercherTravelHalf].incoming += bercherTravelers.length
    if (bercherHost) bercherHost[bruggTravelHalf].incoming += bruggTravelers.length
  }

  const balances = [...rows.values()].map((row) => ({
    ...row,
    first: { ...row.first, net: row.first.incoming - row.first.outgoing },
    second: { ...row.second, net: row.second.incoming - row.second.outgoing },
  })).sort((left, right) => {
    const sideOrder = left.side === right.side ? 0 : left.side === 'bercher' ? -1 : 1
    return sideOrder || naturalCompare(left.school, right.school) || naturalCompare(left.className, right.className)
  })

  return { balances, undecidedPairings }
}

export function calculateClassMovementDetails(scenario, students) {
  const byId = new Map(students.map((student) => [student.id, student]))
  const rows = new Map()
  const ensureClass = (student, forcedClassName = student?.className) => {
    if (!student || !forcedClassName) return null
    const key = `${student.side}|${student.school}|${forcedClassName}`
    if (!rows.has(key)) rows.set(key, {
      key,
      side: student.side,
      school: student.school,
      className: forcedClassName,
      first: { outgoing: [], incoming: [] },
      second: { outgoing: [], incoming: [] },
    })
    return rows.get(key)
  }
  students.forEach((student) => ensureClass(student))

  let undecidedPairings = 0
  for (const pairing of scenario?.pairings || []) {
    if (!pairing.rotation) {
      undecidedPairings += 1
      continue
    }
    const members = pairing.memberIds.map((id) => byId.get(id)).filter((student) => student && isMaintainedInScenario(student, scenario))
    const bercher = members.filter((student) => student.side === 'bercher')
    const brugg = members.filter((student) => student.side === 'brugg')
    if (!bercher.length || !brugg.length) continue

    const bercherTravelHalf = pairing.rotation === 'A' ? 'first' : 'second'
    const bruggTravelHalf = pairing.rotation === 'A' ? 'second' : 'first'
    const bercherHostClass = pairing.bercherHostClass || bercher[0].className
    const bruggHostClass = pairing.bruggHostClass || brugg[0].className
    const bercherHostStudent = bercher.find((student) => student.className === bercherHostClass) || bercher[0]
    const bercherHost = ensureClass(bercherHostStudent, bercherHostClass)
    const bruggHostStudent = brugg.find((student) => student.className === bruggHostClass) || brugg[0]
    const bruggHost = ensureClass(bruggHostStudent, bruggHostClass)
    const bercherTravelers = bercher.filter((student) => student.participation !== 'host_only')
    const bruggTravelers = brugg.filter((student) => student.participation !== 'host_only')

    for (const student of bercherTravelers) {
      ensureClass(student)?.[bercherTravelHalf].outgoing.push(student)
      bruggHost?.[bercherTravelHalf].incoming.push(student)
    }
    for (const student of bruggTravelers) {
      ensureClass(student)?.[bruggTravelHalf].outgoing.push(student)
      bercherHost?.[bruggTravelHalf].incoming.push(student)
    }
  }

  const classes = [...rows.values()].map((row) => ({
    ...row,
    first: { ...row.first, net: row.first.incoming.length - row.first.outgoing.length },
    second: { ...row.second, net: row.second.incoming.length - row.second.outgoing.length },
  })).sort((left, right) => {
    const sideOrder = left.side === right.side ? 0 : left.side === 'bercher' ? -1 : 1
    return sideOrder || naturalCompare(left.school, right.school) || naturalCompare(left.className, right.className)
  })

  return { classes, undecidedPairings }
}
