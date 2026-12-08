import { groupStudents, isHomeworkRecipient } from './access.ts'
import { localDay, periodBalance, shiftDay } from './billing.ts'
import { lessonJournal, repeatedAbsences } from './branch-reports.ts'
import { homeworkResults } from './homework-results.ts'
import type { View } from './model.ts'
import { effectiveTeacher, lessonEnd } from './schedule-policy.ts'

export function teacherAgenda(data: View, now = Date.now()) {
  const groups = new Map([...data.groups, ...(data.lessonGroups ?? [])].map(group => [group.id, group]))
  const ownLessons = data.lessons.filter(lesson => effectiveTeacher(lesson, groups.get(lesson.groupId)) === data.actor.id)
  const next = ownLessons
    .filter(lesson => lesson.status === 'scheduled' && lessonEnd(lesson) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0]
  const results = homeworkResults(data.submissions)
  const pending = ownLessons
    .filter(lesson => lesson.status === 'completed' && data.attendanceRosters?.[lesson.id])
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
    .flatMap(lesson => {
      const { expectedMarks, recordedMarks } = lessonJournal(data, lesson)
      const students = groupStudents(data, lesson.groupId)
      const tasks = data.homework.filter(task => !task.deletedAt && task.lessonId === lesson.id)
        .map(task => ({
          id: task.id,
          title: task.title,
          remaining: students.filter(student => isHomeworkRecipient(task, student.id)
            && !results.some(result => result.homeworkId === task.id && result.studentId === student.id)).length,
        })).filter(task => task.remaining > 0)
      const missingMarks = Math.max(0, expectedMarks - recordedMarks)
      return missingMarks || tasks.length ? [{ lesson, missingMarks, tasks }] : []
    })
  return { next, pending }
}

export function managerAttention(data: View, today = localDay()) {
  const overdue = (data.billingPeriods ?? []).map(period => periodBalance(period, data.payments ?? [], today))
    .filter(item => item.status === 'overdue')
  return {
    newLeads: (data.leads ?? []).filter(lead => lead.stage === 'new').length,
    repeatedAbsences: repeatedAbsences(data, shiftDay(today, -29), today).length,
    incompleteJournals: data.lessons.filter(lesson => {
      if (lesson.status !== 'completed') return false
      const journal = lessonJournal(data, lesson)
      return journal.recordedMarks < journal.expectedMarks
    }).length,
    overduePeriods: overdue.length,
    overdueAmount: overdue.reduce((sum, item) => sum + item.balance, 0),
    unreadFeedback: (data.feedback ?? []).filter(item => !item.reviewedAt).length,
  }
}
