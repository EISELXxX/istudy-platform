import assert from 'node:assert/strict'
import test from 'node:test'
import { attendanceRoster } from '../src/cabinets/attendance-roster.ts'
import type { Data, Lesson, User } from '../src/cabinets/model.ts'

const lesson = { id: 'past', groupId: 'first-group', startsAt: '2026-12-04T12:00:00.000Z' }
const branch = 'north'
const group = { id: lesson.groupId, title: 'Вечерняя', branchId: branch, courseId: 'pre-ielts', level: 'B1', teacherId: 'mira' } as const
const student = (id: string, branchId = branch): User => ({ id, name: 'Ученик ' + id, role: 'student', branchId, status: 'active' })

function state(...users: User[]): Pick<Data, 'users' | 'groups' | 'enrollments' | 'attendance'> {
  return { users, groups: [group, { ...group, id: 'second-group' }], enrollments: [], attendance: [] }
}

function at(other: Partial<Pick<Lesson, 'id' | 'groupId' | 'startsAt'>> = {}) {
  return { ...lesson, ...other }
}

test('attendance uses the exact class time, including same-day enrollments and transfers', () => {
  const data = state(student('eligible'), student('late-enrollment'), student('transfer'), student('former'))
  data.enrollments = [
    { studentId: 'eligible', groupId: group.id, startedAt: '2026-12-04T17:00:00+05:00' },
    { studentId: 'late-enrollment', groupId: group.id, startedAt: '2026-12-04T12:01:00.000Z' },
    { studentId: 'transfer', groupId: group.id, startedAt: '2026-12-03T12:00:00.000Z', endedAt: lesson.startsAt },
    { studentId: 'transfer', groupId: 'second-group', startedAt: lesson.startsAt },
    { studentId: 'former', groupId: group.id, startedAt: '2026-12-03T12:00:00.000Z', endedAt: '2026-12-05T12:00:00.000Z' },
  ]

  assert.deepEqual(attendanceRoster(data, lesson), [
    { id: 'eligible', name: 'Ученик eligible' }, { id: 'former', name: 'Ученик former' },
  ])
  assert.deepEqual(attendanceRoster(data, at({ id: 'replacement', groupId: 'second-group' })).map(member => member.id), ['transfer'])
  assert.deepEqual(attendanceRoster(data, at({ id: 'upcoming', startsAt: '2026-12-06T12:00:00.000Z' })).map(member => member.id),
    ['eligible', 'late-enrollment'])
})

test('existing class marks keep historical participants but add no other class or branch identities', () => {
  const data = state(student('historical'), student('unrelated'), student('other-branch', 'east'), {
    id: 'staff', name: 'Преподаватель', role: 'teacher', branchId: branch,
  })
  data.attendance = [
    { lessonId: lesson.id, studentId: 'historical', status: 'present' },
    { lessonId: 'unrelated-lesson', studentId: 'unrelated', status: 'present' },
    { lessonId: lesson.id, studentId: 'other-branch', status: 'present' },
    { lessonId: lesson.id, studentId: 'staff', status: 'present' },
    { lessonId: lesson.id, studentId: 'deleted', status: 'present' },
  ]

  assert.deepEqual(attendanceRoster(data, lesson), [{ id: 'historical', name: 'Ученик historical' }])
  assert.deepEqual(attendanceRoster(data, at({ groupId: 'missing' })), [])
})
