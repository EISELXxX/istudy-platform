import type { Role } from '../roles.ts'
import { actorFor, canSeeGroup, projectView, walletBalance } from './access.ts'
import { categories, isAttendanceMark, levels, type Command, type Data } from './model.ts'

function needed<T>(value: T | undefined, error: string): T {
  if (value === undefined) throw new Error(error)
  return value
}

function clean(value: string, label: string, limit = 6_000) {
  const text = value.trim()
  if (!text || text.length > limit) throw new Error(`${label}: введите от 1 до ${limit} символов.`)
  return text
}

function date(value: string) {
  if (!Number.isFinite(Date.parse(value))) throw new Error('Укажите корректные дату и время.')
  return new Date(value).toISOString()
}

export function execute(data: Data, role: Role, command: Command, now: string) {
  const actor = actorFor(data, role)
  const requireRole = (...allowed: Role[]) => {
    if (!allowed.includes(role)) throw new Error('Действие недоступно этой роли.')
  }
  const groupFor = (id: string) => needed(data.groups.find(group => group.id === id && canSeeGroup(data, actor, group)), 'Учебная группа недоступна.')
  const studentFor = (id: string) => needed(
    projectView(data, role).users.find(user => user.id === id && user.role === 'student'),
    'Ученик недоступен.',
  )
  const log = (text: string, groupId?: string) => data.activity.unshift({
    id: crypto.randomUUID(), branchId: actor.branchId, actorId: actor.id, groupId, text, createdAt: now,
  })
  const materialTitle = (title: string) => clean(title, 'Название', 120)
  const lessonLink = (lessonId: string | undefined, groupId: string) => {
    if (!lessonId) return
    needed(data.lessons.find(item => item.id === lessonId && item.groupId === groupId
      && item.status !== 'draft' && item.status !== 'cancelled'), 'Выберите опубликованный урок этой группы.')
  }

  switch (command.type) {
    case 'material': {
      requireRole('teacher')
      const group = groupFor(command.groupId)
      if (!categories.includes(command.category)) throw new Error('Выберите категорию материала.')
      lessonLink(command.lessonId, group.id)
      const previous = command.id ? needed(data.materials.find(item => item.id === command.id && item.authorId === actor.id), 'Материал недоступен для изменения.') : undefined
      if (previous) groupFor(previous.groupId)
      const title = materialTitle(command.title)
      const body = clean(command.body, 'Объяснение')
      const properties = { groupId: group.id, title, body, category: command.category, lessonId: command.lessonId }
      if (previous) Object.assign(previous, properties)
      else data.materials.unshift({ ...properties, id: crypto.randomUUID(), authorId: actor.id, publishedAt: now })
      log(`Материал опубликован: ${title}`, group.id)
      return
    }
    case 'homework': {
      requireRole('teacher')
      const group = groupFor(command.groupId)
      lessonLink(command.lessonId, group.id)
      const title = materialTitle(command.title)
      data.homework.unshift({
        id: crypto.randomUUID(), groupId: group.id, authorId: actor.id, title, body: clean(command.body, 'Условие'),
        dueAt: date(command.dueAt), lessonId: command.lessonId,
      })
      log(`Назначено задание: ${title}`, group.id)
      return
    }
    case 'submit': {
      requireRole('student')
      const task = needed(data.homework.find(item => item.id === command.homeworkId), 'Задание недоступно.')
      groupFor(task.groupId)
      const previous = data.submissions.find(item => item.homeworkId === task.id && item.studentId === actor.id)
      if (previous?.status === 'accepted') throw new Error('Ответ уже принят преподавателем.')
      const values = { body: clean(command.body, 'Ответ'), status: 'submitted' as const, updatedAt: now, feedback: undefined }
      if (previous) Object.assign(previous, values)
      else data.submissions.unshift({ ...values, id: crypto.randomUUID(), homeworkId: task.id, studentId: actor.id })
      return
    }
    case 'review': {
      requireRole('teacher')
      const answer = needed(projectView(data, role).submissions.find(item => item.id === command.submissionId), 'Ответ недоступен.')
      if (answer.status !== 'submitted') throw new Error('У этого ответа уже есть результат проверки.')
      if (command.result !== 'accepted' && command.result !== 'revise') throw new Error('Выберите результат проверки.')
      Object.assign(data.submissions.find(item => item.id === answer.id)!, {
        status: command.result, feedback: clean(command.feedback, 'Комментарий'), updatedAt: now,
      })
      return
    }
    case 'lesson': {
      requireRole('teacher', 'manager')
      const group = groupFor(command.groupId)
      if (!['draft', 'scheduled', 'completed', 'cancelled'].includes(command.status)) throw new Error('Выберите статус занятия.')
      const previous = command.id ? needed(data.lessons.find(item => item.id === command.id), 'Урок недоступен.') : undefined
      if (previous) {
        groupFor(previous.groupId)
        if (previous.groupId !== group.id) throw new Error('У существующего занятия группа фиксирована.')
        if (previous.status !== 'draft' && command.status === 'draft') throw new Error('Опубликованный урок можно отменить.')
      }
      const title = materialTitle(command.title)
      const cancellationReason = command.status === 'cancelled'
        ? clean(command.cancellationReason ?? '', 'Причина отмены', 500)
        : undefined
      const values = { groupId: group.id, title, body: command.body.trim().slice(0, 6_000),
        startsAt: date(command.startsAt), status: command.status, cancellationReason }
      if (previous) Object.assign(previous, values)
      else data.lessons.push({ ...values, id: crypto.randomUUID() })
      log(command.status === 'cancelled' ? `Занятие отменено: ${title}` : `Занятие обновлено: ${title}`, group.id)
      return
    }
    case 'attendance': {
      requireRole('teacher')
      const lesson = needed(data.lessons.find(item => item.id === command.lessonId && (item.status === 'completed' || item.status === 'scheduled')), 'Выберите опубликованное занятие.')
      groupFor(lesson.groupId)
      if (!command.marks.length) throw new Error('Сначала отметьте хотя бы одного ученика.')
      const roster = new Set(data.enrollments.filter(item => item.groupId === lesson.groupId && !item.endedAt).map(item => item.studentId))
      for (const entry of command.marks) {
        if (!roster.has(entry.studentId) || !isAttendanceMark(entry.status)) throw new Error('Ученик или отметка недоступны для этого занятия.')
        const previous = data.attendance.find(item => item.lessonId === lesson.id && item.studentId === entry.studentId)
        if (previous) previous.status = entry.status
        else data.attendance.push({ ...entry, lessonId: lesson.id })
      }
      log(`Посещаемость отмечена: ${lesson.title}`, lesson.groupId)
      return
    }
    case 'announcement': {
      requireRole('teacher')
      const group = groupFor(command.groupId)
      const title = materialTitle(command.title)
      data.announcements.unshift({ id: crypto.randomUUID(), groupId: group.id, authorId: actor.id, title, body: clean(command.body, 'Текст объявления'), createdAt: now })
      log(`Опубликовано объявление: ${title}`, group.id)
      return
    }
    case 'coin':
    case 'redeem': {
      requireRole(...(command.type === 'redeem' ? ['manager'] as const : ['teacher', 'manager'] as const))
      const student = studentFor(command.studentId)
      const prior = data.coins.find(item => item.id === command.id)
      const reward = command.type === 'redeem'
        ? needed(data.rewards.find(item => item.id === command.rewardId && item.branchId === actor.branchId), 'Награда недоступна.')
        : undefined
      const delta = command.type === 'coin' ? command.delta : -reward!.price
      const reason = command.type === 'coin' ? clean(command.reason, 'Причина', 180) : `Обмен на награду: ${reward!.title}`
      if (prior) {
        if (prior.studentId === student.id && prior.authorId === actor.id && (reward
          ? prior.rewardId === reward.id
          : !prior.rewardId && prior.delta === delta && prior.reason === reason)) return
        throw new Error('Такой номер операции уже использован.')
      }
      if (command.type === 'redeem' && command.expectedPrice !== undefined && command.expectedPrice !== -delta) {
        throw new Error('Стоимость награды изменилась. Откройте форму заново и проверьте сумму.')
      }
      if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 100_000) throw new Error('Укажите целое число iCoins от 1 до 100 000.')
      if (role === 'teacher' && delta < 0) throw new Error('Преподаватель может только начислять iCoins.')
      if (walletBalance(data, student.id) + delta < 0) throw new Error('Недостаточно iCoins для операции.')
      data.coins.unshift({ id: clean(command.id, 'Номер операции', 80), studentId: student.id, authorId: actor.id, delta, reason, createdAt: now, rewardId: reward?.id })
      return
    }
    case 'reward': {
      requireRole('manager')
      const existing = command.id ? needed(data.rewards.find(item => item.id === command.id && item.branchId === actor.branchId), 'Награда недоступна.') : undefined
      if (!Number.isSafeInteger(command.price) || command.price < 1 || command.price > 100_000) throw new Error('Цена награды — целое число от 1 до 100 000 iCoins.')
      const title = materialTitle(command.title)
      if (existing) Object.assign(existing, { title, price: command.price })
      else data.rewards.push({ id: crypto.randomUUID(), branchId: actor.branchId, title, price: command.price })
      return
    }
    case 'student': {
      requireRole('manager')
      const existing = command.id ? studentFor(command.id) : undefined
      const group = command.groupId ? groupFor(command.groupId) : undefined
      if (command.status !== 'active' && command.status !== 'paused') throw new Error('Выберите статус обучения.')
      const name = clean(command.name, 'Имя', 100)
      const id = existing?.id ?? crypto.randomUUID()
      if (existing) Object.assign(existing, { name, status: command.status })
      else data.users.push({ id, role: 'student', name, status: command.status, branchId: actor.branchId })
      const enrollment = data.enrollments.find(item => item.studentId === id && !item.endedAt)
      if (enrollment && enrollment.groupId !== group?.id) enrollment.endedAt = now
      if (group && enrollment?.groupId !== group.id) data.enrollments.push({ studentId: id, groupId: group.id, startedAt: now })
      log(`Обновлён профиль: ${name}`, group?.id)
      return
    }
    case 'group': {
      requireRole('manager')
      const existing = command.id ? groupFor(command.id) : undefined
      needed(data.users.find(user => user.id === command.teacherId && user.role === 'teacher' && user.branchId === actor.branchId), 'Выберите преподавателя своего филиала.')
      needed(data.courses.find(course => course.id === command.courseId), 'Выберите курс.')
      if (!levels.includes(command.level)) throw new Error('Выберите уровень группы.')
      const title = materialTitle(command.title)
      const id = existing?.id ?? crypto.randomUUID()
      const values = { title, courseId: command.courseId, level: command.level, teacherId: command.teacherId }
      if (existing) Object.assign(existing, values)
      else data.groups.push({ ...values, id, branchId: actor.branchId })
      log(`Обновлена группа: ${title}`, id)
      return
    }
    case 'attempt': {
      requireRole('student')
      const material = needed(projectView(data, role).materials.find(item => item.id === command.materialId && item.practice), 'Пример недоступен.')
      if (command.answer !== 'false' && command.answer !== 'not-given') throw new Error('Выберите один из ответов.')
      const previous = data.attempts.find(item => item.studentId === actor.id && item.materialId === material.id)
      const values = { correct: command.answer === 'not-given', updatedAt: now }
      if (previous) Object.assign(previous, values)
      else data.attempts.push({ ...values, studentId: actor.id, materialId: material.id })
      return
    }
    case 'preferences': {
      requireRole('student')
      if (command.overviewMaterials !== 3 && command.overviewMaterials !== 7) throw new Error('Выберите количество материалов для обзора.')
      actor.overviewMaterials = command.overviewMaterials
    }
  }
}
