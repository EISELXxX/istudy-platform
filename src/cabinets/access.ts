import { canReadFolder, libraryFolders } from './center-library.ts'
import type { Role } from '../roles.ts'
import { attendanceRoster } from './attendance-roster.ts'
import { DemoSessionError } from './demo-sessions.ts'
import { homeworkResult } from './homework-results.ts'
import { demoActors, groupTeacherIds, type Data, type Group, type Homework, type Lesson, type StudentHomeworkResult, type User, type View } from './model.ts'

export function actorFor(data: Data, role: Role, token?: string) {
  const session = token === undefined ? undefined : data.sessions?.find(item => item.token === token && item.role === role
    && Date.parse(item.expiresAt) > Date.now())
  const id = token === undefined ? demoActors[role] : session?.userId
  const actor = data.users.find(user => user.id === id && user.role === role && !user.disabled)
  if (!actor && token !== undefined) throw new DemoSessionError()
  if (!actor) throw new Error('Демонстрационный профиль недоступен.')
  return actor
}

export function canSeeGroup(data: Data, actor: User, group: Group) {
  if (actor.role === 'admin') return true
  if (actor.branchId !== group.branchId) return false
  if (actor.role === 'manager') return true
  if (actor.role === 'teacher') return groupTeacherIds(group).includes(actor.id)
  return actor.status === 'active'
    && data.enrollments.some(item => item.studentId === actor.id && item.groupId === group.id && !item.endedAt)
}

export function canSeeLesson(data: Data, actor: User, lesson: Lesson) {
  const group = data.groups.find(item => item.id === lesson.groupId)
  if (!group) return false
  if (actor.role === 'admin') return true
  if (group.branchId !== actor.branchId) return false
  if (canSeeGroup(data, actor, group)) return actor.role !== 'student' || lesson.status !== 'draft'
  return actor.role === 'teacher' && (lesson.substituteId === actor.id || lesson.instructorId === actor.id) && lesson.status !== 'draft'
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

function personalHomeworkHistory(data: Data, studentId: string, currentIds: Set<string>): StudentHomeworkResult[] {
  const archived = new Map(data.homework.filter(task => !currentIds.has(task.id)
    && isHomeworkRecipient(task, studentId)).map(task => [task.id, task]))
  return data.submissions.flatMap(record => {
    if (record.studentId !== studentId) return []
    const task = archived.get(record.homeworkId)
    const result = task && homeworkResult(record)
    if (!task || !result || result.status === 'submitted') return []
    return [{
      taskId: task.id, title: task.title, reviewedAt: result.reviewedAt ?? result.updatedAt,
      status: result.status, score: result.score, feedback: result.feedback,
    }]
  }).sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))
}

