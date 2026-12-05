export const roles = ['student', 'teacher', 'manager'] as const
export type Role = (typeof roles)[number]

export const roleContent = {
  student: {
    label: 'Ученик',
    title: 'Кабинет ученика',
    name: 'Аян',
    description: 'Занятия и материалы вашей группы.',
    heading: 'Подготовка к IELTS',
    detail: 'Pre-IELTS · Вечерняя группа',
  },
  teacher: {
    label: 'Преподаватель',
    title: 'Кабинет преподавателя',
    name: 'Мира',
    description: 'Мои группы, уроки и учебные материалы.',
    heading: 'Моя учебная группа',
    detail: 'Pre-IELTS · Вечерняя группа',
  },
  manager: {
    label: 'Менеджер',
    title: 'Кабинет менеджера',
    name: 'Дана',
    description: 'Обзор учебных групп центра.',
    heading: 'Учебные группы',
    detail: 'Демонстрационный филиал · Павлодар',
  },
} satisfies Record<Role, Record<string, string>>

export function cabinetPath(role: Role) {
  return `/cabinet/${role}`
}

export function roleFromPath(path: string): Role | null {
  return roles.find((role) => cabinetPath(role) === path) ?? null
}

export function canOpenCabinet(currentRole: Role | null, requestedRole: Role) {
  return currentRole === requestedRole
}
