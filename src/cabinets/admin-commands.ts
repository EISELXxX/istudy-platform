import { roles } from '../roles.ts'
import type { AdminCommand } from './admin-model.ts'
import { revokeAccountSessions } from './demo-sessions.ts'
import { decideStudentRequest } from './privacy.ts'
import { checkedAmount } from './billing.ts'
import { demoTariffs } from './campus-settings.ts'
import { materialWebUrl } from './material-assets.ts'
import { categories, levels } from './model.ts'
import type { Data, User } from './model.ts'

function required<T>(item: T | undefined, message: string): T {
  if (!item) throw new Error(message)
  return item
}

function field(value: string, label: string, limit: number, optional = false) {
  const text = value.trim()
  if ((!optional && !text) || text.length > limit) throw new Error(label + ': укажите текст до ' + limit + ' символов.')
  return text
}

function linkedToLearning(data: Data, user: User) {
  return data.groups.some(group => group.teacherId === user.id)
    || data.lessons.some(lesson => lesson.substituteId === user.id || lesson.teacherAtTime === user.id)
    || data.materials.some(item => item.authorId === user.id)
    || data.homework.some(item => item.authorId === user.id || item.studentId === user.id)
    || data.enrollments.some(item => item.studentId === user.id)
    || data.billingPeriods?.some(item => item.studentId === user.id)
    || data.coins.some(item => item.studentId === user.id)
    || data.feedback?.some(item => item.studentId === user.id)
}

