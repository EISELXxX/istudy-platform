import { localDay, shiftDay } from './billing.ts'
import { normalizeLessonSubjects } from './lesson-subjects.ts'
import { addCampusRosters } from './campus-roster.ts'
import { categories, type Data, type User } from './model.ts'

export function demoDirector(branchId = 'north'): User {
  return { id: 'aida', role: 'admin', name: 'Аида Сапарова', branchId }
}

export function seedData(today = new Date(), expanded = false): Data {
  const date = (days: number) => new Date(today.getTime() + days * 86_400_000).toISOString()
  const lessonDate = (days: number) => expanded
    ? new Date(shiftDay(localDay(today), days) + 'T18:00:00+05:00').toISOString()
    : date(days)
  const examples = [
    ['Past Simple', 'Используйте Past Simple, когда действие закончилось в прошлом. Например: I visited the library yesterday.'],
    ['Слова для сравнения', 'Сравнивайте два предмета с помощью both, while и unlike.'],
    ['False или Not Given?', 'False означает, что текст противоречит утверждению. Not Given означает, что в тексте не хватает информации.'],
    ['Подготовка к Listening', 'По контексту определите, что нужно услышать: число, дату или имя.'],
    ['Абзац для Writing', 'Сформулируйте одну мысль и подкрепите её объяснением и примером.'],
    ['Развёрнутый ответ', 'Назовите свою позицию, объясните причину и приведите конкретный пример.'],
    ['Проверка ответа', 'Перечитайте инструкцию и проверьте ограничение по числу слов.'],
  ]

  const data: Data = {
    branches: [{ id: 'north', title: 'Филиал «Север»', managerId: 'dana' }, { id: 'east', title: 'Филиал «Восток»' }, { id: 'west', title: 'Филиал «Запад»' }],
    courses: [{ id: 'pre-ielts', title: 'Pre-IELTS' }, { id: 'ielts', title: 'IELTS Preparation' }],
    users: [
      { id: 'ayan', role: 'student', name: 'Аян Садыков', branchId: 'north', status: 'active' },
      { id: 'aliya', role: 'student', name: 'Алия Касымова', branchId: 'north', status: 'active' },
      { id: 'mira', role: 'teacher', name: 'Мира Алимова', branchId: 'north' },
      { id: 'samat', role: 'teacher', name: 'Самат Орлов', branchId: 'north' },
      { id: 'dana', role: 'manager', name: 'Дана Исина', branchId: 'north' },
      demoDirector(),
      { id: 'other-student', role: 'student', name: 'Нура Арманова', branchId: 'east', status: 'active' },
      { id: 'other-teacher', role: 'teacher', name: 'Арина Мирова', branchId: 'east' },
    ],
    groups: [
      { id: 'evening', title: 'Pre-IELTS · Вечерняя', branchId: 'north', courseId: 'pre-ielts', level: 'B1', teacherId: 'mira' },
      { id: 'other-group', title: 'IELTS · Утренняя', branchId: 'east', courseId: 'ielts', level: 'B2', teacherId: 'other-teacher' },
    ],
    enrollments: [
      { studentId: 'ayan', groupId: 'evening', startedAt: date(-21) },
      { studentId: 'aliya', groupId: 'evening', startedAt: date(-21) },
      { studentId: 'other-student', groupId: 'other-group', startedAt: date(-21) },
    ],
    rooms: [
      { id: 'north-room-1', branchId: 'north', title: 'Аудитория 1', capacity: 12 },
      { id: 'north-room-2', branchId: 'north', title: 'Аудитория 2', capacity: 8 },
      { id: 'east-room-1', branchId: 'east', title: 'Аудитория 1', capacity: 10 },
    ],
    lessons: [
      { id: 'reading', groupId: 'evening', title: 'Reading · True, False, Not Given', body: 'Сравниваем утверждение с тем, что действительно сказано в тексте.', startsAt: lessonDate(-3), status: 'completed' },
      { id: 'listening', groupId: 'evening', title: 'Listening · Числа и даты', body: 'Определяем по контексту, какой ответ ожидается.', startsAt: lessonDate(2), status: 'scheduled' },
    ],
    materials: [
      ...categories.map((category, index) => ({
        id: `guide-${index}`, authorId: 'mira', groupId: 'evening', category,
        title: examples[index][0], body: examples[index][1], publishedAt: date(-3),
        ...(category === 'Reading' ? { lessonId: 'reading', practice: 'not-given' as const } : {}),
      })),
      { id: 'other-material', groupId: 'other-group', authorId: 'other-teacher', title: 'Контрольный материал другой группы', body: 'Описание задания.', category: 'Writing', publishedAt: date(-2) },
    ],
    homework: [{ id: 'reading-task', groupId: 'evening', authorId: 'mira', lessonId: 'reading', materialIds: ['guide-2'], title: 'Разбор Reading', body: 'Своими словами объясните разницу между False и Not Given.', dueAt: date(4) }],
    submissions: [],
    attendance: [{ lessonId: 'reading', studentId: 'ayan', status: 'present' }, { lessonId: 'reading', studentId: 'aliya', status: 'absent' }],
    coins: [
      { id: 'seed-1', studentId: 'ayan', authorId: 'mira', delta: 20, reason: 'Посещение занятия', createdAt: date(-5) },
      { id: 'seed-2', studentId: 'ayan', authorId: 'mira', delta: 30, reason: 'Домашняя работа', createdAt: date(-4) },
      { id: 'seed-3', studentId: 'ayan', authorId: 'dana', delta: -10, reason: 'Обмен на наклейку', createdAt: date(-3), rewardId: 'sticker' },
    ],
    rewards: [
      { id: 'sticker', branchId: 'north', title: 'Наклейка', price: 10 },
      { id: 'bookmark', branchId: 'north', title: 'Закладка', price: 20 },
      { id: 'notebook', branchId: 'north', title: 'Блокнот', price: 60 },
    ],
    announcements: [{ id: 'welcome', groupId: 'evening', authorId: 'mira', title: 'Что взять на следующее занятие', body: 'Возьмите наушники для практики Listening.', createdAt: date(-1) }],
    attempts: [],
    activity: [],
  }
  if (expanded) {
    addCampusRosters(data, today)
    normalizeLessonSubjects(data)
  }
  return data
}
