import assert from 'node:assert/strict'
import test from 'node:test'
import { projectView } from '../src/cabinets/access.ts'
import { seedData } from '../src/cabinets/seed.ts'
import { managerAttention, teacherAgenda } from '../src/cabinets/staff-overview.ts'

test('teacher desk chooses the nearest lesson they lead, including a substitute appointment', () => {
  const data = seedData(new Date('2026-12-06T18:00:00Z'))
  const [past, upcoming] = data.lessons
  data.groups.push({ ...data.groups[0], id: 'north-cover-group', teacherId: 'samat' })
  data.lessons = [
    { ...past, startsAt: '2026-12-06T08:00:00Z' },
    { ...upcoming, id: 'other-leader', instructorId: 'samat', startsAt: '2026-12-07T08:00:00Z' },
    { ...upcoming, id: 'my-substitute', groupId: 'north-cover-group', substituteId: 'mira', startsAt: '2026-12-07T10:00:00Z' },
    { ...upcoming, id: 'my-next', startsAt: '2026-12-07T12:00:00Z' },
  ]
  data.attendance = data.attendance.filter(entry => entry.studentId === 'ayan')
  data.submissions = [{
    id: 'zero', homeworkId: 'reading-task', studentId: 'ayan', body: '', status: 'incomplete',
    score: 0, reviewedBy: 'mira', updatedAt: '2026-12-06T09:00:00Z',
  }]
  const dataView = projectView(data, 'teacher')
  const agenda = teacherAgenda(dataView, Date.parse('2026-12-07T07:00:00Z'))
  assert.equal(agenda.next?.id, 'my-substitute')
  assert.equal(dataView.attendanceRosters?.['my-substitute'], undefined)
  assert.deepEqual(agenda.pending.map(item => [item.lesson.id, item.missingMarks, item.tasks.map(task => [task.id, task.remaining])]),
    [['reading', 1, [['reading-task', 1]]]])
})

test('manager desk counts actual new branch leads, unpaid amounts, and incomplete journals', () => {
  const data = seedData(new Date('2026-12-06T18:00:00Z'))
  const inquiry = { name: 'Учебный профиль', note: '', stage: 'new' as const, createdAt: '2026-12-05T08:00:00Z', updatedAt: '2026-12-05T08:00:00Z' }
  data.leads = [
    { ...inquiry, id: 'new-in-branch', branchId: 'north' },
    { ...inquiry, id: 'closed-in-branch', branchId: 'north', stage: 'closed' },
    { ...inquiry, id: 'new-other-branch', branchId: 'east' },
  ]
  data.billingPeriods = [
    { id: 'due', studentId: 'ayan', startsOn: '2026-12-01', endsOn: '2026-12-31', dueOn: '2026-12-04',
      amount: 15000, paused: false, createdAt: '2026-12-01T06:00:00Z' },
  ]
  data.payments = [{ id: 'partial', periodId: 'due', amount: 5000, receivedOn: '2026-12-05' }]
  data.attendance = data.attendance.filter(entry => entry.studentId === 'ayan')

  assert.deepEqual(managerAttention(projectView(data, 'manager'), '2026-12-07'), {
    newLeads: 1,
    overduePeriods: 1,
    overdueAmount: 10000,
    repeatedAbsences: 0,
    incompleteJournals: 1,
    unreadFeedback: 0,
  })
})
