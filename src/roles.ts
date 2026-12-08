export const roles = ['student', 'teacher', 'manager', 'admin'] as const
export type Role = (typeof roles)[number]

export const roleContent = {
  student: {
    label: 'Ученик',
    title: 'Кабинет ученика',
    name: 'Аян',
    description: 'Смотрите задания, памятки и результаты очной проверки.',
    heading: 'Подготовка к IELTS',
    detail: 'Pre-IELTS · Вечерняя группа',
  },
  teacher: {
    label: 'Преподаватель',
    title: 'Кабинет преподавателя',
    name: 'Мира',
    description: 'Проверяйте работы и публикуйте материалы для своих групп.',
    heading: 'Моя учебная группа',
    detail: 'Pre-IELTS · Вечерняя группа',
  },
  manager: {
    label: 'Менеджер',
    title: 'Кабинет менеджера',
    name: 'Дана',
    description: 'Управляйте составом групп, расписанием и журналом iCoins.',
    heading: 'Учебные группы',
    detail: 'Демонстрационный филиал · Павлодар',
  },
  admin: {
    label: 'Руководитель',
    title: 'Кабинет руководителя',
    name: 'Аида',
    description: 'Управляйте филиалами, доступом сотрудников и общими настройками центра.',
    heading: 'Управление центром',
    detail: 'Все филиалы iStudy',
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
