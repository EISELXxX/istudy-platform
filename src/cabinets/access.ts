import type { Role } from '../roles.ts'
import { demoActors, type Data, type Group, type Homework, type User, type View } from './model.ts'

export function actorFor(data: Data, role: Role) {
  const actor = data.users.find(user => user.id === demoActors[role] && user.role === role)
  if (!actor) throw new Error('Демонстрационный профиль недоступен.')
  return actor
}

export function canSeeGroup(data: Data, actor: User, group: Group) {
  if (actor.branchId !== group.branchId) return false
  if (actor.role === 'manager') return true
  if (actor.role === 'teacher') return group.teacherId === actor.id
  return actor.status === 'active'
    && data.enrollments.some(item => item.studentId === actor.id && item.groupId === group.id && !item.endedAt)
}

export function groupStudents(data: Pick<Data, 'users' | 'enrollments'>, groupId: string) {
  const ids = new Set(data.enrollments.filter(entry => entry.groupId === groupId && !entry.endedAt).map(entry => entry.studentId))
  return data.users.filter(user => user.role === 'student' && user.status === 'active' && ids.has(user.id))
}

export function isHomeworkRecipient(task: Pick<Homework, 'studentId'>, studentId: string) {
  return !task.studentId || task.studentId === studentId
}

export function walletBalance(data: Pick<Data, 'coins'>, studentId: string) {
  return data.coins.reduce((sum, item) => item.studentId === studentId ? sum + item.delta : sum, 0)
}

export function projectView(data: Data, role: Role): View {
  const actor = actorFor(data, role)
  const groups = data.groups.filter(group => canSeeGroup(data, actor, group))
  const groupIds = new Set(groups.map(group => group.id))
  const enrollments = data.enrollments.filter(entry => groupIds.has(entry.groupId)
    && (actor.role !== 'student' || entry.studentId === actor.id))
  const activeStudents = new Set(enrollments.filter(entry => !entry.endedAt).map(entry => entry.studentId))
  const teachers = new Set(groups.map(group => group.teacherId))
  const homework = data.homework.filter(item => groupIds.has(item.groupId) && (actor.role !== 'student' || isHomeworkRecipient(item, actor.id)))
  const homeworkIds = new Set(homework.map(item => item.id))
  const lessons = data.lessons.filter(item => groupIds.has(item.groupId) && (actor.role !== 'student' || item.status !== 'draft'))
  const lessonIds = new Set(lessons.map(item => item.id))
  const materials = data.materials.filter(item => groupIds.has(item.groupId)
    && (actor.role !== 'student' || !item.lessonId || lessons.some(lesson => lesson.id === item.lessonId && lesson.status !== 'cancelled')))
  const materialIds = new Set(materials.map(item => item.id))
  const canSeeStudent = (id: string) => {
    if (actor.role === 'student') return id === actor.id
    if (actor.role === 'teacher') return activeStudents.has(id)
    return data.users.some(user => user.id === id && user.role === 'student' && user.branchId === actor.branchId)
  }

  return {
    actor, groups, enrollments, lessons: actor.role === 'teacher' ? lessons : lessons.map(({ teacherPlan, ...lesson }) => lesson), materials,
    homework: actor.role === 'teacher' ? homework : homework.map(task => task.quiz
      ? { ...task, quiz: task.quiz.map(({ answers, ...question }) => question) } : task),
    teacherNotes: actor.role === 'teacher' ? (data.teacherNotes ?? []).filter(note => note.teacherId === actor.id && activeStudents.has(note.studentId)) : [],
    groupTopics: actor.role === 'teacher' ? (data.groupTopics ?? []).filter(topic => groupIds.has(topic.groupId)) : [],
    branches: data.branches.filter(branch => branch.id === actor.branchId),
    courses: data.courses,
    users: data.users.filter(user => actor.id === user.id || (user.branchId === actor.branchId
      && (actor.role === 'manager' || teachers.has(user.id) || (actor.role === 'teacher' && activeStudents.has(user.id))))),
    submissions: data.submissions.filter(item => homeworkIds.has(item.homeworkId) && canSeeStudent(item.studentId)),
    attendance: data.attendance.filter(item => lessonIds.has(item.lessonId) && (actor.role !== 'student' || item.studentId === actor.id)),
    coins: data.coins.filter(item => canSeeStudent(item.studentId)),
    rewards: actor.role === 'teacher' ? [] : data.rewards.filter(item => item.branchId === actor.branchId),
    announcements: data.announcements.filter(item => item.groupId
      ? groupIds.has(item.groupId)
      : item.branchId === actor.branchId && actor.status !== 'archived'),
    attempts: data.attempts.filter(item => item.studentId === actor.id && materialIds.has(item.materialId)),
    activity: actor.role === 'student' ? [] : data.activity.filter(item => item.branchId === actor.branchId
      && (actor.role === 'manager' || item.actorId === actor.id || (item.groupId && groupIds.has(item.groupId)))),
  }
}

export function teacherStudentRecord(data: View, studentId: string) {
  if (data.actor.role !== 'teacher') return undefined
  const groups = new Set(data.groups.filter(group => group.teacherId === data.actor.id).map(group => group.id))
  const enrollments = data.enrollments.filter(entry => entry.studentId === studentId && groups.has(entry.groupId))
  if (!enrollments.some(entry => !entry.endedAt)) return undefined
  const student = data.users.find(user => user.id === studentId && user.role === 'student')
  if (!student) return undefined

  const groupIds = new Set(enrollments.map(entry => entry.groupId))
  const lessonIds = new Set(data.lessons.filter(lesson => groupIds.has(lesson.groupId)).map(lesson => lesson.id))
  const homeworkIds = new Set(data.homework.filter(task => groupIds.has(task.groupId)).map(task => task.id))
  return {
    student,
    enrollments: enrollments.sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    attendance: data.attendance.filter(mark => mark.studentId === studentId && lessonIds.has(mark.lessonId)),
    submissions: data.submissions.filter(answer => answer.studentId === studentId && homeworkIds.has(answer.homeworkId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  }
}
