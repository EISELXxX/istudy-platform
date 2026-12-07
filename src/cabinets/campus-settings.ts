import type { Data } from './model.ts'

const descriptions: Record<string, string> = {
  'pre-ielts': 'Укрепляем грамматику и словарный запас. Учимся понимать тексты и аудио и увереннее отвечать по-английски.',
  ielts: 'Разбираем задания Reading, Listening, Writing и Speaking. Тренируем стратегии, распределение времени и работу над ошибками.',
}

export const demoTariffs = [
  { id: 'group', title: 'Группа', amount: 24_000, description: 'Два групповых занятия в неделю и материалы для самостоятельной практики.', active: true },
  { id: 'practice', title: 'Группа + практика', amount: 32_000, description: 'Групповые занятия и дополнительный разбор Writing или Speaking.', active: true },
  { id: 'individual', title: 'Индивидуально', amount: 48_000, description: 'Занятия один на один и план подготовки под вашу цель.', active: true },
]

export const defaultSite = {
  lead: 'Объяснения преподавателя, домашние задания и расписание вашей группы — в одном кабинете.',
  contacts: '',
}

export const defaultNotifications = {
  lessons: true, billing: true, lessonLabel: 'Предстоящее занятие', overdueLabel: 'Оплата просрочена', dueLabel: 'Скоро срок оплаты',
}

export function courseDescription(course: Data['courses'][number]) {
  return course.description ?? (Object.hasOwn(descriptions, course.id) ? descriptions[course.id] : '')
}

const branchAddresses: Record<string, string> = {
  north: 'Улица Бекхожина, 13/5',
  east: 'Улица Академика Чокина, 38',
  west: 'Улица Малайсары батыра, 6',
}

export function publicContent(data: Pick<Data, 'courses' | 'branches' | 'tariffs' | 'site'>) {
  return {
    ...(data.site ?? defaultSite),
    courses: data.courses.filter(course => course.public !== false).map(course => ({
      id: course.id, title: course.title, description: courseDescription(course),
    })),
    tariffs: (data.tariffs ?? demoTariffs).filter(item => item.active),
    branches: data.branches.map((item, index) => ({
      id: item.id, title: item.publicTitle || 'Филиал ' + (index + 1), address: item.address || branchAddresses[item.id] || 'Демонстрационная площадка',
    })),
  }
}

export const publicDefaults = publicContent({
  courses: [{ id: 'pre-ielts', title: 'Pre-IELTS' }, { id: 'ielts', title: 'IELTS Preparation' }],
  branches: [{ id: 'north', title: '' }, { id: 'east', title: '' }, { id: 'west', title: '' }],
})
