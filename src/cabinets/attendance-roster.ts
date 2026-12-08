import type { Data, Lesson, User } from './model.ts'

export type AttendanceParticipant = Pick<User, 'id' | 'name'>

export function canRecordAttendance(lesson: Pick<Lesson, 'status' | 'startsAt'>, now: number) {
  return (lesson.status === 'scheduled' || lesson.status === 'completed') && Date.parse(lesson.startsAt) <= now
}

export function attendanceRoster(
  data: Pick<Data, 'groups' | 'enrollments' | 'attendance' | 'users'>,
  lesson: Pick<Lesson, 'id' | 'groupId' | 'startsAt'>,
): AttendanceParticipant[] {
  const group = data.groups.find(item => item.id === lesson.groupId)
  if (!group) return []

  const startsAt = Date.parse(lesson.startsAt)
  const roster = new Set(data.enrollments.filter(entry =>
    entry.groupId === group.id && Date.parse(entry.startedAt) <= startsAt
    && (!entry.endedAt || startsAt < Date.parse(entry.endedAt)),
  ).map(entry => entry.studentId))

  // Keep recorded attendance available if the lesson or enrollment dates have since changed.
  for (const mark of data.attendance) {
    if (mark.lessonId === lesson.id) roster.add(mark.studentId)
  }

  return data.users.filter(user => user.role === 'student' && user.branchId === group.branchId && roster.has(user.id))
    .map(({ id, name }) => ({ id, name }))
}
