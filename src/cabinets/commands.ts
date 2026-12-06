import type { Role } from '../roles.ts'
import { assertScheduleSlot, lessonDuration, scheduleChange } from './schedule-policy.ts'
import { gradeQuiz, validateQuiz } from './quiz.ts'
import { materialAssets } from './material-assets.ts'
import { actorFor, canSeeGroup, groupStudents, isHomeworkRecipient, projectView, walletBalance } from './access.ts'
import { categories, isAttendanceMark, levels, studentStatuses, type Command, type Data, type Review, type Submission, type SubmissionAttempt } from './model.ts'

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

function reviewValues(result: Review, feedback: string, score: number | undefined, now: string) {
  if (result !== 'accepted' && result !== 'revise') throw new Error('Выберите результат проверки.')
  if (score !== undefined && (!Number.isInteger(score) || score < 0 || score > 100)) {
    throw new Error('Укажите целый балл от 0 до 100.')
  }
  return { status: result, feedback: clean(feedback, 'Комментарий'), score, updatedAt: now, reviewedAt: now }
}

function saveAttempt(data: Data, homeworkId: string, studentId: string, previous: Submission | undefined, attempt: SubmissionAttempt) {
  if (!previous) {
    data.submissions.unshift({ ...attempt, id: crypto.randomUUID(), homeworkId, studentId, revision: 1 })
    return
  }
  const { body, status, feedback, score, updatedAt, submittedAt, reviewedAt } = previous
  const older = { body, status, feedback, score, updatedAt, submittedAt, reviewedAt }
  Object.assign(previous, {
    feedback: undefined, score: undefined, reviewedAt: undefined, ...attempt,
    revision: (previous.revision ?? 1) + 1,
    previousAttempts: [...(previous.previousAttempts ?? []), older],
  })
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
      if (previous && command.copyFromId) throw new Error('Выберите редактирование или копирование материала.')
      const source = command.copyFromId
        ? needed(data.materials.find(item => item.id === command.copyFromId), 'Исходный материал недоступен.')
        : previous
      if (source) groupFor(source.groupId)
      const title = materialTitle(command.title)
      const assets = materialAssets(data.materials, command, source, previous)
      const body = command.body.trim()
      if (body.length > 6_000) throw new Error('Объяснение должно занимать до 6000 символов.')
      if (!body && !assets.resourceUrl && !assets.files?.length) throw new Error('Добавьте объяснение, ссылку или файл.')
      const properties = { ...assets, groupId: group.id, title, body, category: command.category, lessonId: command.lessonId }
      if (previous) Object.assign(previous, properties)
      else data.materials.unshift({ ...properties, id: crypto.randomUUID(), authorId: actor.id, publishedAt: now })
      log(`Материал опубликован: ${title}`, group.id)
      return
    }
    case 'homework': {
      requireRole('teacher')
      const group = groupFor(command.groupId)
      lessonLink(command.lessonId, group.id)
      if (command.mode !== undefined && command.mode !== 'online' && command.mode !== 'offline' && command.mode !== 'quiz') {
        throw new Error('Выберите формат сдачи.')
      }
      if (command.studentId && !groupStudents(data, group.id).some(student => student.id === command.studentId)) {
        throw new Error('Ученик недоступен в этой группе.')
      }
      const title = materialTitle(command.title)
      data.homework.unshift({
        id: crypto.randomUUID(), groupId: group.id, authorId: actor.id, title, body: clean(command.body, 'Условие'),
        dueAt: date(command.dueAt), lessonId: command.lessonId, studentId: command.studentId, mode: command.mode,
        quiz: command.mode === 'quiz' ? validateQuiz(command.quiz ?? []) : undefined,
      })
      log(`Назначено задание: ${title}`, group.id)
      return
    }
    case 'submit': {
      requireRole('student')
      const task = needed(data.homework.find(item => item.id === command.homeworkId), 'Задание недоступно.')
      groupFor(task.groupId)
      if (!isHomeworkRecipient(task, actor.id)) throw new Error('Задание недоступно.')
      if (task.mode === 'offline') throw new Error('Это задание сдаётся офлайн.')
      if (task.mode === 'quiz') throw new Error('Заполните ответы теста.')
      const previous = data.submissions.find(item => item.homeworkId === task.id && item.studentId === actor.id)
      if (previous?.status === 'accepted') throw new Error('Ответ уже принят преподавателем.')
      saveAttempt(data, task.id, actor.id, previous, {
        body: clean(command.body, 'Ответ'), status: 'submitted', updatedAt: now, submittedAt: now,
      })
      return
    }
    case 'quiz-submit': {
      requireRole('student')
      const task = needed(data.homework.find(item => item.id === command.homeworkId && item.mode === 'quiz' && item.quiz?.length), 'Тест недоступен.')
      groupFor(task.groupId)
      if (!isHomeworkRecipient(task, actor.id)) throw new Error('Тест недоступен.')
      if (data.submissions.some(item => item.homeworkId === task.id && item.studentId === actor.id)) {
        throw new Error('Тест уже сдан.')
      }
      saveAttempt(data, task.id, actor.id, undefined, {
        body: '', status: 'accepted', updatedAt: now, submittedAt: now, reviewedAt: now,
        ...gradeQuiz(task.quiz!, command.answers),
      })
      return
    }
    case 'review': {
      requireRole('teacher')
      const answer = needed(projectView(data, role).submissions.find(item => item.id === command.submissionId), 'Ответ недоступен.')
      if (command.expectedRevision !== undefined && command.expectedRevision !== (answer.revision ?? 1)) {
        throw new Error('Ответ обновился. Откройте текущую версию.')
      }
      if (answer.status !== 'submitted') throw new Error('У этого ответа уже есть результат проверки.')
      Object.assign(answer, reviewValues(command.result, command.feedback, command.score, now))
      return
    }
    case 'offline-result': {
      requireRole('teacher')
      const task = needed(data.homework.find(item => item.id === command.homeworkId && item.mode === 'offline'), 'Офлайн-задание недоступно.')
      groupFor(task.groupId)
      if (!isHomeworkRecipient(task, command.studentId) || !groupStudents(data, task.groupId).some(student => student.id === command.studentId)) {
        throw new Error('Ученик недоступен для этого задания.')
      }
      const previous = data.submissions.find(item => item.homeworkId === task.id && item.studentId === command.studentId)
      if ((previous ? previous.revision ?? 1 : 0) !== command.expectedRevision) {
        throw new Error('Результат обновился. Откройте текущую версию.')
      }
      if (previous?.status === 'accepted') throw new Error('Работа уже принята.')
      saveAttempt(data, task.id, command.studentId, previous, {
        body: '', submittedAt: now, ...reviewValues(command.result, command.feedback, command.score, now),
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
      if (command.teacherPlan !== undefined) requireRole('teacher')
      const teacherPlan = command.teacherPlan?.trim()
      if (teacherPlan && teacherPlan.length > 6000) throw new Error('План урока должен занимать до 6000 символов.')
      const title = materialTitle(command.title)
      const cancellationReason = command.status === 'cancelled'
        ? clean(command.cancellationReason ?? '', 'Причина отмены', 500)
        : undefined
      if (command.roomId !== undefined || command.substituteId !== undefined) requireRole('manager')
      const roomId = command.roomId === undefined ? previous?.roomId : command.roomId || undefined
      const substituteId = command.substituteId === undefined ? previous?.substituteId : command.substituteId || undefined
      if (roomId) needed(data.rooms?.find(room => room.id === roomId && room.branchId === actor.branchId), 'Аудитория недоступна.')
      if (substituteId) needed(data.users.find(user => user.id === substituteId && user.role === 'teacher'
        && user.branchId === actor.branchId), 'Выберите преподавателя своего филиала.')
      const durationMinutes = command.durationMinutes ?? lessonDuration(previous)
      if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) {
        throw new Error('Длительность занятия — от 15 до 240 минут.')
      }
      const lesson = {
        id: previous?.id ?? crypto.randomUUID(), groupId: group.id, title, body: command.body.trim().slice(0, 6_000),
        startsAt: date(command.startsAt), status: command.status, cancellationReason,
        durationMinutes, roomId, substituteId,
        teacherPlan: teacherPlan === undefined ? previous?.teacherPlan : teacherPlan || undefined,
      }
      assertScheduleSlot(data, lesson, group)
      const change = scheduleChange(data, previous, lesson, group)
      if (previous) Object.assign(previous, lesson)
      else data.lessons.push(lesson)
      if (change) data.announcements.unshift({ ...change, id: crypto.randomUUID(), groupId: group.id,
        lessonId: lesson.id, authorId: actor.id, createdAt: now })
      log(command.status === 'cancelled' ? `Занятие отменено: ${title}` : `Занятие обновлено: ${title}`, group.id)
      return
    }
    case 'room': {
      requireRole('manager')
      const rooms = data.rooms ??= []
      const previous = command.id ? needed(rooms.find(item => item.id === command.id && item.branchId === actor.branchId), 'Аудитория недоступна.') : undefined
      const title = clean(command.title, 'Название аудитории', 80)
      if (!Number.isInteger(command.capacity) || command.capacity < 1 || command.capacity > 200) {
        throw new Error('Вместимость — целое число от 1 до 200.')
      }
      if (rooms.some(room => room.id !== previous?.id && room.branchId === actor.branchId
        && room.title.toLowerCase() === title.toLowerCase())) throw new Error('Аудитория с таким названием уже есть.')
      if (previous) Object.assign(previous, { title, capacity: command.capacity })
      else rooms.push({ id: crypto.randomUUID(), branchId: actor.branchId, title, capacity: command.capacity })
      log('Обновлена аудитория: ' + title)
      return
    }
    case 'teacher-note': {
      requireRole('teacher')
      studentFor(command.studentId)
      const body = command.body.trim()
      if (body.length > 6000) throw new Error('Заметка должна занимать до 6000 символов.')
      const notes = data.teacherNotes ?? []
      data.teacherNotes = notes.filter(note => note.teacherId !== actor.id || note.studentId !== command.studentId)
      if (body) data.teacherNotes.push({ teacherId: actor.id, studentId: command.studentId, body, updatedAt: now })
      return
    }
    case 'group-topic': {
      requireRole('teacher')
      const group = groupFor(command.groupId)
      if (command.status !== 'planned' && command.status !== 'covered') throw new Error('Выберите статус темы.')
      const topics = data.groupTopics ??= []
      const previous = command.id ? needed(topics.find(topic => topic.id === command.id && topic.groupId === group.id), 'Тема недоступна.') : undefined
      const title = materialTitle(command.title)
      if (previous) Object.assign(previous, { title, status: command.status })
      else topics.push({ id: crypto.randomUUID(), groupId: group.id, title, status: command.status })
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
      requireRole('teacher', 'manager')
      if (command.audience === 'branch') requireRole('manager')
      const audience = command.audience === 'branch' ? { branchId: actor.branchId } : { groupId: groupFor(command.groupId).id }
      const title = materialTitle(command.title)
      data.announcements.unshift({ ...audience, id: crypto.randomUUID(), authorId: actor.id, title,
        body: clean(command.body, 'Текст объявления'), createdAt: now })
      log(`Опубликовано объявление: ${title}`, audience.groupId)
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
      if (!Object.hasOwn(studentStatuses, command.status)) throw new Error('Выберите статус обучения.')
      if (command.status === 'archived' && !existing) throw new Error('В архив можно перенести только существующий профиль.')
      const group = command.groupId && command.status !== 'archived' ? groupFor(command.groupId) : undefined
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
      if (existing && existing.teacherId !== values.teacherId) {
        const reassigned = { ...existing, ...values }
        for (const lesson of data.lessons.filter(item => item.groupId === existing.id && !item.substituteId
          && Date.parse(item.startsAt) >= Date.parse(now))) assertScheduleSlot(data, lesson, reassigned)
      }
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
