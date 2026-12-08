import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as reports from '../src/cabinets/branch-reports.ts'
import { projectView } from '../src/cabinets/access.ts'
import { networkReport } from '../src/cabinets/network-report.ts'
import { seedData } from '../src/cabinets/seed.ts'
import { createCabinetStore } from '../src/cabinets/store.ts'

test('branch reports use Kazakhstan dates, completed reviews, branch payments and explicit absences', () => {
  const data = seedData(new Date('2026-12-06T18:00:00Z'))
  data.lessons.push({ id: 'second-absence', groupId: 'evening', title: 'Practice', body: '', startsAt: '2026-12-02T19:30:00Z', status: 'completed' })
  data.attendance.push({ studentId: 'aliya', lessonId: 'second-absence', status: 'absent' })
  data.submissions.push({ id: 'rated', studentId: 'ayan', homeworkId: 'reading-task', body: 'Answer', score: 80,
    status: 'accepted', updatedAt: '2026-12-04T19:00:00Z', reviewedBy: 'mira' })
  data.billingPeriods = [
    { id: 'p1', studentId: 'ayan', startsOn: '2026-12-01', endsOn: '2026-12-31', dueOn: '2026-12-04', amount: 15000, paused: false, createdAt: '2026-12-01T06:00:00Z' },
    { id: 'p2', studentId: 'other-student', startsOn: '2026-12-01', endsOn: '2026-12-31', dueOn: '2026-12-04', amount: 25000, paused: false, createdAt: '2026-12-01T06:00:00Z' },
  ]
  data.payments = [
    { id: 'payment-a', periodId: 'p1', amount: 8000, receivedOn: '2026-12-05' },
    { id: 'payment-b', periodId: 'p2', amount: 25000, receivedOn: '2026-12-05' },
  ]
  const view = projectView(data, 'manager')
  const report = reports.branchReport(view, '2026-12-03', '2026-12-05')
  assert.equal(report.completedLessons, 2)
  assert.equal(report.paymentTotal, 8000)
  assert.equal(report.groups[0]?.average, 80)
  assert.equal(report.teachers.find(item => item.id === 'mira')?.reviewed, 1)
  assert.equal(reports.repeatedAbsences(view, '2026-12-01', '2026-12-06')[0]?.studentId, 'aliya')
  assert.ok(reports.toCsv([['=untrusted', 'two;"fields"', 80]]).includes('"\'=untrusted";"two;""fields""";"80"'))
})

test('student feedback is restricted to the author and branch manager', async () => {
  const store = createCabinetStore('branch-feedback')
  const feedback = { type: 'feedback', id: 'feedback-1', category: 'schedule', rating: 4, body: 'Удобное расписание.' } as const
  await assert.rejects(store.run('teacher', feedback), /недоступно/i)
  await assert.rejects(store.run('student', { ...feedback, rating: 6 }), /оценк/i)
  await store.run('student', feedback)
  await store.run('student', feedback)
  const item = (await store.read('manager')).feedback![0]
  assert.equal(item.rating, 4)
  assert.equal((await store.read('manager')).feedback!.length, 1)
  assert.deepEqual((await store.read('teacher')).feedback, [])
  await assert.rejects(store.run('student', { type: 'feedback-reviewed', id: item.id }), /недоступно/i)
  await store.run('manager', { type: 'feedback-reviewed', id: item.id })
  assert.ok((await store.read('student')).feedback?.[0]?.reviewedAt)
  await store.close()
})

test('repeated absence requires two explicit absences at completed lessons', () => {
  const data = seedData(new Date('2026-12-06T18:00:00Z'))
  const original = data.lessons.find(item => item.id === 'reading')!
  data.lessons = [
    { ...original, id: 'first', startsAt: '2026-12-02T08:00:00Z' },
    { ...original, id: 'late', startsAt: '2026-12-03T08:00:00Z' },
    { ...original, id: 'sick', startsAt: '2026-12-04T08:00:00Z' },
    { ...original, id: 'last', startsAt: '2026-12-05T08:00:00Z' },
    { ...original, id: 'scheduled', startsAt: '2026-12-06T08:00:00Z', status: 'scheduled' },
  ]
  data.attendance = [
    { studentId: 'aliya', lessonId: 'first', status: 'absent' },
    { studentId: 'aliya', lessonId: 'late', status: 'late' },
    { studentId: 'aliya', lessonId: 'last', status: 'absent' },
    { studentId: 'ayan', lessonId: 'first', status: 'absent' },
    { studentId: 'ayan', lessonId: 'sick', status: 'sick' },
    { studentId: 'ayan', lessonId: 'scheduled', status: 'absent' },
  ]
  assert.deepEqual(reports.repeatedAbsences(projectView(data, 'manager'), '2026-12-01', '2026-12-07'), [
    { studentId: 'aliya', count: 2, latest: '2026-12-05T08:00:00Z' },
  ])
})

test('journal completeness counts illness and unmarked roster places separately from attendance', () => {
  const data = seedData(new Date('2026-12-06T18:00:00Z'))
  const original = data.lessons.find(item => item.id === 'reading')!
  data.users.push({ ...data.users.find(item => item.id === 'ayan')!, id: 'empty-mark', name: 'Учебный профиль' })
  data.enrollments = [
    { studentId: 'ayan', groupId: original.groupId, startedAt: '2026-11-30T10:00:00Z', endedAt: '2026-12-04T07:00:00Z' },
    { studentId: 'aliya', groupId: original.groupId, startedAt: '2026-11-30T10:00:00Z' },
    { studentId: 'empty-mark', groupId: original.groupId, startedAt: '2026-12-02T09:00:00Z' },
  ]
  data.lessons = [
    { ...original, startsAt: '2026-12-03T08:00:00Z' },
    { ...original, id: 'not-completed', status: 'scheduled', startsAt: '2026-12-04T08:00:00Z' },
    { ...original, id: 'cancelled', status: 'cancelled', startsAt: '2026-12-05T08:00:00Z' },
  ]
  data.attendance = [
    { studentId: 'ayan', lessonId: original.id, status: 'late' },
    { studentId: 'aliya', lessonId: original.id, status: 'sick' },
    { studentId: 'aliya', lessonId: 'not-completed', status: 'absent' },
    { studentId: 'aliya', lessonId: 'cancelled', status: 'absent' },
  ]
  const manager = reports.branchReport(projectView(data, 'manager'), '2026-12-01', '2026-12-07')
  assert.deepEqual([manager.attended, manager.marks, manager.recordedMarks, manager.expectedMarks], [1, 1, 2, 3])
  assert.deepEqual(manager.groups.map(({ recordedMarks, expectedMarks }) => [recordedMarks, expectedMarks]), [[2, 3]])
  const network = networkReport(projectView(data, 'admin'), '2026-12-01', '2026-12-07')
  assert.deepEqual(
    network.branches.map(({ id, attended, marks, recordedMarks, expectedMarks }) => [id, attended, marks, recordedMarks, expectedMarks]),
    [['north', 1, 1, 2, 3], ['east', 0, 0, 0, 0], ['west', 0, 0, 0, 0]],
  )
})
