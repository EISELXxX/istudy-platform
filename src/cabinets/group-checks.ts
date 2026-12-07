import { canSeeGroup } from './access.ts'
import type { Data, User } from './model.ts'

export const checkStatuses = { passed: 'Зачтено', retry: 'Нужен пересмотр', missed: 'Не пройдено' } as const
export interface GroupCheck {
  id: string
  groupId: string
  title: string
  date: string
  results: { studentId: string; status: keyof typeof checkStatuses }[]
}

export type GroupCheckCommand =
  | { type: 'group-check'; groupId: string; title: string; date: string }
  | { type: 'group-check-results'; checkId: string; results: GroupCheck['results'] }

export function groupCheckMembers(data: Pick<Data, 'enrollments' | 'users'>, check: Pick<GroupCheck, 'groupId' | 'date'>) {
  const at = Date.parse(check.date + 'T18:59:59.999Z')
  const ids = new Set(data.enrollments.filter(item => item.groupId === check.groupId
    && Date.parse(item.startedAt) <= at && (!item.endedAt || Date.parse(item.endedAt) > at)).map(item => item.studentId))
  return data.users.filter(user => user.role === 'student' && ids.has(user.id))
}

export function executeGroupCheck(data: Data, actor: User, command: GroupCheckCommand) {
  if (actor.role !== 'teacher') throw new Error('Зачёты записывает преподаватель группы.')
  const check = command.type === 'group-check-results' ? data.groupChecks?.find(item => item.id === command.checkId) : undefined
  const groupId = command.type === 'group-check' ? command.groupId : check?.groupId
  if (!data.groups.some(item => item.id === groupId && canSeeGroup(data, actor, item))) throw new Error('Группа или зачёт недоступны.')
  if (command.type === 'group-check') {
    const title = command.title.trim()
    if (!title || title.length > 120) throw new Error('Введите тему зачёта длиной до 120 символов.')
    const iso = command.date + 'T00:00:00Z'
    const stamp = new Date(iso)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(command.date) || !Number.isFinite(+stamp) || stamp.toISOString().slice(0, 10) !== command.date) {
      throw new Error('Выберите корректную дату.')
    }
    ;(data.groupChecks ??= []).unshift({ id: crypto.randomUUID(), groupId: command.groupId, title, date: command.date, results: [] })
    return
  }
  if (!check) throw new Error('Зачёт недоступен.')
  const ids = new Set(groupCheckMembers(data, check).map(item => item.id))
  if (!command.results.length) throw new Error('Выберите хотя бы одну новую отметку.')
  for (const result of command.results) {
    if (!Object.hasOwn(checkStatuses, result.status) || !ids.has(result.studentId)) {
      throw new Error('Ученик или отметка недоступны для этого зачёта.')
    }
  }
  for (const result of command.results) {
    const previous = check.results.find(item => item.studentId === result.studentId)
    if (previous) previous.status = result.status
    else check.results.push(result)
  }
}