export function projectView(data: Data, role: Role, token?: string): View {
  const actor = actorFor(data, role, token)
  const folders = libraryFolders(data).filter(item => canReadFolder(data, actor, item))
  const folderIds = new Set(folders.map(item => item.id))
  const libraryDocuments = (data.libraryDocuments ?? []).filter(item => folderIds.has(item.folderId))
  if (actor.role === 'admin') {
    const { sessions, teacherNotes, materialBookmarks, homeworkDrafts, ...visible } = data
    return {
      ...visible, actor, libraryFolders: folders, libraryDocuments, teacherNotes: [],
      sessions: (sessions ?? []).filter(item => Date.parse(item.expiresAt) > Date.now()).map(({ token: secret, ...item }) => item),
      lessons: data.lessons.map(({ teacherPlan, ...lesson }) => lesson),
      materials: data.materials.map(({ files, ...material }) => material),
      homework: data.homework.filter(task => !task.deletedAt).map(task => task.quiz ? { ...task, quiz: task.quiz.map(({ answers, ...question }) => question) } : task),
      submissions: data.submissions.filter(answer => data.homework.some(task => task.id === answer.homeworkId && !task.deletedAt)).map(({ quizResponses, feedback, ...answer }) => ({
        ...answer, body: '', previousAttempts: answer.previousAttempts?.map(({ quizResponses, feedback, ...attempt }) => ({ ...attempt, body: '' })),
      })),
    }
  }
  const groups = data.groups.filter(group => canSeeGroup(data, actor, group))
  const groupIds = new Set(groups.map(group => group.id))
  const enrollments = data.enrollments.filter(entry => groupIds.has(entry.groupId)
    && (actor.role !== 'student' || entry.studentId === actor.id))
  const activeStudents = new Set(enrollments.filter(entry => !entry.endedAt).map(entry => entry.studentId))
  const teachers = new Set(groups.flatMap(groupTeacherIds))
  const homework = data.homework.filter(item => !item.deletedAt && groupIds.has(item.groupId) && (actor.role !== 'student' || isHomeworkRecipient(item, actor.id)))
  const homeworkIds = new Set(homework.map(item => item.id))
  const lessons = data.lessons.filter(item => canSeeLesson(data, actor, item))
  const lessonIds = new Set(lessons.filter(item => actor.role !== 'teacher' || groupIds.has(item.groupId)).map(item => item.id))
  const schedules = new Set(lessons.map(item => item.groupId))
  const lessonGroups = data.groups.filter(group => schedules.has(group.id) && !groupIds.has(group.id))
  for (const group of lessonGroups) teachers.add(group.teacherId)
  for (const lesson of lessons) {
    if (lesson.substituteId) teachers.add(lesson.substituteId)
    if (lesson.teacherAtTime) teachers.add(lesson.teacherAtTime)
    if (lesson.instructorId) teachers.add(lesson.instructorId)
  }
  const roomIds = new Set(lessons.map(item => item.roomId))
  const materials = data.materials.filter(item => groupIds.has(item.groupId)
    && (actor.role !== 'student' || !item.lessonId || lessons.some(lesson => lesson.id === item.lessonId && lesson.status !== 'cancelled')))
  const materialIds = new Set(materials.map(item => item.id))
  const canSeeStudent = (id: string) => {
    if (actor.role === 'student') return id === actor.id
    if (actor.role === 'teacher') return activeStudents.has(id)
    return data.users.some(user => user.id === id && user.role === 'student' && user.branchId === actor.branchId)
  }

  const billingPeriods = (data.billingPeriods ?? []).filter(period => actor.role !== 'teacher' && canSeeStudent(period.studentId))
  const billingIds = new Set(billingPeriods.map(period => period.id))
  return {
    actor, groups, enrollments, lessonGroups, materials, libraryFolders: folders, libraryDocuments,
    groupChecks: (data.groupChecks ?? []).filter(check => groupIds.has(check.groupId)).map(check => ({
      ...check, results: actor.role === 'student' ? check.results.filter(item => item.studentId === actor.id) : check.results,
    })),
    attendanceRosters: actor.role === 'teacher' ? Object.fromEntries(lessons
      .filter(lesson => lessonIds.has(lesson.id) && (lesson.status === 'completed' || lesson.status === 'scheduled'))
      .map(lesson => [lesson.id, attendanceRoster(data, lesson)])) : undefined,
    materialBookmarks: actor.role === 'student' ? (data.materialBookmarks ?? [])
      .filter(item => item.studentId === actor.id && materialIds.has(item.materialId)) : undefined,
    dataRequests: actor.role === 'student' ? data.dataRequests?.filter(item => item.studentId === actor.id) : undefined,
    leads: actor.role === 'manager' ? (data.leads ?? []).filter(lead => lead.branchId === actor.branchId) : [],
    billingPeriods,
    certificates: (data.certificates ?? []).filter(item => actor.role !== 'teacher' && item.branchId === actor.branchId && canSeeStudent(item.studentId)),
    payments: (data.payments ?? []).filter(payment => billingIds.has(payment.periodId)),
    feedback: (data.feedback ?? []).filter(item => item.branchId === actor.branchId
      && (actor.role === 'manager' || (actor.role === 'student' && item.studentId === actor.id))),
    lessons: lessons.map(lesson => {
      if (actor.role === 'teacher' && groupIds.has(lesson.groupId)) return lesson
      const { teacherPlan, ...visible } = lesson
      return visible
    }),
    rooms: (data.rooms ?? []).filter(room => room.branchId === actor.branchId && (actor.role === 'manager' || roomIds.has(room.id))),
    homework: actor.role === 'teacher' ? homework : homework.map(task => task.quiz
      ? { ...task, quiz: task.quiz.map(({ answers, ...question }) => question) } : task),
    studentHomeworkHistory: actor.role === 'student' ? personalHomeworkHistory(data, actor.id, homeworkIds) : undefined,
    teacherNotes: actor.role === 'teacher' ? (data.teacherNotes ?? []).filter(note => note.teacherId === actor.id && activeStudents.has(note.studentId)) : [],
    groupTopics: actor.role === 'teacher' ? (data.groupTopics ?? []).filter(topic => groupIds.has(topic.groupId)) : [],
    branches: data.branches.filter(branch => branch.id === actor.branchId),
    courses: actor.role === 'student' ? data.courses.map(({ id, title }) => ({ id, title })) : data.courses,
    levelPolicy: actor.role === 'student' ? undefined : data.levelPolicy,
    sharedMaterials: actor.role === 'teacher' ? data.sharedMaterials : undefined,
    coinRules: actor.role === 'student' ? undefined : data.coinRules,
    notifications: actor.role === 'student' ? data.notifications : undefined,
    users: data.users.filter(user => actor.id === user.id || (user.role !== 'admin' && user.branchId === actor.branchId
      && (actor.role === 'manager' || teachers.has(user.id) || (actor.role === 'teacher' && activeStudents.has(user.id))))),
    submissions: data.submissions.filter(item => homeworkIds.has(item.homeworkId) && canSeeStudent(item.studentId)),
    attendance: data.attendance.filter(item => lessonIds.has(item.lessonId) && (actor.role !== 'student' || item.studentId === actor.id)),
    coins: data.coins.filter(item => canSeeStudent(item.studentId)),
    rewards: actor.role === 'teacher' ? [] : data.rewards.filter(item => item.branchId === actor.branchId
      && (actor.role === 'manager' || item.active !== false)),
    announcements: data.announcements.filter(item => {
      if (item.organisation) return actor.status !== 'archived'
      if (item.groupId) return groupIds.has(item.groupId)
      if (item.groupIds) return item.groupIds.some(id => groupIds.has(id))
      return item.branchId === actor.branchId && actor.status !== 'archived'
    }),
    attempts: data.attempts.filter(item => item.studentId === actor.id && materialIds.has(item.materialId)),
    activity: actor.role === 'student' ? [] : data.activity.filter(item => item.branchId === actor.branchId
      && (actor.role === 'manager' || item.actorId === actor.id || (item.groupId && groupIds.has(item.groupId)))),
  }
}

export function teacherStudentRecord(data: View, studentId: string) {
  if (data.actor.role !== 'teacher') return undefined
  const groups = new Set(data.groups.filter(group => groupTeacherIds(group).includes(data.actor.id)).map(group => group.id))
  const enrollments = data.enrollments.filter(entry => entry.studentId === studentId && groups.has(entry.groupId))
  if (!enrollments.some(entry => !entry.endedAt)) return undefined
  const student = data.users.find(user => user.id === studentId && user.role === 'student')
  if (!student) return undefined

  const groupIds = new Set(enrollments.map(entry => entry.groupId))
  const lessonIds = new Set(data.lessons.filter(lesson => groupIds.has(lesson.groupId)).map(lesson => lesson.id))
  const homeworkIds = new Set(data.homework.filter(task => !task.deletedAt && groupIds.has(task.groupId)).map(task => task.id))
  return {
    student,
    enrollments: enrollments.sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    attendance: data.attendance.filter(mark => mark.studentId === studentId && lessonIds.has(mark.lessonId)),
    submissions: data.submissions.filter(answer => answer.studentId === studentId && homeworkIds.has(answer.homeworkId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  }
}