export function executeAdmin(data: Data, actor: User, command: AdminCommand, now: string, token?: string) {
  if (actor.role !== 'admin') throw new Error('Действие доступно только руководителю.')
  switch (command.type) {
    case 'admin-course': {
      const previous = command.id ? required(data.courses.find(item => item.id === command.id), 'Курс недоступен.') : undefined
      const title = field(command.title, 'Название курса', 100)
      if (data.courses.some(item => item.id !== previous?.id && item.title.toLowerCase() === title.toLowerCase())) {
        throw new Error('Курс с таким названием уже существует.')
      }
      const values = { title, description: field(command.description, 'Описание курса', 600),
        standard: field(command.standard, 'Стандарт курса', 3000, true), public: command.public === true }
      if (previous) Object.assign(previous, values)
      else data.courses.push({ ...values, id: crypto.randomUUID() })
      return
    }
    case 'admin-levels': {
      const available = [...new Set(command.levels)]
      if (!available.length || available.some(level => !levels.includes(level))) throw new Error('Выберите хотя бы один уровень CEFR.')
      data.levelPolicy = { levels: levels.filter(level => available.includes(level)),
        guidance: field(command.guidance, 'Правила перехода', 3000, true) }
      return
    }
    case 'admin-library': {
      const library = data.sharedMaterials ??= []
      const previous = command.id ? required(library.find(item => item.id === command.id), 'Материал недоступен.') : undefined
      if (!categories.includes(command.category)) throw new Error('Выберите раздел материала.')
      const values = { title: field(command.title, 'Название материала', 120), body: field(command.body, 'Текст материала', 6000),
        category: command.category, resourceUrl: materialWebUrl(command.resourceUrl), updatedAt: now, revision: crypto.randomUUID() }
      if (previous) Object.assign(previous, values)
      else library.unshift({ ...values, id: crypto.randomUUID() })
      return
    }
    case 'admin-tariff': {
      const tariffs = data.tariffs ??= demoTariffs.map(item => ({ ...item }))
      const previous = command.id ? required(tariffs.find(item => item.id === command.id), 'Тариф недоступен.') : undefined
      const amount = checkedAmount(command.amount)
      const values = { title: field(command.title, 'Название тарифа', 100), amount,
        description: field(command.description, 'Описание тарифа', 500), active: command.active === true }
      if (previous) Object.assign(previous, values)
      else tariffs.push({ ...values, id: crypto.randomUUID() })
      return
    }
    case 'admin-site':
      data.site = { lead: field(command.lead, 'Текст главной', 220), contacts: field(command.contacts, 'Контактная информация', 300, true) }
      return
    case 'admin-notifications':
      data.notifications = { lessons: command.lessons === true, billing: command.billing === true,
        lessonLabel: field(command.lessonLabel, 'Предстоящее занятие', 70),
        overdueLabel: field(command.overdueLabel, 'Просрочка', 70), dueLabel: field(command.dueLabel, 'Срок оплаты', 70) }
      return
    case 'admin-coin-rules':
      if ([command.homeworkAward, command.attendanceAward].some(value => !Number.isInteger(value) || value < 1 || value > 1000)) {
        throw new Error('Рекомендуемая сумма должна быть целым числом от 1 до 1 000 iCoins.')
      }
      data.coinRules = { homeworkAward: command.homeworkAward, attendanceAward: command.attendanceAward,
        guidance: field(command.guidance, 'Условия начисления', 600, true) }
      return
    case 'admin-broadcast':
      data.announcements.unshift({ id: crypto.randomUUID(), authorId: actor.id, organisation: true, createdAt: now,
        title: field(command.title, 'Заголовок объявления', 120), body: field(command.body, 'Текст объявления', 6000) })
      return
    case 'admin-privacy-decision':
      decideStudentRequest(data, command.requestId, command.approve, command.value, now)
      return
    case 'admin-branch': {
      const previous = command.id ? required(data.branches.find(branch => branch.id === command.id), 'Филиал недоступен.') : undefined
      const title = field(command.title, 'Название филиала', 100)
      if (data.branches.some(branch => branch.id !== previous?.id && branch.title.toLowerCase() === title.toLowerCase())) {
        throw new Error('Филиал с таким названием уже существует.')
      }
      if (command.managerId) required(data.users.find(user => user.id === command.managerId && user.role === 'manager'
        && !user.disabled && user.branchId === previous?.id), 'Ответственный менеджер должен иметь доступ к этому филиалу.')
      const values = { title, managerId: command.managerId, publicTitle: field(command.publicTitle ?? '', 'Публичное название', 100, true),
        address: field(command.address ?? '', 'Адрес', 200, true) }
      if (previous) Object.assign(previous, values)
      else data.branches.push({ ...values, id: crypto.randomUUID() })
      return
    }
    case 'admin-account': {
      if (!roles.includes(command.role)) throw new Error('Выберите доступную роль.')
      const previous = command.id ? required(data.users.find(user => user.id === command.id), 'Демопрофиль недоступен.') : undefined
      const branchId = command.role === 'admin' ? data.branches[0]?.id ?? actor.branchId
        : required(data.branches.find(branch => branch.id === command.branchId), 'Выберите филиал сотрудника или ученика.').id
      const identityChanged = previous && (previous.role !== command.role || previous.branchId !== branchId)
      if (identityChanged && previous.id === actor.id) throw new Error('Собственную роль изменить нельзя.')
      if (identityChanged && linkedToLearning(data, previous)) throw new Error('У профиля есть учебные связи. Сохраните его роль и филиал или создайте новый профиль.')
      const name = field(command.name, 'Имя профиля', 100)
      const values = { name, role: command.role, branchId,
        status: command.role === 'student' ? previous?.status ?? 'active' as const : undefined }
      if (previous) {
        if (identityChanged) {
          revokeAccountSessions(data, previous.id)
          for (const branch of data.branches) if (branch.managerId === previous.id) delete branch.managerId
        }
        Object.assign(previous, values)
      } else data.users.push({ ...values, id: crypto.randomUUID() })
      return
    }
    case 'admin-access': {
      if (typeof command.disabled !== 'boolean') throw new Error('Выберите состояние доступа.')
      const user = required(data.users.find(item => item.id === command.userId), 'Демопрофиль недоступен.')
      if (user.id === actor.id) throw new Error('Собственный доступ изменить нельзя.')
      user.disabled = command.disabled
      if (command.disabled) {
        revokeAccountSessions(data, user.id)
        for (const branch of data.branches) if (branch.managerId === user.id) delete branch.managerId
      }
      return
    }
    case 'admin-revoke': {
      const session = required(data.sessions?.find(item => item.id === command.sessionId), 'Демосеанс уже завершён.')
      if (session.token === token) throw new Error('Для завершения текущего сеанса воспользуйтесь выходом из кабинета.')
      data.sessions = data.sessions?.filter(item => item.id !== session.id)
      return
    }
  }
  throw new Error('Неизвестная команда руководителя.')
}
