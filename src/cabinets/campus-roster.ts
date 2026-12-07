import { localDay, shiftDay } from './billing.ts'
import { type Data, type Group, type Lesson, type TeachingFocus, type User } from './model.ts'
import { effectiveTeacher, lessonEnd } from './schedule-policy.ts'

const subjects: { focus: TeachingFocus; topic: string; body: string }[] = [
  { focus: 'Speaking', topic: 'Развёрнутый ответ', body: 'Отвечаем на вопрос, приводим причину и один конкретный пример.' },
  { focus: 'Reading / Listening', topic: 'Ключевые детали', body: 'Находим перефразирование и выделяем числа, имена и даты на слух.' },
  { focus: 'Writing / Grammar', topic: 'Абзац и связки', body: 'Собираем аргумент и проверяем согласование времён.' },
]

const campuses = [
  {
    id: 'north', label: 'Бекхожина', address: 'Улица Бекхожина, 13/5',
    manager: ['dana', 'Дана Исина'], room: 'north-room-1',
    teachers: [
      ['samat', 'Самат Орлов'], ['mira', 'Мира Алимова'], ['demo-teacher-north-writing', 'Аяулым Бекетова'],
    ],
    groups: [
      { id: 'evening', title: 'Pre-IELTS · Вечерняя', courseId: 'pre-ielts', level: 'B1', lead: 1,
        members: [['ayan', 'Аян Садыков'], ['aliya', 'Алия Касымова'], 'Раяна Ибраева', 'Темирлан Рахимов', 'Аделя Ким'] },
      { id: 'demo-north-a2', title: 'Pre-IELTS · Утренняя', courseId: 'pre-ielts', level: 'A2', lead: 0,
        members: ['Мирас Нурсеитов', 'Айсана Ермекова', 'Лев Соколов', 'Элина Кравец', 'Дамир Шарипов'] },
      { id: 'demo-north-b2', title: 'IELTS · Дневная', courseId: 'ielts', level: 'B2', lead: 2,
        members: ['Тимур Валиев', 'Инжу Жаксылыкова', 'Арсен Исабаев', 'Мадина Нургалиева', 'София Алимжанова'] },
    ],
  },
  {
    id: 'east', label: 'Академика Чокина', address: 'Улица Академика Чокина, 38',
    manager: ['demo-manager-east', 'Жанель Омарова'], room: 'east-room-1',
    teachers: [
      ['demo-teacher-east-speaking', 'Ерлан Жумабаев'], ['other-teacher', 'Арина Мирова'], ['demo-teacher-east-writing', 'Лаура Кенжебаева'],
    ],
    groups: [
      { id: 'other-group', title: 'IELTS · Утренняя', courseId: 'ielts', level: 'B2', lead: 1,
        members: [['other-student', 'Нура Арманова'], 'Аман Калибеков', 'Таисия Морозова', 'Айбар Сериков', 'Сабина Абишева'] },
      { id: 'demo-east-a2', title: 'Pre-IELTS · Дневная', courseId: 'pre-ielts', level: 'A2', lead: 0,
        members: ['Еркебулан Кожахметов', 'Лина Викторова', 'Арай Ниязова', 'Данияр Касенов', 'Адина Шакирова'] },
      { id: 'demo-east-c1', title: 'IELTS · Вечерняя', courseId: 'ielts', level: 'C1', lead: 2,
        members: ['Ильяс Муратов', 'Камилла Юсупова', 'Артур Романов', 'Сымбат Ильясова', 'Олеся Чернова'] },
    ],
  },
  {
    id: 'west', label: 'Малайсары батыра', address: 'Улица Малайсары батыра, 6',
    manager: ['demo-manager-west', 'Айман Ахметова'], room: 'demo-west-room-1',
    teachers: [
      ['demo-teacher-west-speaking', 'Лидия Юн'], ['demo-teacher-west-reading', 'Нурислам Сейтханов'], ['demo-teacher-west-writing', 'Гульназ Сарсенова'],
    ],
    groups: [
      { id: 'demo-west-a2', title: 'Pre-IELTS · Утренняя', courseId: 'pre-ielts', level: 'A2', lead: 0,
        members: ['Адиль Оспанов', 'Малика Рустемова', 'Ярослав Елисеев', 'Мансур Ержанов', 'Дильназ Сулейменова'] },
      { id: 'demo-west-b1', title: 'Pre-IELTS · Дневная', courseId: 'pre-ielts', level: 'B1', lead: 1,
        members: ['Анель Бектасова', 'Руслан Савельев', 'Карина Касымбекова', 'Дания Шаяхметова', 'Илья Назаров'] },
      { id: 'demo-west-b2', title: 'IELTS · Вечерняя', courseId: 'ielts', level: 'B2', lead: 2,
        members: ['Жансая Тулегенова', 'Марк Ли', 'Назар Иманбаев', 'Амина Абдрахманова', 'Ислам Тажибаев'] },
    ],
  },
] as const

