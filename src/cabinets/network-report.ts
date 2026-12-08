import { localDay, periodBalance } from './billing.ts'
import { branchReport } from './branch-reports.ts'
import type { View } from './model.ts'

export function networkReport(data: View, from: string, to: string, today = localDay()) {
  if (data.actor.role !== 'admin') throw new Error('Сводный отчёт доступен руководителю.')
  const branches = data.branches.map(branch => {
    const users = data.users.filter(item => item.branchId === branch.id && item.role !== 'admin')
    const students = new Set(users.filter(item => item.role === 'student').map(item => item.id))
    const groups = data.groups.filter(item => item.branchId === branch.id)
    const groupIds = new Set(groups.map(item => item.id))
    const lessons = data.lessons.filter(item => groupIds.has(item.groupId))
    const lessonIds = new Set(lessons.map(item => item.id))
    const homework = data.homework.filter(item => groupIds.has(item.groupId))
    const homeworkIds = new Set(homework.map(item => item.id))
    const billingPeriods = (data.billingPeriods ?? []).filter(item => students.has(item.studentId))
    const periodIds = new Set(billingPeriods.map(item => item.id))
    const payments = (data.payments ?? []).filter(item => periodIds.has(item.periodId))
    const leads = (data.leads ?? []).filter(item => item.branchId === branch.id)
    const report = branchReport({
      ...data, users, groups, lessons, homework, billingPeriods, payments, leads,
      enrollments: data.enrollments.filter(item => groupIds.has(item.groupId)),
      materials: data.materials.filter(item => groupIds.has(item.groupId)),
      attendance: data.attendance.filter(item => lessonIds.has(item.lessonId)),
      submissions: data.submissions.filter(item => homeworkIds.has(item.homeworkId)),
      coins: data.coins.filter(item => students.has(item.studentId)),
    }, from, to)
    const cohort = leads.filter(lead => {
      const day = localDay(lead.createdAt)
      return day >= from && day <= to
    })
    const converted = cohort.filter(lead => lead.enrolledAt && localDay(lead.enrolledAt) <= to).length
    const overdue = billingPeriods.map(period => periodBalance(period, payments, today))
      .filter(item => item.status === 'overdue').reduce((sum, item) => sum + item.balance, 0)
    return {
      id: branch.id, title: branch.title, paid: report.paymentTotal, overdue, inquiries: cohort.length, converted,
      active: report.activeStudents, completed: report.completedLessons, attended: report.attended, marks: report.marks,
      recordedMarks: report.recordedMarks, expectedMarks: report.expectedMarks,
      groups: report.groups, teachers: report.teachers, credits: report.credits, debits: report.debits,
    }
  })
  const totals = branches.reduce((total, branch) => ({
    paid: total.paid + branch.paid, overdue: total.overdue + branch.overdue, active: total.active + branch.active,
    inquiries: total.inquiries + branch.inquiries, converted: total.converted + branch.converted, completed: total.completed + branch.completed,
    recordedMarks: total.recordedMarks + branch.recordedMarks, expectedMarks: total.expectedMarks + branch.expectedMarks,
  }), { paid: 0, overdue: 0, active: 0, inquiries: 0, converted: 0, completed: 0, recordedMarks: 0, expectedMarks: 0 })
  return { branches, totals }
}
