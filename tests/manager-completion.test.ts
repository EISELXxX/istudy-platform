import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as reports from '../src/cabinets/branch-reports.ts'
import { projectView } from '../src/cabinets/access.ts'
import { seedData } from '../src/cabinets/seed.ts'
import { createCabinetStore } from '../src/cabinets/store.ts'

test('only a recorded course completion can be issued once as a branch demo certificate', async () => {
  const store = createCabinetStore('course-certificate')
  const initial = (await store.read('manager')).enrollments.find(entry => entry.studentId === 'ayan')!
  const certificate = { type: 'certificate', studentId: 'ayan', groupId: initial.groupId, enrollmentStartedAt: initial.startedAt } as const
  await assert.rejects(store.run('teacher', certificate), /недоступно/i)
  await assert.rejects(store.run('manager', certificate), /завершение курса/i)
  await assert.rejects(store.run('manager', { ...certificate, studentId: 'other-student' }), /ученик недоступен/i)
  await store.run('manager', { type: 'student', id: 'ayan', name: 'Аян Садыков', status: 'archived', archiveReason: 'completed' })
  await store.run('manager', certificate)
  await store.run('manager', certificate)
  const student = await store.read('student')
  assert.equal(student.certificates?.length, 1)
  assert.equal(student.certificates?.[0]?.courseTitle, 'Pre-IELTS')
  assert.equal(student.certificates?.[0]?.studentName, 'Аян Садыков')
  assert.deepEqual((await store.read('teacher')).certificates, [])
  await store.close()
})

test('retention counts renewed periods only after their observation window and recorded departures separately', () => {
  const data = seedData(new Date('2026-12-06T08:00:00Z'))
  const first = { id: 'period-a', studentId: 'ayan', startsOn: '2026-11-01', endsOn: '2026-11-30',
    dueOn: '2026-11-02', amount: 10000, paused: false, createdAt: '2026-11-01T08:00:00Z' }
  data.billingPeriods = [first,
    { ...first, id: 'period-b', startsOn: '2026-12-04', endsOn: '2026-12-31' },
    { ...first, id: 'period-c', studentId: 'aliya', endsOn: '2026-12-05' },
  ]
  const withdrawn = data.enrollments.find(entry => entry.studentId === 'aliya')!
  withdrawn.endedAt = '2026-11-28T08:00:00Z'
  withdrawn.endReason = 'withdrawn'
  const result = reports.retentionSummary(projectView(data, 'manager'), '2026-11-01', '2026-12-06', '2026-12-08')
  assert.deepEqual(result, { observed: 1, renewed: 1, departures: 1 })
})


test('reassigning a group preserves the instructor of completed lessons in reports', async () => {
  const store = createCabinetStore('historical-instructor')
  await store.run('manager', { type: 'group', id: 'evening', title: 'Evening', teacherId: 'samat', courseId: 'pre-ielts', level: 'B1' })
  const view = await store.read('manager')
  const completed = view.lessons.find(lesson => lesson.id === 'reading')!
  assert.equal(completed.teacherAtTime, 'mira')
  assert.equal(view.lessons.find(lesson => lesson.id === 'listening')?.teacherAtTime, undefined)
  const report = reports.branchReport(view, '2020-01-01', '2099-01-01')
  assert.equal(report.teachers.find(item => item.id === 'mira')?.lessons, 1)
  assert.equal(report.teachers.find(item => item.id === 'samat')?.lessons, 1)
  await store.close()
})
