import { attendanceRoster } from './attendance-roster.ts'
import { wasPresent, type Lesson, type View } from './model.ts'
import { homeworkResults } from './homework-results.ts'
import { localDay, shiftDay } from './billing.ts'
import { effectiveTeacher, lessonDuration } from './schedule-policy.ts'

const between = (day: string, from: string, to: string) => from <= day && day <= to
const average = (values: number[]) => values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : undefined

export function repeatedAbsences(data: View, from: string, to: string, groupId = '') {
  const lessons = new Map(data.lessons.filter(lesson => lesson.status === 'completed'
    && (!groupId || lesson.groupId === groupId) && between(localDay(lesson.startsAt), from, to)).map(lesson => [lesson.id, lesson]))
  const students = new Set(data.users.filter(user => user.role === 'student' && user.status === 'active').map(user => user.id))
  const totals = new Map<string, { studentId: string; count: number; latest: string }>()
  for (const mark of data.attendance) {
    const lesson = lessons.get(mark.lessonId)
    if (mark.status !== 'absent' || !lesson || !students.has(mark.studentId)) continue
    const previous = totals.get(mark.studentId)
    const latest = previous && previous.latest > lesson.startsAt ? previous.latest : lesson.startsAt
    totals.set(mark.studentId, { studentId: mark.studentId, count: (previous?.count ?? 0) + 1, latest })
  }
  return [...totals.values()].filter(item => item.count >= 2).sort((a, b) => b.count - a.count || b.latest.localeCompare(a.latest))
}

export function lessonJournal(data: View, lesson: Lesson) {
  const roster = data.attendanceRosters?.[lesson.id] ?? attendanceRoster(data, lesson)
  const expected = new Set(roster.map(student => student.id))
  const marked = data.attendance.filter(mark => mark.lessonId === lesson.id && expected.has(mark.studentId))
  return {
    expectedMarks: expected.size,
    recordedMarks: marked.length,
    attended: marked.filter(mark => wasPresent(mark.status)).length,
    marks: marked.filter(mark => mark.status !== 'sick').length,
  }
}

export function branchReport(data: View, from: string, to: string) {
  const inRange = (stamp: string) => between(localDay(stamp), from, to)
  const lessons = data.lessons.filter(lesson => lesson.status !== 'draft' && inRange(lesson.startsAt))
  const completed = lessons.filter(lesson => lesson.status === 'completed')
  const byGroup = new Map<string, ReturnType<typeof lessonJournal>>()
  const journal = { expectedMarks: 0, recordedMarks: 0, attended: 0, marks: 0 }
  for (const lesson of completed) {
    const count = lessonJournal(data, lesson)
    const group = byGroup.get(lesson.groupId) ?? { expectedMarks: 0, recordedMarks: 0, attended: 0, marks: 0 }
    for (const key of ['expectedMarks', 'recordedMarks', 'attended', 'marks'] as const) {
      group[key] += count[key]
      journal[key] += count[key]
    }
    byGroup.set(lesson.groupId, group)
  }
  const taskGroup = new Map(data.homework.map(task => [task.id, task.groupId]))
  const reviewed = homeworkResults(data.submissions).filter(answer => taskGroup.has(answer.homeworkId) && inRange(answer.reviewedAt ?? answer.updatedAt))
  const accepted = reviewed.filter(answer => answer.status === 'accepted')
  const manualReviews = reviewed
  const groupMap = new Map(data.groups.map(group => [group.id, group]))
  const groups = data.groups.map(group => {
    const work = accepted.filter(answer => taskGroup.get(answer.homeworkId) === group.id)
    return { id: group.id, title: group.title,
      ...(byGroup.get(group.id) ?? { expectedMarks: 0, recordedMarks: 0, attended: 0, marks: 0 }),
      accepted: work.length, average: average(work.flatMap(answer => answer.score === undefined ? [] : [answer.score])),
      students: new Set(data.enrollments.filter(entry => entry.groupId === group.id && !entry.endedAt).map(entry => entry.studentId)).size,
      completed: completed.filter(lesson => lesson.groupId === group.id).length,
      materials: data.materials.filter(item => item.groupId === group.id && inRange(item.publishedAt)).length }
  })
  const teachers = data.users.filter(user => user.role === 'teacher').map(teacher => {
    const assigned = lessons.filter(lesson => lesson.status !== 'cancelled' && effectiveTeacher(lesson, groupMap.get(lesson.groupId)) === teacher.id)
    return { id: teacher.id, name: teacher.name, lessons: assigned.length, minutes: assigned.reduce((sum, lesson) => sum + lessonDuration(lesson), 0),
      reviewed: manualReviews.filter(answer => answer.reviewedBy === teacher.id).length }
  })
  const coins = data.coins.filter(item => inRange(item.createdAt))
  return {
    activeStudents: data.users.filter(item => item.role === 'student' && item.status === 'active').length,
    credits: coins.filter(item => item.delta > 0).reduce((total, item) => total + item.delta, 0),
    debits: coins.filter(item => item.delta < 0).reduce((total, item) => total - item.delta, 0),
    lessons: lessons.length,
    completedLessons: completed.length,
    cancelledLessons: lessons.filter(lesson => lesson.status === 'cancelled').length,
    ...journal,
    accepted: accepted.length,
    paymentTotal: (data.payments ?? []).filter(item => between(item.receivedOn, from, to)).reduce((total, item) => total + item.amount, 0),
    newLeads: (data.leads ?? []).filter(lead => inRange(lead.createdAt)).length,
    enrollments: (data.leads ?? []).filter(lead => lead.enrolledAt && inRange(lead.enrolledAt)).length,
    groups, teachers,
  }
}

export function retentionSummary(data: View, from: string, to: string, today = localDay()) {
  const periods = data.billingPeriods ?? []
  const observed = periods.filter(period => between(period.endsOn, from, to) && shiftDay(period.endsOn, 7) <= today)
  const renewed = observed.filter(period => periods.some(next => next.studentId === period.studentId
    && next.startsOn > period.endsOn && next.startsOn <= shiftDay(period.endsOn, 7))).length
  const departures = new Set(data.enrollments.filter(entry => entry.endReason === 'withdrawn' && entry.endedAt
    && between(localDay(entry.endedAt), from, to)).map(entry => entry.studentId)).size
  return { observed: observed.length, renewed, departures }
}

function csvCell(value: string | number) {
  const raw = String(value)
  const safe = typeof value === 'string' && /^\s*[=+\-@\t\r\n]/.test(raw) ? "'" + raw : raw
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function toCsv(rows: (string | number)[][]) {
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(';')).join('\r\n') + '\r\n'
}
