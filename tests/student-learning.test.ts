import assert from 'node:assert/strict'
import test from 'node:test'
import { homeworkFilter, studentHomework, studentWeek } from '../src/cabinets/student-learning.ts'
import type { Homework, Lesson, Submission } from '../src/cabinets/model.ts'

test('homework filters keep linked work accessible and only flag actionable items overdue', () => {
  const due = '2026-12-05T08:00:00Z'
  const now = Date.parse('2026-12-07T00:00:00Z')
  const makeTask = (id: string, dueAt = due): Homework => ({
    id, dueAt, title: id, body: 'Учебное задание', groupId: 'group', authorId: 'teacher',
  })
  const makeAnswer = (homeworkId: string, status: Submission['status']): Submission => ({
    id: 'answer-' + homeworkId, homeworkId, status, studentId: 'student', body: 'Ответ', updatedAt: due, reviewedBy: status === 'submitted' ? undefined : 'mira',
  })
  const data = {
    homework: [makeTask('done'), makeTask('review'), makeTask('late'), makeTask('revise'), makeTask('future', '2026-12-09T00:00:00Z')],
    submissions: [makeAnswer('done', 'accepted'), makeAnswer('review', 'submitted'), makeAnswer('revise', 'revise'), { ...makeAnswer('future', 'accepted'), reviewedBy: undefined }],
  }

  const upcoming = studentHomework(data, 'upcoming', null, now)
  assert.deepEqual(upcoming.map(item => item.task.id), ['future'])
  assert.equal(upcoming[0].answer, undefined)
  const past = studentHomework(data, 'past', null, now)
  assert.deepEqual(past.map(item => item.overdue), [false, true, true, false])
  const linked = studentHomework(data, 'upcoming', 'late', now)
  assert.deepEqual(linked.map(item => item.task.id), ['future', 'late'])
  assert.equal(homeworkFilter('unknown'), 'all')
})

test('the student week starts on Monday in Kazakhstan and includes cancellations, not draft lessons', () => {
  const lesson = (id: string, startsAt: string, status: Lesson['status'] = 'scheduled'): Lesson => ({
    id, startsAt, status, title: id, body: '', groupId: 'group',
  })
  const lessons = [
    lesson('next', '2026-12-13T19:00:00Z'),
    lesson('sunday', '2026-12-13T18:59:00Z', 'cancelled'),
    lesson('draft', '2026-12-07T10:00:00Z', 'draft'),
    lesson('monday', '2026-12-06T19:00:00Z'),
    lesson('previous', '2026-12-06T18:59:00Z'),
  ]
  const now = Date.parse('2026-12-06T20:00:00Z')
  const current = studentWeek(lessons, '2026-02-30', now)
  assert.equal(current.start, '2026-12-07')
  assert.equal(current.end, '2026-12-13')
  assert.deepEqual(current.lessons.map(item => item.id), ['monday', 'sunday'])
  assert.deepEqual(studentWeek(lessons, '2026-12-16', now).lessons.map(item => item.id), ['next'])
})
