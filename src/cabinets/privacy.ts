import { dataRequestKinds, type DataRequestKind } from './admin-model.ts'
import { revokeAccountSessions } from './demo-sessions.ts'
import type { Data, User } from './model.ts'

export function requestStudentData(data: Data, student: User, kind: DataRequestKind, reason: string, now: string) {
  if (!Object.hasOwn(dataRequestKinds, kind)) throw new Error('Выберите тип запроса.')
  const note = reason.trim()
  if (note.length > 600 || (kind === 'correct' && !note)) throw new Error('Уточните исправление в описании до 600 символов.')
  if (data.dataRequests?.some(item => item.studentId === student.id && item.kind === kind && item.status === 'pending')) {
    throw new Error('Такой запрос уже на рассмотрении.')
  }
  const requests = data.dataRequests ??= []
  requests.unshift({ id: crypto.randomUUID(), studentId: student.id, branchId: student.branchId,
    kind, reason: note, createdAt: now, status: 'pending' })
}

function lookup(data: Data, requestId: string) {
  const request = data.dataRequests?.find(item => item.id === requestId)
  const student = data.users.find(item => item.id === request?.studentId && item.role === 'student')
  if (!request || request.status !== 'pending' || !student) throw new Error('Запрос уже обработан или профиль недоступен.')
  return { request, student }
}

export function decideStudentRequest(data: Data, requestId: string, approve: boolean, value: string, now: string) {
  const { request, student } = lookup(data, requestId)
  if (!approve) {
    request.status = 'declined'
    request.resolvedAt = now
    return
  }
  const input = value.trim()
  switch (request.kind) {
    case 'correct':
      if (!input || input.length > 100) throw new Error('Введите корректное имя до 100 символов.')
      student.name = input
      break
    case 'erase':
      if (input !== student.name) throw new Error('Для удаления введите точное имя профиля.')
      eraseStudent(data, student, requestId)
      request.studentId = undefined
      request.reason = ''
      break
    case 'export':
      throw new Error('Используйте выгрузку данных для выполнения этого запроса.')
  }
  request.status = 'done'
  request.resolvedAt = now
}

export function exportStudentData(data: Data, requestId: string, now: string) {
  const { request, student } = lookup(data, requestId)
  if (request.kind !== 'export') throw new Error('Этот запрос не относится к выгрузке.')
  const owns = (entry: { studentId?: string }) => entry.studentId === student.id
  const billingPeriods = (data.billingPeriods ?? []).filter(owns)
  const periodIds = new Set(billingPeriods.map(item => item.id))
  request.status = 'done'
  request.resolvedAt = now
  return {
    exportedAt: now, profile: student, enrollments: data.enrollments.filter(owns),
    homework: data.homework.filter(owns).map(({ quiz, ...task }) => task),
    libraryUploads: (data.libraryDocuments ?? []).filter(item => item.authorId === student.id).map(({ blob, ...file }) => ({ ...file, size: blob.size })),
    groupChecks: (data.groupChecks ?? []).flatMap(check => check.results.some(owns) ? [{ ...check, results: check.results.filter(owns) }] : []),
    submissions: data.submissions.filter(owns), attendance: data.attendance.filter(owns),
    materialBookmarks: (data.materialBookmarks ?? []).filter(owns), homeworkDrafts: (data.homeworkDrafts ?? []).filter(owns),
    coins: data.coins.filter(owns), results: data.attempts.filter(owns), certificates: data.certificates?.filter(owns) ?? [],
    billingPeriods, payments: (data.payments ?? []).filter(item => periodIds.has(item.periodId)),
    feedback: data.feedback?.filter(owns) ?? [], requests: data.dataRequests?.filter(owns) ?? [],
  }
}

function eraseStudent(data: Data, student: User, requestId: string) {
  const other = (item: { studentId?: string }) => item.studentId !== student.id
  const periods = new Set(data.billingPeriods?.filter(item => !other(item)).map(item => item.id))
  const tasks = new Set(data.homework.filter(item => !other(item)).map(item => item.id))
  data.users = data.users.filter(user => user.id !== student.id)
  data.enrollments = data.enrollments.filter(other)
  data.homework = data.homework.filter(other)
  data.submissions = data.submissions.filter(item => other(item) && !tasks.has(item.homeworkId))
  data.materialBookmarks = data.materialBookmarks?.filter(other)
  data.homeworkDrafts = data.homeworkDrafts?.filter(item => other(item) && !tasks.has(item.homeworkId))
  data.attendance = data.attendance.filter(other)
  data.libraryDocuments = data.libraryDocuments?.filter(item => item.authorId !== student.id)
  for (const check of data.groupChecks ?? []) check.results = check.results.filter(other)
  data.coins = data.coins.filter(other)
  data.attempts = data.attempts.filter(other)
  data.teacherNotes = data.teacherNotes?.filter(other)
  data.leads = data.leads?.filter(other)
  data.billingPeriods = data.billingPeriods?.filter(other)
  data.payments = data.payments?.filter(item => !periods.has(item.periodId))
  data.feedback = data.feedback?.filter(other)
  data.certificates = data.certificates?.filter(other)
  data.activity = data.activity.filter(item => item.actorId !== student.id && item.subjectId !== student.id)
  data.dataRequests = data.dataRequests?.filter(item => item.id === requestId || other(item))
  for (const item of data.audit ?? []) {
    if (item.actorId !== student.id) continue
    item.actorId = ''
    item.actorName = 'Удалённый демопрофиль'
  }
  revokeAccountSessions(data, student.id)
}