export function addCampusRosters(data: Data, today = new Date()) {
  if (data.campusRosterVersion) return false
  const day = localDay(today)
  const startedAt = new Date(shiftDay(day, -21) + 'T10:00:00+05:00').toISOString()
  const addUser = (user: User) => {
    const previous = data.users.find(item => item.id === user.id)
    if (!previous) data.users.push(user)
    return previous ?? user
  }

  for (const campus of campuses) {
    const branch = data.branches.find(item => item.id === campus.id)
    if (!branch) continue
    branch.address ||= campus.address
    branch.publicTitle ||= 'Филиал · ' + campus.label
    const [managerId, name] = campus.manager
    const manager = addUser({ id: managerId, name, role: 'manager', branchId: branch.id })
    if (!manager.disabled && manager.role === 'manager' && manager.branchId === branch.id) branch.managerId ||= manager.id
    const room = (data.rooms ??= []).find(item => item.id === campus.room)
    if (!room) data.rooms.push({ id: campus.room, branchId: branch.id, title: 'Аудитория 1', capacity: 12 })

    const teachers = campus.teachers.map(([id, name], index) => {
      const teachingFocus = subjects[index].focus
      const teacher = addUser({ id, name, role: 'teacher', branchId: branch.id, teachingFocus })
      if (teacher.role !== 'teacher' || teacher.branchId !== branch.id) return undefined
      teacher.teachingFocus ??= teachingFocus
      return teacher.disabled ? undefined : teacher
    })
    for (const [index, definition] of campus.groups.entries()) {
      const preferred = teachers[definition.lead] ?? teachers.find(Boolean)
      if (!preferred) continue
      const team = teachers.flatMap(teacher => teacher?.id ?? [])
      let group = data.groups.find(item => item.id === definition.id)
      if (!group) {
        group = { id: definition.id, title: definition.title, branchId: branch.id,
          courseId: definition.courseId, level: definition.level, teacherId: preferred.id }
        data.groups.push(group)
      }
      if (group.branchId !== branch.id) continue
      group.coTeacherIds ??= team.filter(id => id !== group.teacherId)
      for (const [studentIndex, entry] of definition.members.entries()) {
        const [id, name] = typeof entry === 'string' ? [definition.id + '-student-' + (studentIndex + 1), entry] : entry
        if (typeof entry !== 'string' || data.users.some(user => user.id === id)) continue
        addUser({ id, name, role: 'student', branchId: branch.id, status: 'active' })
        data.enrollments.push({ studentId: id, groupId: group.id, startedAt })
      }
      for (const [subjectIndex, subject] of subjects.entries()) {
        const instructorId = teachers[subjectIndex]?.id
        if (!instructorId || (instructorId !== group.teacherId && !group.coTeacherIds.includes(instructorId))) continue
        const id = 'demo-lesson-' + group.id + '-' + subjectIndex
        if (data.lessons.some(lesson => lesson.id === id)) continue
        const hour = ['10:00', '14:30', '18:00'][index]
        const lesson: Lesson = { id, groupId: group.id, instructorId, title: subject.focus + ' · ' + subject.topic,
          body: subject.body, status: 'scheduled', roomId: campus.room, startsAt: '', durationMinutes: 60 }
        for (let week = 0; week < 4; week++) {
          lesson.startsAt = new Date(shiftDay(day, 1 + subjectIndex * 2 + week * 7) + 'T' + hour + ':00+05:00').toISOString()
          if (available(data, group, lesson)) {
            data.lessons.push(lesson)
            break
          }
        }
      }
    }
  }
  data.campusRosterVersion = 1
  return true
}

function available(data: Data, group: Group, lesson: Lesson) {
  return !data.lessons.some(existing => {
    if (existing.status !== 'scheduled' || Date.parse(existing.startsAt) >= lessonEnd(lesson)
      || lessonEnd(existing) <= Date.parse(lesson.startsAt)) return false
    const otherGroup = data.groups.find(item => item.id === existing.groupId)
    return otherGroup?.branchId === group.branchId && (otherGroup.id === group.id || existing.roomId === lesson.roomId
      || effectiveTeacher(existing, otherGroup) === lesson.instructorId)
  })
}
