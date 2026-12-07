import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as reports from '../src/cabinets/branch-reports.ts'
import { projectView } from '../src/cabinets/access.ts'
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
